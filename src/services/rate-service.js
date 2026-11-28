/* eslint-disable */
// services/rate-service.js — classic script (بدون ES Module)؛ namespace: HM.Services.Rate
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../repositories/index.js');
    require('../utils/validators.js');
  }
  const { repos, newId } = HM.Repos;
  const { validateUsdRate } = HM.Utils.Validators;

// سرویس نرخ ارز (فاز ۶) — نرخ فعال واحد؛ اعمال فقط به ثبت جدید (PRD §9.5)
// نکته: مقادیر شاخص IndexedDB باید کلید معتبر باشند؛ isCurrent عددی (۱/۰) ذخیره می‌شود.


/** نرخ فعال جاری: {id, rate, effectiveAt} | null */
async function getCurrentRate() {
  const list = await repos.exchangeRates.findByIndex('isCurrent', 1);
  if (list.length > 1) {
    // یکسان‌سازی: فقط جدیدترین فعال بماند
    const sorted = list.sort((a, b) => (b.effectiveAt || '').localeCompare(a.effectiveAt || ''));
    const keep = sorted[0];
    const syncContext = await HM.Services.Sync?.getSyncContext();
    const stores = syncContext ? ['exchangeRates', 'syncOutbox', 'syncStates'] : ['exchangeRates'];
    await repos.db.transaction(stores, 'readwrite', async (t) => {
      for (const record of sorted.slice(1)) {
        record.isCurrent = 0;
        await t.put('exchangeRates', record);
        if (syncContext) await HM.Services.Sync.queueInTransaction(t, syncContext, 'exchange_rate', record, 'upsert');
      }
    });
    if (syncContext) HM.Services.Sync.schedule();
    return keep;
  }
  return list[0] || null;
}

/** ثبت/ویرایش نرخ دستی: نرخ قبلی غیرفعال می‌شود؛ سوابق باقی می‌مانند */
async function setRate(rateValue, { note = null } = {}) {
  const rate = validateUsdRate(rateValue);
  const now = new Date().toISOString();
  const current = await getCurrentRate();
  const next = {
    id: newId('fx'),
    baseCurrency: 'USD',
    quoteCurrency: 'IRT',
    rate,
    effectiveAt: now,
    createdAt: now,
    isCurrent: 1,
    note
  };
  const syncContext = await HM.Services.Sync?.getSyncContext();
  const stores = syncContext ? ['exchangeRates', 'syncOutbox', 'syncStates'] : ['exchangeRates'];
  await repos.db.transaction(stores, 'readwrite', async (t) => {
    await t.put('exchangeRates', next);
    if (syncContext) await HM.Services.Sync.queueInTransaction(t, syncContext, 'exchange_rate', next, 'upsert');
    if (current) {
      current.isCurrent = 0;
      current.updatedAt = now;
      await t.put('exchangeRates', current);
      if (syncContext) await HM.Services.Sync.queueInTransaction(t, syncContext, 'exchange_rate', current, 'upsert');
    }
  });
  if (syncContext) HM.Services.Sync.schedule();
  return next;
}

async function rateHistory(limit = 10) {
  const all = await repos.exchangeRates.list();
  return all.sort((a, b) => (b.effectiveAt || '').localeCompare(a.effectiveAt || '')).slice(0, limit);
}

  HM.Services = HM.Services || {};
  HM.Services.Rate = HM.Services.Rate || {};
  HM.Services.Rate = { getCurrentRate, setRate, rateHistory };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Services.Rate;
})(typeof window !== 'undefined' ? window : globalThis);
