/* eslint-disable */
// domain/currency.js — classic script (بدون ES Module)؛ namespace: HM.Domain.Currency
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است

// ارز و تبدیل — نرخ جهت یکتا: ۱ دلار = X تومان (PRD §9.5)
// تبدیل همیشه Math.round روی صحیح‌ها؛ نرخ نامعتبر → null یعنی «ارزش‌گذاری‌نشده»

const USD_IRT_DIRECTION_NOTE = 'جهت یکتای نرخ: ۱ دلار = X تومان (یک نرخ فعال، نه خرید/فروش)';

/** تبدیل مبلغ minor بین IRT/USD؛ خروجی minorِ ارز مقصد یا null
 * نرخ: ۱ دلار (major) = X تومان — minor دلار سنت است؛ تبدیل با گرد شدن صحیح */
function convertMinor(amountMinor, from, to, usdRateToman) {
  from = from === 'IRT' ? 'IRT' : from;
  to = to === 'IRT' ? 'IRT' : to;
  if (from === to) return amountMinor;
  if (usdRateToman == null || !(Number(usdRateToman) > 0)) return null;
  const rate = Number(usdRateToman);
  if (from === 'USD' && to === 'IRR') return Math.round((amountMinor / 100) * rate);
  if (from === 'IRR' && to === 'USD') return Math.round((amountMinor * 100) / rate);
  return null; // ارز ثالث بدون مسیر تبدیل
}

/** معادل ارز پایه برای رکورد دارای amountMinor+currency */
function toBaseMinor(amountMinor, currency, baseCurrency, usdRateToman) {
  if (amountMinor == null) return null;
  return convertMinor(amountMinor, currency, baseCurrency, usdRateToman);
}

/** نرخ معتبر؟ (تثبیت قاعده ۹.۵) */
function isUsableRate(rate) { return Number.isFinite(Number(rate)) && Number(rate) > 0; }

/** تبدیل کلیدی برای نمایش معادل ارزی در UI */
function convertMoney(amountMinor, from, to, usdRateToman) {
  const v = convertMinor(amountMinor, from, to, usdRateToman);
  return v == null ? null : { amountMinor: v, currency: to };
}

  HM.Domain = HM.Domain || {};
  HM.Domain.Currency = HM.Domain.Currency || {};
  HM.Domain.Currency = { USD_IRT_DIRECTION_NOTE, convertMinor, toBaseMinor, isUsableRate, convertMoney };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Domain.Currency;
})(typeof window !== 'undefined' ? window : globalThis);
