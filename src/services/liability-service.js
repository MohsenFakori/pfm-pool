/* eslint-disable */
// services/liability-service.js — classic script (بدون ES Module)؛ namespace: HM.Services.Liability
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../repositories/index.js');
    require('../infrastructure/errors.js');
    require('../utils/validators.js');
    require('./account-service.js');
    require('../app/app-state.js');
  }
  const { repos, newId } = HM.Repos;
  const { ValidationError, DomainConflictError } = HM.Infra.Errors;
  const { validateRequiredName, validateAmount, validateLiabilityAmounts } = HM.Utils.Validators;
  const { applyAccountEffect } = HM.Services.Account;
  const { bumpData } = HM.AppState;

// سرویس بدهی‌ها (فاز ۷) — وام درآمد نیست؛ پرداخت هزینه نیست (PRD §9.9)





async function listLiabilities({ status = null } = {}) {
  const all = await repos.liabilities.list();
  return all
    .filter((l) => (status ? l.status === status : true))
    .sort((a, b) => (b.outstandingAmountMinor || 0) - (a.outstandingAmountMinor || 0) || (b.createdAt || '').localeCompare(a.createdAt || ''));
}

/**
 * ثبت بدهی — «دریافت وام» درآمد نیست.
 * receivedAccountId اختیاری: حساب دریافت‌کننده مبلغ وام (اثر صریح مثبت).
 */
async function createLiability({ title, originalAmountMinor, currency, note = null, receivedAccountId = null }) {
  const cleanTitle = validateRequiredName(title, { label: 'عنوان بدهی', field: 'title', max: 80 });
  if (currency !== 'IRT') throw new ValidationError('بدهی جدید فقط با تومان ثبت می‌شود.', 'currency');
  validateAmount(originalAmountMinor / (currency === 'USD' ? 100 : 1), { label: 'مبلغ بدهی', currency });
  const now = new Date().toISOString();
  const liability = {
    id: newId('li'),
    title: cleanTitle,
    originalAmountMinor,
    currency,
    paidAmountMinor: 0,
    outstandingAmountMinor: originalAmountMinor,
    receivedAccountId: receivedAccountId || null,
    status: 'active',
    note: note ?? null,
    createdAt: now,
    updatedAt: now,
    settledAt: null,
    archivedAt: null
  };
  await repos.liabilities.create(liability);
  if (receivedAccountId) {
    await applyAccountEffect({
      accountId: receivedAccountId,
      refId: `liability_received:${liability.id}`,
      refType: 'liability_received',
      deltaMinor: originalAmountMinor,
      note: `دریافت وام/بدهی «${cleanTitle}»`
    });
  }
  bumpData('liability:create');
  return liability;
}

/**
 * پرداخت بدهی — هزینه مصرفی نیست.
 * با حساب: کاهش حساب + بدهی؛ بدون حساب: فقط کاهش بدهی با توضیح.
 */
async function payLiability(liabilityId, { amountMinor, accountId = null, note = null }) {
  const li = await repos.liabilities.getById(liabilityId);
  if (li.status === 'settled' || li.status === 'forgiven') {
    throw new DomainConflictError('این بدهی تسویه/بخشوده شده است.');
  }
  validateAmount(amountMinor / (li.currency === 'USD' ? 100 : 1), { label: 'مبلغ پرداخت', currency: li.currency });
  if (amountMinor > li.outstandingAmountMinor) {
    throw new ValidationError(`مبلغ پرداخت از مانده (${li.outstandingAmountMinor}) بیشتر است.`, 'amountMinor');
  }
  const paid = li.paidAmountMinor + amountMinor;
  const outstanding = validateLiabilityAmounts(li.originalAmountMinor, paid);
  const settled = outstanding === 0;
  const now = new Date().toISOString();
  await repos.liabilities.update(liabilityId, (rec) => {
    rec.paidAmountMinor = paid;
    rec.outstandingAmountMinor = outstanding;
    if (settled) { rec.status = 'settled'; rec.settledAt = now; } // انتقال خودکار به سوابق تسویه (PRD §10.7)
    rec.note = note ?? rec.note;
    rec.updatedAt = now;
    return rec;
  });
  if (accountId) {
    await applyAccountEffect({
      accountId,
      refId: `liability_pay:${liabilityId}:${paid}`,
      refType: 'liability_payment',
      deltaMinor: -amountMinor,
      note: `پرداخت بدهی «${li.title}»`
    });
  }
  bumpData('liability:pay');
  return { outstanding, settled };
}

/** ویرایش مستقیم مانده (PRD §10.7: پرداخت با ویرایش مانده) — بدون اثر حسابی */
async function setOutstanding(liabilityId, newOutstandingMinor) {
  const li = await repos.liabilities.getById(liabilityId);
  validateAmount(newOutstandingMinor / (li.currency === 'USD' ? 100 : 1), { label: 'مانده', currency: li.currency, allowZero: true });
  if (newOutstandingMinor > li.originalAmountMinor) {
    throw new ValidationError('مانده نمی‌تواند از مبلغ اولیه بیشتر باشد.', 'outstanding');
  }
  const paid = li.originalAmountMinor - newOutstandingMinor;
  const now = new Date().toISOString();
  const settled = newOutstandingMinor === 0;
  return repos.liabilities.update(liabilityId, (rec) => {
    rec.paidAmountMinor = paid;
    rec.outstandingAmountMinor = newOutstandingMinor;
    if (settled && rec.status === 'active') { rec.status = 'settled'; rec.settledAt = now; }
    rec.updatedAt = now;
    return rec;
  }).then((rec) => { bumpData('liability:update'); return rec; });
}

/** تسویه دستی (مانده → صفر) */
async function settleLiability(liabilityId) {
  const now = new Date().toISOString();
  return repos.liabilities.update(liabilityId, (rec) => {
    rec.outstandingAmountMinor = 0;
    rec.paidAmountMinor = rec.originalAmountMinor;
    rec.status = 'settled';
    rec.settledAt = now;
    rec.updatedAt = now;
    return rec;
  }).then((rec) => { bumpData('liability:settle'); return rec; });
}

/** بخشودگی — حذف تعهد بدون پرداخت؛ از ارزش خالص خارج می‌شود (PRD §10.7) */
async function forgiveLiability(liabilityId) {
  const now = new Date().toISOString();
  return repos.liabilities.update(liabilityId, (rec) => {
    rec.status = 'forgiven';
    rec.updatedAt = now;
    return rec;
  }).then((rec) => { bumpData('liability:forgive'); return rec; });
}

/** بایگانی — بدهی بایگانی مانده‌دار در ارزش خالص می‌ماند (هشدار در UI) */
async function archiveLiability(liabilityId) {
  const li = await repos.liabilities.getById(liabilityId);
  if (li.outstandingAmountMinor > 0 && li.status === 'active') {
    // مجاز اما با هشدار — UI قبل از فراخوانی تأیید می‌گیرد
  }
  const now = new Date().toISOString();
  return repos.liabilities.update(liabilityId, (rec) => {
    rec.status = 'archived';
    rec.archivedAt = now;
    rec.updatedAt = now;
    return rec;
  }).then((rec) => { bumpData('liability:archive'); return rec; });
}

async function restoreLiability(liabilityId) {
  return repos.liabilities.update(liabilityId, (rec) => {
    rec.status = rec.outstandingAmountMinor > 0 ? 'active' : 'settled';
    rec.archivedAt = null;
    rec.updatedAt = new Date().toISOString();
    return rec;
  }).then((rec) => { bumpData('liability:restore'); return rec; });
}

async function deleteLiability(liabilityId) {
  const effects = await repos.accountEffects.findByIndex('refId', `liability_received:${liabilityId}`);
  const live = effects.filter((e) => !e.reversedAt);
  if (live.length > 0) {
    throw new DomainConflictError('این بدهی اثر مالی (دریافت وام به حساب) دارد؛ به‌جای حذف، از بخشودگی/بایگانی استفاده کنید.');
  }
  await repos.liabilities.remove(liabilityId);
  bumpData('liability:delete');
}

  HM.Services = HM.Services || {};
  HM.Services.Liability = HM.Services.Liability || {};
  HM.Services.Liability = { listLiabilities, createLiability, payLiability, setOutstanding, settleLiability, forgiveLiability, archiveLiability, restoreLiability, deleteLiability };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Services.Liability;
})(typeof window !== 'undefined' ? window : globalThis);
