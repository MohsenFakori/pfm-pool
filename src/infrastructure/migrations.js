/* eslint-disable */
// infrastructure/migrations.js — classic script (بدون ES Module)؛ namespace: HM.Infra.Migrations
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است

// Schema نسخه‌دار + Migration Runner (PRD §7.3-7، §11.6)
// قاعده: schema فقط از این مسیر تغییر می‌کند؛ هر نسخه حفظ داده است.

const DB_NAME = 'hamrah-mali';
const SCHEMA_VERSION = 4;

/** تعریف storeها و ایندکس‌ها — DATA-MODEL.md §2
 * ایندکس یکتا: { keyPath, unique: true } */
const STORE_DEFS = {
  profiles: { keyPath: 'id', indexes: {} },
  accounts: {
    keyPath: 'id',
    indexes: { isActive: 'isActive', currency: 'currency', 'by-status-currency': ['isActive', 'currency'] }
  },
  categories: {
    keyPath: 'id',
    indexes: { type: 'type', isActive: 'isActive', 'by-type-active': ['type', 'isActive'] }
  },
  transactions: {
    keyPath: 'id',
    indexes: {
      effectiveDate: 'effectiveDate', type: 'type', categoryId: 'categoryId',
      currency: 'currency', accountId: 'accountId', monthKey: 'monthKey',
      'by-type-month': ['type', 'monthKey']
    }
  },
  exchangeRates: {
    keyPath: 'id',
    indexes: { 'by-pair-date': ['baseCurrency', 'quoteCurrency', 'effectiveAt'], isCurrent: 'isCurrent' }
  },
  assets: {
    keyPath: 'id',
    indexes: { isActive: 'isActive', assetType: 'assetType', accountId: 'accountId', 'by-status-type': ['isActive', 'assetType'] }
  },
  liabilities: {
    keyPath: 'id',
    indexes: { status: 'status', currency: 'currency', 'by-status-currency': ['status', 'currency'] }
  },
  goals: {
    keyPath: 'id',
    indexes: { status: 'status', priority: 'priority', targetDate: 'targetDate', 'by-status-priority': ['status', 'priority'] }
  },
  goalAllocations: {
    keyPath: 'id',
    indexes: { goalId: 'goalId', 'by-source': ['sourceType', 'sourceId'], 'by-goal-source': ['goalId', 'sourceType', 'sourceId'] }
  },
  budgets: {
    keyPath: 'id',
    indexes: { periodKey: 'periodKey', 'by-period-scope': ['periodKey', 'scope', 'categoryId'] }
  },
  coachRecommendations: {
    keyPath: 'id',
    indexes: { status: 'status', ruleId: 'ruleId', 'by-status-created': ['status', 'createdAt'], 'by-rule-status': ['ruleId', 'status'] }
  },
  pyramidAssessments: {
    keyPath: 'id',
    indexes: { assessedAt: 'assessedAt', stage: 'stage' }
  },
  monthlySnapshots: {
    keyPath: 'id',
    indexes: { monthKey: { keyPath: 'monthKey', unique: true } }
  },
  appMetadata: { keyPath: 'key', indexes: {} }
};

/** v2: store اثرهای حسابی (ADR-007) */
const V2_STORE_DEFS = {
  accountEffects: {
    keyPath: 'id',
    indexes: {
      accountId: 'accountId', refId: { keyPath: 'refId', unique: true },
      'by-account-date': ['accountId', 'appliedAt']
    }
  }
};

function ensureStore(db, name, def) {
  if (db.objectStoreNames.contains(name)) return;
  const store = db.createObjectStore(name, { keyPath: def.keyPath });
  for (const [idxName, idxDef] of Object.entries(def.indexes)) {
    const keyPath = Array.isArray(idxDef) ? idxDef : (typeof idxDef === 'object' ? idxDef.keyPath : idxDef);
    const unique = typeof idxDef === 'object' && !Array.isArray(idxDef) ? !!idxDef.unique : false;
    store.createIndex(idxName, keyPath, { unique });
  }
}

/** هر مهاجرت: (upgradeDb, tx) — فقط store/index می‌سازد؛ داده موجود دست نمی‌زند */
const MIGRATIONS = {
  1(db) {
    for (const [name, def] of Object.entries(STORE_DEFS)) ensureStore(db, name, def);
  },
  2(db) {
    for (const [name, def] of Object.entries(V2_STORE_DEFS)) ensureStore(db, name, def);
  },
  /** v3: بازسازی ایندکس‌های یکتای معیوب (keyPath تعریف‌نشده در v1/v2) + حذف Snapshotهای تکراری */
  async 3(db, tx) {
    const reqOf = (r) => new Promise((resolve, reject) => {
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    // ۱) حذف رکوردهای تکراری Snapshot (جدیدترین هر monthKey می‌ماند)
    const snap = tx.objectStore('monthlySnapshots');
    const all = await reqOf(snap.getAll());
    const keep = new Map();
    for (const rec of all) {
      const prev = keep.get(rec.monthKey);
      if (!prev || String(rec.snapshotAt || '') > String(prev.snapshotAt || '')) keep.set(rec.monthKey, rec);
    }
    for (const rec of all) {
      if (![...keep.values()].includes(rec)) await reqOf(snap.delete(rec.id));
    }
    // ۲) بازسازی ایندکس یکتای monthKey
    if (snap.indexNames.contains('monthKey')) snap.deleteIndex('monthKey');
    snap.createIndex('monthKey', 'monthKey', { unique: true });
    // ۳) بازسازی ایندکس یکتای refId اثرهای حسابی (Idempotency — ADR-003)
    const effects = tx.objectStore('accountEffects');
    if (effects.indexNames.contains('refId')) effects.deleteIndex('refId');
    effects.createIndex('refId', 'refId', { unique: true });
  },
  /** v4: canonicalize Toman currency code from legacy IRR to IRT without changing amounts. */
  4(db, tx) {
    function normalizeLegacyCurrencyFields(value) {
      if (!value || typeof value !== 'object') return false;
      let changed = false;
      if (Array.isArray(value)) {
        for (const item of value) changed = normalizeLegacyCurrencyFields(item) || changed;
        return changed;
      }
      for (const key of Object.keys(value)) {
        if (['currency', 'baseCurrency', 'quoteCurrency'].includes(key) && value[key] === 'IRR') {
          value[key] = 'IRT';
          changed = true;
        } else if (key === 'USD_IRR') {
          value.USD_IRT = value[key];
          delete value[key];
          changed = true;
        }
        changed = normalizeLegacyCurrencyFields(value[key]) || changed;
      }
      return changed;
    }

    for (const name of Array.from(db.objectStoreNames)) {
      const store = tx.objectStore(name);
      const request = store.openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        const record = cursor.value;
        if (normalizeLegacyCurrencyFields(record)) cursor.update(record);
        cursor.continue();
      };
    }
  }

};

function normalizeLegacyCurrencyFields(value) {
  if (!value || typeof value !== 'object') return false;
  let changed = false;
  if (Array.isArray(value)) {
    for (const item of value) changed = normalizeLegacyCurrencyFields(item) || changed;
    return changed;
  }
  for (const key of Object.keys(value)) {
    if (['currency', 'baseCurrency', 'quoteCurrency'].includes(key) && value[key] === 'IRR') {
      value[key] = 'IRT';
      changed = true;
    } else if (key === 'USD_IRR') {
      value.USD_IRT = value[key];
      delete value[key];
      changed = true;
    }
    changed = normalizeLegacyCurrencyFields(value[key]) || changed;
  }
  return changed;
}

function planMigrations(fromVersion, toVersion) {
  const plan = [];
  for (let v = fromVersion + 1; v <= toVersion; v++) {
    if (!MIGRATIONS[v]) throw new Error(`مهاجرت نسخه ${v} تعریف نشده است.`);
    plan.push({ to: v, run: MIGRATIONS[v] });
  }
  return plan;
}

  HM.Infra = HM.Infra || {};
  HM.Infra.Migrations = HM.Infra.Migrations || {};
  HM.Infra.Migrations = { DB_NAME, SCHEMA_VERSION, STORE_DEFS, MIGRATIONS, planMigrations, normalizeLegacyCurrencyFields };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Infra.Migrations;
})(typeof window !== 'undefined' ? window : globalThis);
