/* eslint-disable */
// infrastructure/errors.js — classic script (بدون ES Module)؛ namespace: HM.Infra.Errors
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است

// خطاهای دامنه — مدیریت در مرز Repository/Application (PRD §11.1)
class AppError extends Error {
  constructor(message, code = 'APP_ERROR', details = null) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.details = details;
  }
}

/** داده ورودی نامعتبر — field: نام فیلد */
class ValidationError extends AppError {
  constructor(message, field = null) {
    super(message, 'VALIDATION_ERROR', { field });
  }
}

/** رکورد یافت نشد */
class NotFoundError extends AppError {
  constructor(entity, id) {
    super(`${entity} با شناسه «${id}» یافت نشد.`, 'NOT_FOUND', { entity, id });
  }
}

/** تعارض قاعده دامنه (تخصیص بیش از موجودی، حذف منبع دارای ارجاع و…) */
class DomainConflictError extends AppError {
  constructor(message, details = null) { super(message, 'DOMAIN_CONFLICT', details); }
}

/** جمع دو ارز بدون تبدیل صریح (PRD §7.2-5) */
class CurrencyMismatchError extends AppError {
  constructor(a, b) {
    super(`جمع مبالغ دو ارز متفاوت (${a} و ${b}) بدون تبدیل صریح مجاز نیست.`, 'CURRENCY_MISMATCH', { a, b });
  }
}

/** خطای ذخیره‌سازی — Quota، شکست تراکنش، مرورگر ناسازگار */
class StorageError extends AppError {
  constructor(message, cause = null) { super(message, 'STORAGE_ERROR', { cause: String(cause) }); }
}

function isQuotaError(err) {
  const e = err?.cause || err?.originalError || err;
  return e?.name === 'QuotaExceededError' || e?.code === 22 || /quota/i.test(String(e?.message || ''));
}

/** ترجمه خطای خام IndexedDB به خطای مدیریت‌شده */
function wrapStorageError(err, context = '') {
  if (err instanceof AppError) return err;
  if (isQuotaError(err)) {
    return new StorageError('فضای ذخیره‌سازی مرورگر پر شده است. داده‌های کم‌کاربرد را حذف یا Backup بگیرید.', err);
  }
  return new StorageError(`خطای ذخیره‌سازی${context ? ` (${context})` : ''}: ${err?.message || err}`, err);
}

  HM.Infra = HM.Infra || {};
  HM.Infra.Errors = HM.Infra.Errors || {};
  HM.Infra.Errors = { AppError, ValidationError, NotFoundError, DomainConflictError, CurrencyMismatchError, StorageError, isQuotaError, wrapStorageError };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Infra.Errors;
})(typeof window !== 'undefined' ? window : globalThis);
