/* eslint-disable */
// repositories/indexeddb/repositories.js — classic script (بدون ES Module)؛ namespace: HM.Repos.Base
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../../infrastructure/database.js');
    require('../../infrastructure/errors.js');
    require('../../infrastructure/ids.js');
  }
  const { req } = HM.Infra.Database;
  const { NotFoundError } = HM.Infra.Errors;

// آداپتور IndexedDB ریپازیتوری‌ها — پیاده‌سازی قرارداد interfaces.js


/** ریپازیتوری عمومی روی یک object store */
class IndexedDbRepository {
  constructor(db, store, syncType = null) {
    this.db = db;
    this.store = store;
    this.syncType = syncType;
    this._name = null; // نام موجودیت برای پیام خطا
  }

  async _syncContext() {
    if (!this.syncType || !HM.Services?.Sync?.getSyncContext) return null;
    return HM.Services.Sync.getSyncContext();
  }

  async _queue(t, context, record, operationType = 'upsert') {
    if (!context || !this.syncType) return;
    return HM.Services.Sync.queueInTransaction(t, context, this.syncType, record, operationType);
  }

  async create(record) {
    const context = await this._syncContext();
    if (!context) return this.db.transaction(this.store, 'readwrite', (t) => t.put(this.store, record)).then(() => record);
    const stores = [this.store, 'syncOutbox', 'syncStates'];
    const result = await this.db.transaction(stores, 'readwrite', async (t) => {
      await t.put(this.store, record);
      await this._queue(t, context, record, 'upsert');
      return record;
    });
    HM.Services.Sync.schedule();
    return result;
  }

  async getById(id) {
    const rec = await this.db.transaction(this.store, 'readonly', (t) => t.get(this.store, id));
    if (!rec) throw new NotFoundError(this._name || this.store, id);
    return rec;
  }

  async find(id) {
    const rec = await this.db.transaction(this.store, 'readonly', (t) => t.get(this.store, id));
    return rec || null;
  }

  async list() {
    return this.db.transaction(this.store, 'readonly', (t) => t.getAll(this.store));
  }

  async put(record) {
    const context = await this._syncContext();
    if (!context) return this.db.transaction(this.store, 'readwrite', (t) => t.put(this.store, record)).then(() => record);
    const result = await this.db.transaction([this.store, 'syncOutbox', 'syncStates'], 'readwrite', async (t) => {
      await t.put(this.store, record);
      await this._queue(t, context, record, 'upsert');
      return record;
    });
    HM.Services.Sync.schedule();
    return result;
  }

  /** خواندن→تغییر→نوشتن در یک تراکنش اتمیک */
  async update(id, mutator) {
    const context = await this._syncContext();
    if (!context) {
      return this.db.transaction(this.store, 'readwrite', (t) =>
        t.get(this.store, id).then((rec) => {
          if (!rec) throw new NotFoundError(this._name || this.store, id);
          const next = mutator(rec);
          return t.put(this.store, next ?? rec).then(() => next ?? rec);
        })
      );
    }

    const result = await this.db.transaction([this.store, 'syncOutbox', 'syncStates'], 'readwrite', async (t) => {
      const rec = await t.get(this.store, id);
      if (!rec) throw new NotFoundError(this._name || this.store, id);
      const next = mutator(rec) ?? rec;
      await t.put(this.store, next);
      await this._queue(t, context, next, 'upsert');
      return next;
    });
    HM.Services.Sync.schedule();
    return result;
  }

  async remove(id) {
    const context = await this._syncContext();
    if (!context) return this.db.transaction(this.store, 'readwrite', (t) => t.del(this.store, id));

    const result = await this.db.transaction([this.store, 'syncOutbox', 'syncStates'], 'readwrite', async (t) => {
      const rec = await t.get(this.store, id);
      if (!rec) return false;
      await this._queue(t, context, rec, 'delete');
      await t.del(this.store, id);
      return true;
    });
    HM.Services.Sync.schedule();
    return result;
  }

  async findByIndex(indexName, key) {
    return this.db.transaction(this.store, 'readonly', (t) => t.byIndex(this.store, indexName, key));
  }

  async findByIndexRange(indexName, lower, upper) {
    const range = IDBKeyRange.bound(lower, upper);
    return this.db.transaction(this.store, 'readonly', (tx) =>
      req(tx.store(this.store).index(indexName).getAll(range))
    );
  }

  async count() {
    return this.db.transaction(this.store, 'readonly', (tx) => req(tx.store(this.store).count()));
  }
}

/** ریپازیتوری key-value برای appMetadata */
class MetadataRepository {
  constructor(db) {
    this.db = db;
    this.store = 'appMetadata';
  }
  async get(key, fallback = null) {
    const rec = await this.db.transaction(this.store, 'readonly', (t) => t.get(this.store, key));
    return rec ? rec.value : fallback;
  }
  async set(key, value) {
    const rec = await this.db.transaction(this.store, 'readonly', (t) => t.get(this.store, key));
    const next = { key, value, updatedAt: new Date().toISOString() };
    if (rec) next.createdAt = rec.createdAt; else next.createdAt = next.updatedAt;
    await this.db.transaction(this.store, 'readwrite', (t) => t.put(this.store, next));
    return next;
  }
  async remove(key) {
    await this.db.transaction(this.store, 'readwrite', (t) => t.del(this.store, key));
  }
}

  HM.Repos = HM.Repos || {};
  HM.Repos.Base = HM.Repos.Base || {};
  HM.Repos.Base = { IndexedDbRepository, MetadataRepository };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Repos.Base;
})(typeof window !== 'undefined' ? window : globalThis);
