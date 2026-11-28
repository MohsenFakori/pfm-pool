/* eslint-disable */
// services/transaction-service.js — classic script (بدون ES Module)؛ namespace: HM.Services.Transaction
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../repositories/index.js');
    require('../infrastructure/errors.js');
    require('../utils/validators.js');
    require('../domain/jalali.js');
    require('../domain/currency.js');
    require('./rate-service.js');
    require('./account-service.js');
    require('../app/app-state.js');
  }
  const { repos, newId } = HM.Repos;
  const { ValidationError } = HM.Infra.Errors;
  const { validateAmount, validateISODate, validateRangedPeriod } = HM.Utils.Validators;
  const { monthKeyOfISO, todayISO, isoToJalali, jalaliToISO, parseISO } = HM.Domain.Jalali;
  const { convertMinor } = HM.Domain.Currency;
  const { getCurrentRate } = HM.Services.Rate;
  const { applyAccountEffect, reverseAccountEffect } = HM.Services.Account;
  const { bumpData } = HM.AppState;

// سرویس تراکنش‌ها (فاز ۶) — سریع/تفصیلی/بازه‌ای + اثر حسابی صریح + نرخ زمان ثبت








const TX_TYPES = ['income', 'expense'];
const ENTRY_MODES = ['quick', 'detailed', 'ranged'];

async function resolveBase(amountMinor, currency, baseCurrency) {
  if (currency === baseCurrency) return { baseAmountMinor: amountMinor, exchangeRateId: null };
  const rate = await getCurrentRate();
  if (!rate) return { baseAmountMinor: null, exchangeRateId: null };
  const base = convertMinor(amountMinor, currency, baseCurrency, rate.rate);
  return { baseAmountMinor: base, exchangeRateId: base != null ? rate.id : null };
}

/**
 * ثبت تراکنش — نرخ و معادل ارز پایه در زمان ثبت قفل می‌شود (PRD §9.5).
 * حساب پرداخت اختیاری: انتخاب حساب → اثر صریح موجودی.
 */
async function createTransaction(input) {
  const {
    type, amountMinor, currency, categoryId, accountId = null,
    note = null, source = null, effectiveDate = todayISO(),
    entryMode = 'quick', periodStart = null, periodEnd = null
  } = input;

  if (!TX_TYPES.includes(type)) throw new ValidationError('نوع تراکنش درآمد یا هزینه باشد.', 'type');
  if (!ENTRY_MODES.includes(entryMode)) throw new ValidationError('حالت ثبت نامعتبر است.', 'entryMode');
  if (currency !== 'IRT') throw new ValidationError('تراکنش جدید فقط با تومان ثبت می‌شود.', 'currency');
  validateAmount(amountMinor / (currency === 'USD' ? 100 : 1), { label: 'مبلغ', currency });
  validateISODate(effectiveDate, { label: 'تاریخ' });
  if (categoryId == null) throw new ValidationError('دسته را انتخاب کنید.', 'categoryId');

  let monthKey = monthKeyOfISO(effectiveDate);
  if (entryMode === 'ranged') {
    validateRangedPeriod(periodStart, periodEnd, { monthKeyOfISO });
    monthKey = monthKeyOfISO(periodStart);
  }

  const profile = (await repos.profiles.list())[0];
  const baseCurrency = profile?.baseCurrency || 'IRT';
  const { baseAmountMinor, exchangeRateId } = await resolveBase(amountMinor, currency, baseCurrency);

  const now = new Date().toISOString();
  const tx = {
    id: newId('tx'),
    type,
    amountMinor,
    currency,
    baseAmountMinor,
    exchangeRateId,
    categoryId,
    accountId: accountId || null,
    source: source || null,
    note: note || null,
    effectiveDate: entryMode === 'ranged' ? periodStart : effectiveDate,
    entryMode,
    periodStart: periodStart || null,
    periodEnd: periodEnd || null,
    monthKey,
    createdAt: now,
    updatedAt: now,
    archivedAt: null
  };
  await repos.transactions.create(tx);

  // اثر صریح حسابی (فقط اگر حساب انتخاب شده باشد) — refId یکتا
  if (accountId) {
    await applyAccountEffect({
      accountId,
      refId: `tx:${tx.id}`,
      refType: 'transaction',
      deltaMinor: type === 'income' ? amountMinor : -amountMinor,
      note: `تراکنش ${type === 'income' ? 'درآمد' : 'هزینه'}`
    });
  }
  bumpData('transaction:create');
  return tx;
}

/** ویرایش: اثر قبلی معکوس و اثر جدید اعمال می‌شود (مسیر اصلاح — DOMAIN-RULES §3) */
async function updateTransaction(id, patch) {
  const old = await repos.transactions.getById(id);
  const merged = { ...old };
  if (patch.type != null) {
    if (!TX_TYPES.includes(patch.type)) throw new ValidationError('نوع تراکنش نامعتبر است.', 'type');
    merged.type = patch.type;
  }
  if (patch.amountMinor != null) merged.amountMinor = patch.amountMinor;
  if (patch.currency != null) merged.currency = patch.currency;
  if (patch.categoryId != null) merged.categoryId = patch.categoryId;
  if (patch.accountId !== undefined) merged.accountId = patch.accountId || null;
  if (patch.note !== undefined) merged.note = patch.note || null;
  if (patch.source !== undefined) merged.source = patch.source || null;
  if (patch.effectiveDate != null) {
    validateISODate(patch.effectiveDate, { label: 'تاریخ' });
    merged.effectiveDate = patch.effectiveDate;
  }
  if (merged.entryMode === 'ranged') {
    if (patch.periodStart != null) merged.periodStart = patch.periodStart;
    if (patch.periodEnd != null) merged.periodEnd = patch.periodEnd;
    validateRangedPeriod(merged.periodStart, merged.periodEnd, { monthKeyOfISO });
    merged.effectiveDate = merged.periodStart;
    merged.monthKey = monthKeyOfISO(merged.periodStart);
  } else {
    merged.monthKey = monthKeyOfISO(merged.effectiveDate);
  }
  validateAmount(merged.amountMinor / (merged.currency === 'USD' ? 100 : 1), { label: 'مبلغ', currency: merged.currency });

  // نرخ زمان ثبت برای مبالغ قدیمی بازنویسی نمی‌شود — مبلغ/ارز عوض شد → معادل جدید با نرخ جدید محاسبه
  const profile = (await repos.profiles.list())[0];
  const baseCurrency = profile?.baseCurrency || 'IRT';
  const currencyChanged = merged.currency !== old.currency;
  const amountChanged = merged.amountMinor !== old.amountMinor;
  if (currencyChanged || amountChanged) {
    const { baseAmountMinor, exchangeRateId } = await resolveBase(merged.amountMinor, merged.currency, baseCurrency);
    merged.baseAmountMinor = baseAmountMinor;
    merged.exchangeRateId = exchangeRateId;
  }

  // اثر حسابی: معکوس قدیمی + اعمال جدید (در صورت تغییر حساب/مبلغ/نوع)
  const accountChanged = (merged.accountId || null) !== (old.accountId || null);
  const effectRelevant = accountChanged || amountChanged || (patch.type != null && patch.type !== old.type);
  if (old.accountId && effectRelevant) {
    await reverseAccountEffect(`tx:${id}`, { note: 'ویرایش تراکنش' });
  }
  merged.updatedAt = new Date().toISOString();
  await repos.transactions.put(merged);
  if (merged.accountId && effectRelevant) {
    await applyAccountEffect({
      accountId: merged.accountId,
      refId: `tx:${id}:v2`,
      refType: 'transaction',
      deltaMinor: merged.type === 'income' ? merged.amountMinor : -merged.amountMinor,
      note: 'ویرایش تراکنش'
    });
  }
  bumpData('transaction:update');
  return merged;
}

/** حذف = آرشیو نرم + معکوس اثر حسابی (PRD §8.1) */
async function deleteTransaction(id) {
  const tx = await repos.transactions.getById(id);
  if (tx.accountId) {
    await reverseAccountEffect(`tx:${id}`, { note: 'حذف تراکنش' });
    await reverseAccountEffect(`tx:${id}:v2`, { note: 'حذف تراکنش (ویرایش‌شده)' });
  }
  await repos.transactions.update(id, (rec) => {
    rec.archivedAt = new Date().toISOString();
    rec.updatedAt = rec.archivedAt;
    return rec;
  });
  bumpData('transaction:delete');
}

async function listTransactions(filters = {}) {
  const { monthKey = null, type = null, categoryId = null, accountId = null, from = null, to = null, includeArchived = false, limit = null } = filters;
  let rows;
  if (monthKey) rows = await repos.transactions.findByIndex('monthKey', monthKey);
  else if (type) rows = await repos.transactions.findByIndex('type', type);
  else rows = await repos.transactions.list();
  let out = rows.filter((t) => (includeArchived ? true : !t.archivedAt));
  if (type) out = out.filter((t) => t.type === type);
  if (categoryId) out = out.filter((t) => t.categoryId === categoryId);
  if (accountId) out = out.filter((t) => t.accountId === accountId);
  if (from) out = out.filter((t) => t.effectiveDate >= from);
  if (to) out = out.filter((t) => t.effectiveDate <= to);
  out.sort((a, b) => (b.effectiveDate || '').localeCompare(a.effectiveDate || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
  if (limit) out = out.slice(0, limit);
  return out;
}

async function getTransaction(id) {
  return repos.transactions.getById(id);
}

/* ---------- کمکی تاریخ ورودی متنی ---------- */
/** تبدیل ورودی کاربر (شمسی jYYYY/jMM/jDD یا میلادی YYYY-MM-DD) به ISO */
function parseDateInput(raw, { calendar = 'jalali' } = {}) {
  const s = String(raw || '').trim().replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[\/\-]/g, '-');
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(s)) {
    const [y, m, d] = s.split('-').map(Number);
    if (calendar === 'jalali') {
      if (y < 1200 || y > 1600) return null;
      const iso = jalaliToISO(y, m, d);
      return parseISO(iso) ? iso : null;
    }
    const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return parseISO(iso) ? iso : null;
  }
  return null;
}

/** قالب نمایش ورودی تاریخ بر اساس تقویم */
function formatDateInputValue(iso, { calendar = 'jalali' } = {}) {
  if (!iso) return '';
  if (calendar === 'jalali') {
    const j = isoToJalali(iso);
    if (!j) return '';
    return `${j.jy}/${String(j.jm).padStart(2, '0')}/${String(j.jd).padStart(2, '0')}`;
  }
  return iso;
}

  HM.Services = HM.Services || {};
  HM.Services.Transaction = HM.Services.Transaction || {};
  HM.Services.Transaction = { createTransaction, updateTransaction, deleteTransaction, listTransactions, getTransaction, parseDateInput, formatDateInputValue };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Services.Transaction;
})(typeof window !== 'undefined' ? window : globalThis);
