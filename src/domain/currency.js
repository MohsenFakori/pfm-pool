/* eslint-disable */
// domain/currency.js — classic script (بدون ES Module)؛ namespace: HM.Domain.Currency
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};

  // Canonical Toman code is IRT. IRR remains a read-compatibility alias for legacy records.
  const USD_IRT_DIRECTION_NOTE = 'جهت یکتای نرخ: ۱ دلار = X تومان (یک نرخ فعال، نه خرید/فروش)';

  function normalizeCurrencyCode(currency) {
    return currency === 'IRR' ? 'IRT' : currency;
  }

  /** Convert integer minor units. USD minor units are cents; IRT minor units are Tomans. */
  function convertMinor(amountMinor, from, to, usdRateToman) {
    const source = normalizeCurrencyCode(from);
    const target = normalizeCurrencyCode(to);
    if (source === target) return amountMinor;
    if (usdRateToman == null || !(Number(usdRateToman) > 0)) return null;
    const rate = Number(usdRateToman);
    if (source === 'USD' && target === 'IRT') return Math.round((amountMinor / 100) * rate);
    if (source === 'IRT' && target === 'USD') return Math.round((amountMinor * 100) / rate);
    return null;
  }

  function toBaseMinor(amountMinor, currency, baseCurrency, usdRateToman) {
    if (amountMinor == null) return null;
    return convertMinor(amountMinor, currency, baseCurrency, usdRateToman);
  }

  function isUsableRate(rate) {
    return Number.isFinite(Number(rate)) && Number(rate) > 0;
  }

  function convertMoney(amountMinor, from, to, usdRateToman) {
    const target = normalizeCurrencyCode(to);
    const value = convertMinor(amountMinor, from, target, usdRateToman);
    return value == null ? null : { amountMinor: value, currency: target };
  }

  HM.Domain = HM.Domain || {};
  HM.Domain.Currency = { USD_IRT_DIRECTION_NOTE, normalizeCurrencyCode, convertMinor, toBaseMinor, isUsableRate, convertMoney };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Domain.Currency;
})(typeof window !== 'undefined' ? window : globalThis);
