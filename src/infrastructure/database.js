/* eslint-disable */
// infrastructure/database.js — classic script (بدون ES Module)؛ namespace: HM.Infra.Database
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('./migrations.js');
    require('./errors.js');
  }
  const { DB_NAME, SCHEMA_VERSION, planMigrations } = HM.Infra.Migrations;
  const { wrapStorageError, StorageError } = HM.Infra.Errors;

// Database Manager — باز کردن DB، اجرای Migration، تراکنش اتمیک و promisify درخواست‌ها


/** تبدیل درخواست IndexedDB به Promise */
function req(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function openDatabase(name, version) {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) {
      reject(new StorageError('این مرورگر از IndexedDB پشتیبانی نمی‌کند؛ داده‌ها قابل ذخیره نیستند.'));
      return;
    }
    const open = indexedDB.open(name, version);
    open.onupgradeneeded = async (event) => {
      // مهاجرت‌ها فقط در همین event معتبرند (مهاجرت‌های async پشتیبانی می‌شوند)
      const db = open.result;
      const from = event.oldVersion;
      try {
        for (const m of planMigrations(from, version)) await m.run(db, open.transaction);
      } catch (err) {
        reject(wrapStorageError(err, 'migration'));
      }
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(wrapStorageError(open.error, 'open'));
    open.onblocked = () => reject(new StorageError('بازکردن پایگاه داده توسط تب دیگری مسدود شده است. تب‌های دیگر را ببندید.'));
  });
}

class Database {
  constructor(name = DB_NAME, version = SCHEMA_VERSION) {
    this.name = name;
    this.version = version;
    this._db = null;
  }

  async open() {
    if (this._db) return this._db;
    this._db = await openDatabase(this.name, this.version);
    this._db.onversionchange = () => { this._db?.close(); this._db = null; };
    return this._db;
  }

  async close() {
    if (this._db) { this._db.close(); this._db = null; }
  }

  /** تراکنش اتمیک چند-store؛ فقط درخواست‌های IDB باید await شوند. */
  async transaction(storeNames, mode, fn) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      let tx;
      try {
        tx = db.transaction(Array.isArray(storeNames) ? storeNames : [storeNames], mode);
      } catch (err) {
        reject(wrapStorageError(err, 'transaction-create'));
        return;
      }
      let settled = false;
      tx.onabort = () => { if (!settled) { settled = true; reject(wrapStorageError(tx.error || new Error('تراکنش لغو شد'), 'transaction-abort')); } };
      tx.onerror = () => { if (!settled) { settled = true; reject(wrapStorageError(tx.error, 'transaction-error')); } };
      tx.oncomplete = () => { if (!settled) { settled = true; resolve(result); } };
      let result;
      try {
        result = fn({
          tx,
          store: (name) => tx.objectStore(name),
          get: (name, key) => req(tx.objectStore(name).get(key)),
          getAll: (name) => req(tx.objectStore(name).getAll()),
            put: (name, value) => req(tx.objectStore(name).put(value)),
          del: (name, key) => req(tx.objectStore(name).delete(key)),
          clear: (name) => req(tx.objectStore(name).clear()),
          byIndex: (name, index, key) => req(tx.objectStore(name).index(index).getAll(key))
        });
      } catch (err) {
        try { tx.abort(); } catch { /* noop */ }
        if (!settled) { settled = true; reject(wrapStorageError(err, 'transaction-body')); }
        return;
      }
      // fn همیشه باید Promise برگرداند
      Promise.resolve(result).catch((err) => {
        try { tx.abort(); } catch { /* noop */ }
        if (!settled) { settled = true; reject(wrapStorageError(err, 'transaction-async')); }
      });
    });
  }

  /** حذف کامل پایگاه داده (شروع مجدد/Restore) */
  async deleteAll() {
    await this.close();
    return new Promise((resolve, reject) => {
      const reqDel = indexedDB.deleteDatabase(this.name);
      reqDel.onsuccess = () => resolve(true);
      reqDel.onerror = () => reject(wrapStorageError(reqDel.error, 'delete-db'));
      reqDel.onblocked = () => reject(new StorageError('حذف پایگاه داده مسدود شد؛ تب‌های دیگر را ببندید.'));
    });
  }
}

/** نمونه پیش‌فرکورد اپ */
const database = new Database();

  HM.Infra = HM.Infra || {};
  HM.Infra.Database = HM.Infra.Database || {};
  HM.Infra.Database = { req, Database, database };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Infra.Database;
})(typeof window !== 'undefined' ? window : globalThis);
