/* eslint-disable */
// services/account-service.js — classic script (بدون ES Module)؛ namespace: HM.Services.Account
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../repositories/index.js');
    require('../infrastructure/errors.js');
    require('../utils/validators.js');
    require('../domain/calculations.js');
  }
  const { repos, newId } = HM.Repos;
  const { ValidationError, DomainConflictError, NotFoundError } = HM.Infra.Errors;
  const { validateRequiredName, validateCurrency, validateAmount } = HM.Utils.Validators;
  const { allocationSummaryForSource } = HM.Domain.Calcs;

// سرویس حساب‌ها + موتور اثرهای صریح (فاز ۶/۷) — مدل دستی + اثر Idempotent (ADR-003)




/* ---------- موتور اثرهای حسابی (AccountEffect) ---------- */

/**
 * اعمال اثر صریح روی موجودی حساب — اتمیک + Idempotent:
 * اگر refId قبلاً اعمال شده باشد، بی‌اثر برمی‌گردد (جلوگیری از فرمان تکراری PRD §11.2).
 */
async function applyAccountEffect({ accountId, refId, refType, deltaMinor, note = null }) {
  if (!Number.isSafeInteger(deltaMinor)) throw new ValidationError('اثر حسابی باید عدد صحیح باشد.', 'delta');
  const syncContext = await HM.Services.Sync?.getSyncContext();
  const stores = syncContext
    ? ['accounts', 'accountEffects', 'syncOutbox', 'syncStates']
    : ['accounts', 'accountEffects'];

  const result = await repos.db.transaction(stores, 'readwrite', async (t) => {
    const existing = await t.byIndex('accountEffects', 'refId', refId);
    if (existing.length > 0) return existing[0]; // فرمان تکراری → بدون اثر
    const acc = await t.get('accounts', accountId);
    if (!acc) throw new NotFoundError('accounts', accountId);
    if (!acc.isActive) throw new DomainConflictError('حساب غیرفعال است؛ اثر مالی روی آن اعمال نمی‌شود.');
    if (acc.currentBalanceMinor == null) {
      throw new DomainConflictError('موجودی این حساب ثبت نشده است؛ اول موجودی را مشخص کنید.');
    }
    const newBalance = acc.currentBalanceMinor + deltaMinor;
    const now = new Date().toISOString();
    acc.currentBalanceMinor = newBalance;
    acc.updatedAt = now;
    const effect = {
      id: newId('ae'),
      accountId,
      refId,
      refType,
      deltaMinor,
      currency: acc.currency,
      reversalOf: null,
      appliedAt: now,
      reversedAt: null,
      note
    };
    await t.put('accounts', acc);
    await t.put('accountEffects', effect);
    if (syncContext) {
      await HM.Services.Sync.queueInTransaction(t, syncContext, 'account', acc, 'upsert');
      await HM.Services.Sync.queueInTransaction(t, syncContext, 'account_effect', effect, 'upsert');
    }
    return effect;
  });

  if (syncContext) HM.Services.Sync.schedule();
  return result;
}

/** اثر معکوس (اصلاح) — ref معکوس با refId جدید ثبت و اثر اصلی مهر «reversed» می‌خورد */
async function reverseAccountEffect(refId, { note = null } = {}) {
  const syncContext = await HM.Services.Sync?.getSyncContext();
  const stores = syncContext
    ? ['accounts', 'accountEffects', 'syncOutbox', 'syncStates']
    : ['accounts', 'accountEffects'];

  const result = await repos.db.transaction(stores, 'readwrite', async (t) => {
    const effects = await t.byIndex('accountEffects', 'refId', refId);
    const effect = effects[0];
    if (!effect) return null; // چیزی برای برگرداندن نبود
    if (effect.reversedAt) return null; // قبلاً معکوس شده
    const acc = await t.get('accounts', effect.accountId);
    if (!acc) return null;
    const now = new Date().toISOString();
    if (acc.currentBalanceMinor != null) {
      acc.currentBalanceMinor += -effect.deltaMinor;
      acc.updatedAt = now;
      await t.put('accounts', acc);
    }
    effect.reversedAt = now;
    await t.put('accountEffects', effect);
    const reversal = {
      id: newId('ae'),
      accountId: effect.accountId,
      refId: `${refId}:reverse`,
      refType: 'correction',
      deltaMinor: -effect.deltaMinor,
      currency: effect.currency,
      reversalOf: effect.id,
      appliedAt: now,
      reversedAt: null,
      note: note || `اصلاح معکوس ${refId}`
    };
    await t.put('accountEffects', reversal);
    if (syncContext) {
      await HM.Services.Sync.queueInTransaction(t, syncContext, 'account', acc, 'upsert');
      await HM.Services.Sync.queueInTransaction(t, syncContext, 'account_effect', effect, 'upsert');
      await HM.Services.Sync.queueInTransaction(t, syncContext, 'account_effect', reversal, 'upsert');
    }
    return reversal;
  });

  if (syncContext && result) HM.Services.Sync.schedule();
  return result;
}

async function effectsForAccount(accountId) {
  return repos.accountEffects.findByIndex('accountId', accountId);
}

/* ---------- حساب‌ها ---------- */

async function listAccounts({ activeOnly = false } = {}) {
  const all = await repos.accounts.list();
  const filtered = activeOnly ? all.filter((a) => a.isActive && !a.archivedAt) : all;
  return filtered.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
}

async function createAccount({ name, currency, openingBalanceMinor = null, note = null }) {
  const clean = validateRequiredName(name, { label: 'نام حساب', field: 'name' });
  const cur = validateCurrency(currency);
  if (cur !== 'IRT') throw new ValidationError('در نسخه فعلی حساب جدید فقط با تومان ثبت می‌شود.', 'currency');
  if (openingBalanceMinor != null) validateAmount(openingBalanceMinor / (cur === 'USD' ? 100 : 1), { label: 'موجودی اولیه', currency: cur, allowZero: true });
  const now = new Date().toISOString();
  const account = {
    id: newId('acc'),
    name: clean,
    currency: cur,
    openingBalanceMinor,
    currentBalanceMinor: openingBalanceMinor, // null یعنی نامشخص
    balanceMode: 'manual',
    isActive: true,
    note,
    createdAt: now,
    updatedAt: now,
    archivedAt: null
  };
  await repos.accounts.create(account);
  return account;
}

async function updateAccount(id, patch) {
  return repos.accounts.update(id, (rec) => {
    if (patch.name != null) rec.name = validateRequiredName(patch.name, { label: 'نام حساب', field: 'name' });
    if (patch.note !== undefined) rec.note = patch.note;
    if (patch.currentBalanceMinor !== undefined && patch.currentBalanceMinor !== null) {
      // تغییر دستی موجودی = جایگزینی مقدار؛ نه درآمد/هزینه (PRD §10.5)
      validateAmount(patch.currentBalanceMinor / (rec.currency === 'USD' ? 100 : 1), { label: 'موجودی', currency: rec.currency, allowZero: true });
      rec.currentBalanceMinor = patch.currentBalanceMinor;
      if (rec.openingBalanceMinor == null) rec.openingBalanceMinor = patch.currentBalanceMinor;
    }
    if (patch.currentBalanceMinor === null) rec.currentBalanceMinor = null;
    rec.updatedAt = new Date().toISOString();
    return rec;
  });
}

/** فعال/غیرفعال — حساب دارای تخصیص فعال مجاز نیست (PRD §10.5) */
async function toggleAccountActive(id, active) {
  if (!active) await guardAccountHasAllocations(id, 'غیرفعال‌سازی');
  return repos.accounts.update(id, (rec) => {
    rec.isActive = !!active;
    rec.updatedAt = new Date().toISOString();
    return rec;
  });
}

/** حذف با تأیید — دارای تخصیص فعال یا اثر حسابی ممنوع (آرشیو پیشنهاد می‌شود) */
async function deleteAccount(id) {
  await guardAccountHasAllocations(id, 'حذف');
  const effects = await effectsForAccount(id);
  const liveEffects = effects.filter((e) => !e.reversedAt);
  if (liveEffects.length > 0) {
    throw new DomainConflictError('این حساب تراکنش/اثر مالی فعال دارد؛ به‌جای حذف، غیرفعالش کنید تا تاریخچه سالم بماند.');
  }
  const txs = await repos.transactions.findByIndex('accountId', id);
  if (txs.length > 0) {
    throw new DomainConflictError('این حساب در تراکنش‌ها استفاده شده است؛ غیرفعال‌سازی کنید.');
  }
  return repos.accounts.remove(id);
}

async function guardAccountHasAllocations(accountId, actionLabel) {
  const allocations = await repos.goalAllocations.findByIndex('by-source', ['account', accountId]);
  const active = allocations.filter((a) => a.isActive !== false);
  if (active.length > 0) {
    throw new DomainConflictError(`این حساب تخصیص فعال به هدف دارد؛ تا تعیین تکلیف تخصیص، ${actionLabel} ممکن نیست.`);
  }
}

/** وضعیت تخصیص برای نمایش در فرم حساب */
async function accountAllocationState(account) {
  const allocations = await repos.goalAllocations.findByIndex('by-source', ['account', account.id]);
  return allocationSummaryForSource(allocations, {
    sourceType: 'account', sourceId: account.id, valueMinor: account.currentBalanceMinor
  });
}

/** جمع حساب‌های فعال به ارز پایه (با نرخ) */
async function accountsTotalInBase(baseCurrency, usdRate) {
  const { toBaseMinor } = HM.Domain.Currency;
  const accounts = await listAccounts({ activeOnly: true });
  let total = 0, unknown = 0, unvalued = 0;
  for (const a of accounts) {
    if (a.currentBalanceMinor == null) { unknown += 1; continue; }
    const v = toBaseMinor(a.currentBalanceMinor, a.currency, baseCurrency, usdRate);
    if (v == null) { unvalued += 1; continue; }
    total += v;
  }
  return { total, unknown, unvalued, count: accounts.length };
}

  HM.Services = HM.Services || {};
  HM.Services.Account = HM.Services.Account || {};
  HM.Services.Account = { applyAccountEffect, reverseAccountEffect, effectsForAccount, listAccounts, createAccount, updateAccount, toggleAccountActive, deleteAccount, accountAllocationState, accountsTotalInBase };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Services.Account;
})(typeof window !== 'undefined' ? window : globalThis);
