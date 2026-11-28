/* eslint-disable */
// services/sync-service.js — durable local Outbox and API-based multi-device sync.
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../infrastructure/ids.js');
    require('../app/app-state.js');
  }

  const { newUuid } = HM.Infra.Ids;
  const STORE_BY_TYPE = {
    account: 'accounts',
    category: 'categories',
    transaction: 'transactions',
    exchange_rate: 'exchangeRates',
    asset: 'assets',
    liability: 'liabilities',
    goal: 'goals',
    goal_allocation: 'goalAllocations',
    budget: 'budgets',
    account_effect: 'accountEffects'
  };
  const SYNCABLE_TYPES = Object.keys(STORE_BY_TYPE);
  const PENDING_STATUSES = new Set(['queued', 'sending', 'conflicted', 'blocked', 'rejected']);
  const repos = () => HM.Repos.repos;
  const db = () => HM.Repos.db;
  const nowIso = () => new Date().toISOString();
  const stateKey = (userId, aggregateType, aggregateId) => String(userId) + ':' + aggregateType + ':' + aggregateId;
  const cursorKey = (userId) => 'sync:cursor:' + userId;
  const enabledKey = (userId) => 'sync:enabled:' + userId;
  const initializedKey = (userId) => 'sync:initialized:' + userId;
  const deviceKey = (userId) => 'sync:device:' + userId;

  let syncingPromise = null;
  let scheduleTimer = null;
  let listenersStarted = false;

  async function getDeviceId(userId) {
    const key = deviceKey(userId);
    return db().transaction('appMetadata', 'readwrite', async (tx) => {
      const existing = await tx.get('appMetadata', key);
      if (existing && existing.value) return existing.value;
      const id = newUuid();
      await tx.put('appMetadata', { key, value: id, createdAt: nowIso(), updatedAt: nowIso() });
      return id;
    });
  }

  async function getSyncContext() {
    if (!HM.Services || !HM.Services.Auth || !HM.Services.Auth.isServerMode()) return null;
    const user = HM.AppState && HM.AppState.state && HM.AppState.state.authUser;
    if (!user || !user.id) return null;
    const userId = String(user.id);
    const enabled = await repos().metadata.get(enabledKey(userId), true);
    if (enabled === false) return null;
    return { userId, deviceId: await getDeviceId(userId) };
  }

  async function queueInTransaction(tx, context, aggregateType, record, operationType = 'upsert') {
    if (!context || !STORE_BY_TYPE[aggregateType] || !record || !record.id) return null;
    const aggregateId = String(record.id);
    const indexKey = [context.userId, aggregateType, aggregateId];
    const [syncState, existing] = await Promise.all([
      tx.get('syncStates', stateKey(context.userId, aggregateType, aggregateId)),
      tx.byIndex('syncOutbox', 'by-user-aggregate', indexKey)
    ]);
    const queued = existing.find((item) => item.status === 'queued');
    const timestamp = nowIso();
    const payload = operationType === 'delete' ? null : record;

    if (queued) {
      queued.operationType = operationType;
      queued.payload = payload;
      queued.updatedAt = timestamp;
      await tx.put('syncOutbox', queued);
      return queued;
    }

    const operationId = newUuid();
    const operation = {
      id: operationId,
      operationId,
      userId: context.userId,
      deviceId: context.deviceId,
      aggregateType,
      aggregateId,
      operationType,
      baseVersion: Number(syncState && syncState.serverVersion || 0),
      schemaVersion: 1,
      payload,
      status: 'queued',
      attemptCount: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
      lastError: null
    };
    await tx.put('syncOutbox', operation);
    return operation;
  }

  async function countLocalRecords() {
    const entries = await Promise.all(
      SYNCABLE_TYPES.map(async (type) => {
        const repository = repos()[STORE_BY_TYPE[type]];
        return repository ? repository.count() : 0;
      })
    );
    return entries.reduce((sum, count) => sum + count, 0);
  }

  async function clearLocalFinancialData(userId) {
    const storeNames = Array.from(new Set(Object.values(STORE_BY_TYPE).concat(['syncOutbox', 'syncStates', 'syncConflicts'])));
    await db().transaction(storeNames, 'readwrite', (tx) => Promise.all(storeNames.map((name) => tx.clear(name))));
    if (userId) {
      await repos().metadata.remove(cursorKey(userId));
      await repos().metadata.remove('sync:last-success:' + userId);
    }
  }

  async function initialImport(context) {
    const sourceStores = Array.from(new Set(Object.values(STORE_BY_TYPE)));
    const storeNames = sourceStores.concat(['syncOutbox', 'syncStates']);
    await db().transaction(storeNames, 'readwrite', async (tx) => {
      for (const type of SYNCABLE_TYPES) {
        const records = await tx.getAll(STORE_BY_TYPE[type]);
        for (const record of records) {
          await queueInTransaction(tx, context, type, record, 'upsert');
        }
      }
    });
  }

  async function registerDevice(context) {
    const userAgent = global.navigator && global.navigator.userAgent || 'Web browser';
    const platform = global.navigator && global.navigator.platform || 'web';
    const name = userAgent.length > 96 ? userAgent.slice(0, 96) : userAgent;
    return HM.Services.Auth.getApi().post('/devices/register', {
      device_id: context.deviceId,
      name,
      platform: String(platform).slice(0, 32)
    });
  }

  async function ensureSeededIfNeeded() {
    const count = await repos().categories.count();
    if (count === 0 && HM.Services.Profile && HM.Services.Profile.ensureSeeded) {
      await HM.Services.Profile.ensureSeeded();
    }
  }

  async function start() {
    if (!HM.Services || !HM.Services.Auth || !HM.Services.Auth.isServerMode()) return { enabled: false, reason: 'local-mode' };
    const user = HM.AppState && HM.AppState.state && HM.AppState.state.authUser;
    if (!user || !user.id) return { enabled: false, reason: 'not-authenticated' };
    const userId = String(user.id);

    const boundUserId = await repos().metadata.get('serverBoundUserId');
    if (boundUserId && String(boundUserId) !== userId) {
      throw new Error('این دستگاه به حساب دیگری متصل است. برای ورود با حساب جدید، ابتدا از داده‌های محلی پشتیبان بگیرید و آن‌ها را پاک کنید.');
    }
    if (!boundUserId) await repos().metadata.set('serverBoundUserId', userId);

    const enabled = await repos().metadata.get(enabledKey(userId), true);
    if (enabled === false) {
      startListeners();
      await ensureSeededIfNeeded();
      HM.AppState.state.syncStatus = await getStatus();
      HM.AppState.notify('sync');
      return { enabled: false, reason: 'disabled-by-user' };
    }

    const context = await getSyncContext();
    await registerDevice(context);

    const initialized = await repos().metadata.get(initializedKey(userId), false);
    if (!initialized) {
      const values = await Promise.all([
        HM.Services.Auth.getApi().get('/sync/status'),
        countLocalRecords()
      ]);
      const serverStatus = values[0];
      const localCount = values[1];
      const serverHasData = Number(serverStatus && serverStatus.data && serverStatus.data.last_sequence || 0) > 0;

      if (localCount > 0 && !serverHasData) {
        const accepted = await HM.Components.UI.confirmDialog({
          title: 'ارسال اطلاعات این دستگاه به حساب',
          message: 'اطلاعات مالی موجود در این مرورگر به حساب کاربری شما روی سرور ارسال می‌شود تا روی دستگاه‌های دیگر هم در دسترس باشد. این انتقال شامل داده‌های مالی ثبت‌شده در این دستگاه است.',
          confirmText: 'ارسال اطلاعات',
          cancelText: 'فعلاً نه'
        });
        if (accepted) {
          await initialImport(context);
        } else {
          await repos().metadata.set(enabledKey(userId), false);
          await repos().metadata.set(initializedKey(userId), true);
          await ensureSeededIfNeeded();
          HM.AppState.state.syncStatus = await getStatus();
          HM.AppState.notify('sync');
          startListeners();
          return { enabled: false, reason: 'initial-import-declined' };
        }
      } else if (localCount > 0 && serverHasData) {
        const accepted = await HM.Components.UI.confirmDialog({
          title: 'داده محلی و سرور هم‌زمان وجود دارند',
          message: 'برای جلوگیری از ادغام اشتباه، داده‌های مالی این دستگاه پاک می‌شوند و نسخه حساب سرور دریافت می‌شود. اگر به داده‌های محلی نیاز دارید، ابتدا از تنظیمات فایل پشتیبان بگیرید.',
          confirmText: 'پاک‌کردن محلی و دریافت از سرور',
          cancelText: 'فعلاً همگام‌سازی نکن'
        });
        if (accepted) {
          await clearLocalFinancialData(userId);
        } else {
          await repos().metadata.set(enabledKey(userId), false);
          await repos().metadata.set(initializedKey(userId), true);
          await ensureSeededIfNeeded();
          HM.AppState.state.syncStatus = await getStatus();
          HM.AppState.notify('sync');
          startListeners();
          return { enabled: false, reason: 'local-server-data-collision' };
        }
      }

      await repos().metadata.set(initializedKey(userId), true);
    }

    await syncNow();
    await ensureSeededIfNeeded();
    await pushPending();
    startListeners();
    return { enabled: true };
  }

  function startListeners() {
    if (listenersStarted || typeof global.addEventListener !== 'function') return;
    global.addEventListener('online', onOnline);
    if (global.document) global.document.addEventListener('visibilitychange', onVisibilityChange);
    listenersStarted = true;
  }

  function stopListeners() {
    if (!listenersStarted) return;
    if (global.removeEventListener) global.removeEventListener('online', onOnline);
    if (global.document) global.document.removeEventListener('visibilitychange', onVisibilityChange);
    listenersStarted = false;
  }

  function onOnline() { schedule(500); }
  function onVisibilityChange() {
    if (global.document && global.document.visibilityState === 'visible') schedule(500);
  }

  function schedule(delay = 1200) {
    if (!HM.Services || !HM.Services.Auth || !HM.Services.Auth.isServerMode()) return;
    if (!HM.AppState || !HM.AppState.state || !HM.AppState.state.authUser) return;
    if (scheduleTimer) global.clearTimeout(scheduleTimer);
    scheduleTimer = global.setTimeout(() => {
      scheduleTimer = null;
      syncNow().catch((error) => console.warn('[sync]', error));
    }, delay);
  }

  async function getQueuedBatch(userId) {
    const all = await db().transaction('syncOutbox', 'readonly', (tx) => tx.byIndex('syncOutbox', 'by-user', userId));
    const queued = all.filter((item) => item.status === 'queued').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const seen = new Set();
    return queued.filter((item) => {
      const key = item.aggregateType + ':' + item.aggregateId;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 50);
  }

  async function markSending(operations) {
    await db().transaction('syncOutbox', 'readwrite', async (tx) => {
      for (const operation of operations) {
        const current = await tx.get('syncOutbox', operation.id);
        if (!current || current.status !== 'queued') continue;
        current.status = 'sending';
        current.attemptCount = Number(current.attemptCount || 0) + 1;
        current.updatedAt = nowIso();
        await tx.put('syncOutbox', current);
      }
    });
  }

  async function resetSending(operations, error) {
    await db().transaction('syncOutbox', 'readwrite', async (tx) => {
      for (const operation of operations) {
        const current = await tx.get('syncOutbox', operation.id);
        if (!current || current.status !== 'sending') continue;
        current.status = 'queued';
        current.lastError = error && error.message || 'Network error';
        current.updatedAt = nowIso();
        await tx.put('syncOutbox', current);
      }
    });
  }

  async function applyPushResults(userId, operations, results) {
    const storeNames = Array.from(new Set(
      operations.map((operation) => STORE_BY_TYPE[operation.aggregateType]).filter(Boolean).concat(['syncOutbox', 'syncStates', 'syncConflicts'])
    ));
    await db().transaction(storeNames, 'readwrite', async (tx) => {
      for (const operation of operations) {
        const result = results.find((item) => item.operation_id === operation.operationId);
        const current = await tx.get('syncOutbox', operation.id);
        if (!current) continue;
        const syncId = stateKey(userId, operation.aggregateType, operation.aggregateId);
        const syncState = await tx.get('syncStates', syncId) || {
          id: syncId,
          userId,
          aggregateType: operation.aggregateType,
          aggregateId: operation.aggregateId,
          serverVersion: 0,
          serverSequence: 0,
          status: 'pending'
        };

        if (result && (result.status === 'accepted' || result.status === 'duplicate')) {
          await tx.del('syncOutbox', operation.id);
          syncState.serverVersion = Number(result.server_version || syncState.serverVersion || 0);
          syncState.serverSequence = Number(result.server_sequence || syncState.serverSequence || 0);
          syncState.status = 'synced';
          syncState.lastSyncedAt = nowIso();

          const store = STORE_BY_TYPE[operation.aggregateType];
          if (store && operation.operationType === 'upsert' && result.server_record && result.server_record.data) {
            await tx.put(store, result.server_record.data);
          } else if (store && operation.operationType === 'delete') {
            await tx.del(store, operation.aggregateId);
          }

          const siblings = await tx.byIndex('syncOutbox', 'by-user-aggregate', [userId, operation.aggregateType, operation.aggregateId]);
          for (const sibling of siblings) {
            if (sibling.status === 'queued') {
              sibling.baseVersion = syncState.serverVersion;
              sibling.updatedAt = nowIso();
              await tx.put('syncOutbox', sibling);
            }
          }
        } else if (result && result.status === 'conflict') {
          current.status = 'conflicted';
          current.conflictId = result.conflict_id;
          current.lastError = 'تعارض نسخه؛ انتخاب کاربر لازم است.';
          current.updatedAt = nowIso();
          await tx.put('syncOutbox', current);

          await tx.put('syncConflicts', {
            id: result.conflict_id,
            userId,
            operationId: operation.operationId,
            aggregateType: operation.aggregateType,
            aggregateId: operation.aggregateId,
            baseVersion: operation.baseVersion,
            serverVersion: Number(result.server_version || 0),
            serverRecord: result.server_record || null,
            localPayload: operation.payload,
            status: 'open',
            createdAt: nowIso()
          });
          syncState.serverVersion = Number(result.server_version || 0);
          syncState.status = 'conflicted';

          const siblings = await tx.byIndex('syncOutbox', 'by-user-aggregate', [userId, operation.aggregateType, operation.aggregateId]);
          for (const sibling of siblings) {
            if (sibling.id !== operation.id && sibling.status === 'queued') {
              sibling.status = 'blocked';
              sibling.updatedAt = nowIso();
              await tx.put('syncOutbox', sibling);
            }
          }
        } else {
          current.status = 'rejected';
          current.lastError = result && result.error && result.error.details
            ? Object.values(result.error.details).flat().join(' ')
            : result && result.error && result.error.code || 'عملیات توسط سرور پذیرفته نشد.';
          current.updatedAt = nowIso();
          await tx.put('syncOutbox', current);
          syncState.status = 'rejected';
        }

        await tx.put('syncStates', syncState);
      }
    });
  }

  async function pushPending(context) {
    const ctx = context || await getSyncContext();
    if (!ctx) return;
    for (let batchNumber = 0; batchNumber < 100; batchNumber++) {
      const batch = await getQueuedBatch(ctx.userId);
      if (!batch.length) return;
      await markSending(batch);
      const operations = batch.map((item) => ({
        operation_id: item.operationId,
        aggregate_type: item.aggregateType,
        aggregate_id: item.aggregateId,
        operation_type: item.operationType,
        base_version: item.baseVersion,
        schema_version: item.schemaVersion,
        client_created_at: item.createdAt,
        payload: item.payload
      }));

      try {
        const response = await HM.Services.Auth.getApi().post('/sync/push', {
          device_id: ctx.deviceId,
          operations
        });
        await applyPushResults(ctx.userId, batch, response && response.data && response.data.results || []);
      } catch (error) {
        await resetSending(batch, error);
        throw error;
      }
    }
  }

  async function applyPullPage(userId, changes, cursor) {
    const types = Array.from(new Set(changes.map((change) => STORE_BY_TYPE[change.aggregate_type]).filter(Boolean)));
    const storeNames = Array.from(new Set(types.concat(['syncOutbox', 'syncStates', 'appMetadata'])));
    await db().transaction(storeNames, 'readwrite', async (tx) => {
      for (const change of changes) {
        const store = STORE_BY_TYPE[change.aggregate_type];
        if (!store) continue;
        const pending = await tx.byIndex('syncOutbox', 'by-user-aggregate', [userId, change.aggregate_type, change.aggregate_id]);
        if (pending.some((item) => PENDING_STATUSES.has(item.status))) {
          // Preserve local pending work. Its next push will receive the authoritative server conflict.
          continue;
        }

        if (change.change_type === 'delete') {
          await tx.del(store, change.aggregate_id);
        } else if (change.record && change.record.data) {
          await tx.put(store, change.record.data);
        }

        const id = stateKey(userId, change.aggregate_type, change.aggregate_id);
        const syncState = await tx.get('syncStates', id) || {
          id,
          userId,
          aggregateType: change.aggregate_type,
          aggregateId: change.aggregate_id
        };
        syncState.serverVersion = Number(change.aggregate_version || 0);
        syncState.serverSequence = Number(change.sequence || 0);
        syncState.status = 'synced';
        syncState.lastSyncedAt = nowIso();
        await tx.put('syncStates', syncState);
      }

      const key = cursorKey(userId);
      await tx.put('appMetadata', { key, value: cursor, updatedAt: nowIso() });
    });
  }

  async function pullChanges(context) {
    const ctx = context || await getSyncContext();
    if (!ctx) return;
    for (let page = 0; page < 100; page++) {
      const cursor = await repos().metadata.get(cursorKey(ctx.userId));
      const query = cursor ? '?cursor=' + encodeURIComponent(cursor) + '&limit=100' : '?limit=100';
      const response = await HM.Services.Auth.getApi().get('/sync/pull' + query);
      const data = response && response.data || {};
      const changes = Array.isArray(data.changes) ? data.changes : [];
      await applyPullPage(ctx.userId, changes, data.next_cursor || cursor || '');
      if (!data.has_more) return;
    }
  }

  async function syncNow() {
    if (syncingPromise) return syncingPromise;
    const context = await getSyncContext();
    if (!context) return { enabled: false };
    syncingPromise = (async () => {
      await pushPending(context);
      await pullChanges(context);
      await repos().metadata.set('sync:last-success:' + context.userId, nowIso());
      HM.AppState.state.syncStatus = await getStatus();
      HM.AppState.notify('sync');
      return HM.AppState.state.syncStatus;
    })();
    try {
      return await syncingPromise;
    } finally {
      syncingPromise = null;
    }
  }

  async function getStatus() {
    const user = HM.AppState && HM.AppState.state && HM.AppState.state.authUser;
    if (!user || !user.id) return { enabled: false, pending: 0, conflicts: 0 };
    const userId = String(user.id);
    const values = await Promise.all([
      db().transaction('syncOutbox', 'readonly', (tx) => tx.byIndex('syncOutbox', 'by-user', userId)),
      db().transaction('syncConflicts', 'readonly', (tx) => tx.byIndex('syncConflicts', 'by-user', userId)),
      repos().metadata.get('sync:last-success:' + userId),
      repos().metadata.get(enabledKey(userId), true)
    ]);
    const all = values[0];
    const conflicts = values[1];
    return {
      enabled: values[3] !== false,
      pending: all.filter((item) => ['queued', 'sending', 'blocked'].includes(item.status)).length,
      rejected: all.filter((item) => item.status === 'rejected').length,
      conflicts: conflicts.filter((item) => item.status === 'open').length,
      lastSuccess: values[2]
    };
  }

  async function resolveConflict(conflictId, resolution) {
    const user = HM.AppState && HM.AppState.state && HM.AppState.state.authUser;
    if (!user || !user.id) throw new Error('برای حل تعارض باید وارد حساب شوید.');
    const userId = String(user.id);
    const conflict = await db().transaction('syncConflicts', 'readonly', (tx) => tx.get('syncConflicts', conflictId));
    if (!conflict) throw new Error('تعارض موردنظر پیدا نشد.');

    const body = { resolution };
    if (resolution === 'client') body.new_operation_id = newUuid();
    const response = await HM.Services.Auth.getApi().post('/sync/conflicts/' + conflictId + '/resolve', body);
    const result = response && response.data || {};
    const store = STORE_BY_TYPE[conflict.aggregateType];
    const storeNames = Array.from(new Set([store, 'syncOutbox', 'syncStates', 'syncConflicts'].filter(Boolean)));

    await db().transaction(storeNames, 'readwrite', async (tx) => {
      const serverRecord = result.server_record || null;
      if (store) {
        if (!serverRecord || serverRecord.deleted_at) await tx.del(store, conflict.aggregateId);
        else if (serverRecord.data) await tx.put(store, serverRecord.data);
      }

      const allOps = await tx.byIndex('syncOutbox', 'by-user-aggregate', [userId, conflict.aggregateType, conflict.aggregateId]);
      for (const operation of allOps) {
        if (operation.id === conflict.operationId || (resolution === 'server' && ['blocked', 'conflicted'].includes(operation.status))) {
          await tx.del('syncOutbox', operation.id);
        } else if (resolution === 'client' && ['blocked', 'queued'].includes(operation.status)) {
          operation.status = 'queued';
          operation.baseVersion = Number(serverRecord && serverRecord.version || result.server_version || conflict.serverVersion);
          operation.updatedAt = nowIso();
          await tx.put('syncOutbox', operation);
        }
      }

      const id = stateKey(userId, conflict.aggregateType, conflict.aggregateId);
      const syncState = await tx.get('syncStates', id) || { id, userId, aggregateType: conflict.aggregateType, aggregateId: conflict.aggregateId };
      syncState.serverVersion = Number(serverRecord && serverRecord.version || result.server_version || conflict.serverVersion);
      syncState.status = 'synced';
      syncState.lastSyncedAt = nowIso();
      await tx.put('syncStates', syncState);
      await tx.del('syncConflicts', conflictId);
    });

    await syncNow();
    return result;
  }

  async function enableSync() {
    const user = HM.AppState && HM.AppState.state && HM.AppState.state.authUser;
    if (!user || !user.id) throw new Error('برای فعال‌کردن Sync باید وارد حساب شوید.');
    await repos().metadata.set(enabledKey(String(user.id)), true);
    await repos().metadata.remove(initializedKey(String(user.id)));
    return start();
  }

  async function disableSync() {
    const user = HM.AppState && HM.AppState.state && HM.AppState.state.authUser;
    if (!user || !user.id) return;
    await repos().metadata.set(enabledKey(String(user.id)), false);
    if (scheduleTimer) global.clearTimeout(scheduleTimer);
    scheduleTimer = null;
    HM.AppState.state.syncStatus = await getStatus();
    HM.AppState.notify('sync');
    return HM.AppState.state.syncStatus;
  }

  async function stop() {
    if (scheduleTimer) global.clearTimeout(scheduleTimer);
    scheduleTimer = null;
    stopListeners();
  }

  HM.Services = HM.Services || {};
  HM.Services.Sync = {
    getDeviceId,
    getSyncContext,
    queueInTransaction,
    start,
    stop,
    schedule,
    syncNow,
    pushPending,
    pullChanges,
    getStatus,
    resolveConflict,
    enableSync,
    disableSync,
    initialImport,
    clearLocalFinancialData
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Services.Sync;
})(typeof window !== 'undefined' ? window : globalThis);
