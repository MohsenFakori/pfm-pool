/* eslint-disable */
// utils/validators.js — classic script (بدون ES Module)؛ namespace: HM.Utils.Validators
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../infrastructure/errors.js');
    require('../domain/money.js');
    require('../domain/jalali.js');
    require('./formatters.js');
  }
  const { ValidationError } = HM.Infra.Errors;
  const { SUPPORTED_CURRENCIES, majorToMinor } = HM.Domain.Money;
  const { isValidISO } = HM.Domain.Jalali;
  const { parseAmountInput } = HM.Utils.Formatters;

// اعتبارسنجی‌ها (PRD §11.2) — خطا کنار فیلد، هرگز نمایش موفقیت در صورت شکست ذخیره




function validateRequiredName(name, { field = 'name', label = 'عنوان', min = 1, max = 60 } = {}) {
  const v = String(name ?? '').trim();
  if (v.length < min) throw new ValidationError(`${label} را وارد کنید.`, field);
  if (v.length > max) throw new ValidationError(`${label} حداکثر ${max} نویسه است.`, field);
  return v;
}

/** مبلغ ورودی (major) → minor؛ باید مثبت و در محدوده امن باشد */
function validateAmount(raw, { field = 'amount', label = 'مبلغ', allowZero = false, currency = 'IRT', max = 9e15 } = {}) {
  const n = typeof raw === 'number' ? raw : parseAmountInput(raw);
  if (n == null || !Number.isFinite(n)) throw new ValidationError(`${label} را وارد کنید.`, field);
  if (n < 0 || (!allowZero && n === 0)) throw new ValidationError(`${label} باید بزرگ‌تر از صفر باشد.`, field);
  const minor = majorToMinor(n, currency);
  if (minor == null || !Number.isSafeInteger(minor)) throw new ValidationError(`${label} خارج از محدوده مجاز است.`, field);
  if (minor > max) throw new ValidationError(`${label} بیش از حد بزرگ است.`, field);
  return minor;
}

function validateCurrency(cur, { field = 'currency' } = {}) {
  if (!SUPPORTED_CURRENCIES.includes(cur)) throw new ValidationError('ارز فقط تومان یا دلار می‌تواند باشد.', field);
  return cur;
}

function validateISODate(iso, { field = 'date', label = 'تاریخ' } = {}) {
  if (!isValidISO(iso)) throw new ValidationError(`${label} معتبر نیست.`, field);
  return iso;
}

function validateUsdRate(rate, { field = 'rate' } = {}) {
  const n = Number(rate);
  if (!Number.isFinite(n) || n <= 0) throw new ValidationError('نرخ باید عددی بزرگ‌تر از صفر باشد (۱ دلار = X تومان).', field);
  if (n > 1e9) throw new ValidationError('نرخ خارج از محدوده معقول است.', field);
  return n;
}

/** بازه درآمد (قاعده ۹.۶): در یک ماه شمسی یا رد با پیام تفکیک */
function validateRangedPeriod(startISO, endISO, { monthKeyOfISO, field = 'period' } = {}) {
  if (!isValidISO(startISO) || !isValidISO(endISO)) throw new ValidationError('تاریخ شروع و پایان را مشخص کنید.', field);
  if (endISO < startISO) throw new ValidationError('تاریخ پایان نمی‌تواند قبل از شروع باشد.', field);
  const mStart = monthKeyOfISO(startISO);
  const mEnd = monthKeyOfISO(endISO);
  if (mStart !== mEnd) {
    throw new ValidationError('بازه از مرز دو ماه شمسی عبور می‌کند. لطفاً بازه را به دو ثبت جدا تفکیک کنید (تقسیم خودکار انجام نمی‌شود).', field);
  }
  return { monthKey: mStart };
}

/** مانده بدهی منفی نشود (PRD §11.2) */
function validateLiabilityAmounts(originalMinor, paidMinor, { field = 'paid' } = {}) {
  if (paidMinor < 0) throw new ValidationError('پرداخت‌شده نمی‌تواند منفی باشد.', field);
  if (paidMinor > originalMinor) throw new ValidationError('پرداخت‌شده از مبلغ اولیه بدهی بیشتر است.', field);
  return Math.max(originalMinor - paidMinor, 0);
}

  HM.Utils = HM.Utils || {};
  HM.Utils.Validators = HM.Utils.Validators || {};
  HM.Utils.Validators = { validateRequiredName, validateAmount, validateCurrency, validateISODate, validateUsdRate, validateRangedPeriod, validateLiabilityAmounts };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Utils.Validators;
})(typeof window !== 'undefined' ? window : globalThis);
