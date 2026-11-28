/* eslint-disable */
// domain/money.js — classic script (بدون ES Module)؛ namespace: HM.Domain.Money
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../infrastructure/errors.js');
  }
  const { CurrencyMismatchError, ValidationError } = HM.Infra.Errors;

  // IRR is accepted only as a legacy alias for old local backups. All new values serialize as IRT.
  const CURRENCIES = {
    IRT: { code: 'IRT', faName: 'تومان', symbol: 'تومان', decimals: 0 },
    USD: { code: 'USD', faName: 'دلار', symbol: '$', decimals: 2 }
  };
  const SUPPORTED_CURRENCIES = ['IRT', 'USD'];

  function normalizeCurrencyCode(currency) {
    return currency === 'IRR' ? 'IRT' : currency;
  }

  class Money {
    constructor(amountMinor, currency) {
      if (!Number.isSafeInteger(amountMinor)) {
        throw new ValidationError('مبلغ پولی باید عدد صحیح (minor) باشد.', 'amount');
      }
      const canonicalCurrency = normalizeCurrencyCode(currency);
      if (!SUPPORTED_CURRENCIES.includes(canonicalCurrency)) {
        throw new ValidationError(`ارز «${currency}» پشتیبانی نمی‌شود (فقط تومان/دلار).`, 'currency');
      }
      this.amountMinor = amountMinor;
      this.currency = canonicalCurrency;
    }

    static zero(currency) { return new Money(0, currency); }
    static fromMajor(value, currency) {
      const n = Number(value);
      if (!Number.isFinite(n)) throw new ValidationError('مبلغ نامعتبر است.', 'amount');
      const factor = normalizeCurrencyCode(currency) === 'USD' ? 100 : 1;
      return new Money(Math.round(n * factor), currency);
    }
    static fromJSON(o) { return new Money(o.amountMinor, o.currency); }
    static isMoney(x) { return x instanceof Money; }

    toMajor() { return this.currency === 'USD' ? this.amountMinor / 100 : this.amountMinor; }
    toJSON() { return { amountMinor: this.amountMinor, currency: this.currency }; }

    _assertSameCurrency(other) {
      if (!(other instanceof Money) || other.currency !== this.currency) {
        throw new CurrencyMismatchError(this.currency, other?.currency ?? 'null');
      }
    }

    add(other) { this._assertSameCurrency(other); return new Money(this.amountMinor + other.amountMinor, this.currency); }
    subtract(other) { this._assertSameCurrency(other); return new Money(this.amountMinor - other.amountMinor, this.currency); }
    multiply(k) { return new Money(Math.round(this.amountMinor * k), this.currency); }
    negate() { return new Money(-this.amountMinor, this.currency); }
    abs() { return new Money(Math.abs(this.amountMinor), this.currency); }
    isZero() { return this.amountMinor === 0; }
    isPositive() { return this.amountMinor > 0; }
    isNegative() { return this.amountMinor < 0; }
    equals(other) { return other instanceof Money && other.currency === this.currency && other.amountMinor === this.amountMinor; }
    compareTo(other) { this._assertSameCurrency(other); return Math.sign(this.amountMinor - other.amountMinor); }
  }

  function sumMoney(list, currency) {
    const canonicalCurrency = normalizeCurrencyCode(currency);
    let acc = 0;
    for (const item of list) {
      if (!(item instanceof Money)) throw new CurrencyMismatchError(canonicalCurrency, 'non-money');
      if (item.currency !== canonicalCurrency) throw new CurrencyMismatchError(canonicalCurrency, item.currency);
      acc += item.amountMinor;
    }
    return new Money(acc, canonicalCurrency);
  }

  function majorToMinor(value, currency) {
    const n = Number(value);
    if (!Number.isFinite(n)) return null;
    return Math.round(normalizeCurrencyCode(currency) === 'USD' ? n * 100 : n);
  }

  function minorToMajor(amountMinor, currency) {
    return normalizeCurrencyCode(currency) === 'USD' ? amountMinor / 100 : amountMinor;
  }

  HM.Domain = HM.Domain || {};
  HM.Domain.Money = { CURRENCIES, SUPPORTED_CURRENCIES, normalizeCurrencyCode, Money, sumMoney, majorToMinor, minorToMajor };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Domain.Money;
})(typeof window !== 'undefined' ? window : globalThis);
