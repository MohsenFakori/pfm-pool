/* eslint-disable */
// services/backup-service.js — classic script (بدون ES Module)؛ namespace: HM.Services.Backup
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../repositories/index.js');
    require('../domain/backup-format.js');
    require('../infrastructure/migrations.js');
    require('./profile-service.js');
  }
  const { repos, db } = HM.Repos;
  const { buildBackup, validateBackup, BACKUP_STORE_KEYS } = HM.Domain.BackupFormat;
  const { SCHEMA_VERSION, normalizeLegacyCurrencyFields } = HM.Infra.Migrations;
  const { appVersion, setLastBackupAt } = HM.Services.Profile;

// سرویس Backup/Restore (فاز ۱۱) — JSON نسخه‌دار، اعتبارسنجی، Restore اتمیک




/** خروجی کامل: همه موجودیت‌ها + روابط + نسخه schema + metadata */
async function exportBackup() {
  const stores = {};
  for (const key of BACKUP_STORE_KEYS) {
    if (key === 'appMetadata') {
      const metadata = await repos.metadata.db.transaction('appMetadata', 'readonly', (t) => t.getAll('appMetadata'));
      stores.appMetadata = metadata.filter((row) => row.key !== 'serverBoundUserId' && !String(row.key).startsWith('sync:'));
    } else {
      stores[key] = await repos[key].list();
    }
  }
  const profile = stores.profiles?.[0] || null;
  const backup = buildBackup({
    schemaVersion: SCHEMA_VERSION,
    profile,
    stores,
    appVersion: appVersion()
  });
  return backup;
}

async function exportBackupJson() {
  const backup = await exportBackup();
  return JSON.stringify(backup, null, 2);
}

/** اعتبارسنجی فایل + خلاصه برای تأیید کاربر (بدون نوشتن) */
function inspectBackupJson(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'فایل JSON معتبر نیست (ساختار خراب).' };
  }
  const v = validateBackup(data);
  if (!v.ok) return v;
  return v;
}

/**
 * Restore اتمیک — در یک تراکنش IndexedDB:
 * پاک‌سازی همه storeها + درج رکوردهای فایل؛ شکست → داده فعلی دست‌نخورده.
 */
async function restoreBackup(data) {
  const v = validateBackup(data);
  if (!v.ok) {
    const err = new Error(v.error);
    err.code = 'BACKUP_INVALID';
    throw err;
  }
  if (data.schemaVersion > SCHEMA_VERSION) {
    const err = new Error(`نسخه schema فایل (${data.schemaVersion}) از نسخه فعلی (${SCHEMA_VERSION}) جدیدتر است؛ اپ را به‌روز کنید.`);
    err.code = 'BACKUP_FUTURE_SCHEMA';
    throw err;
  }

  const currentMetadata = await db.transaction('appMetadata', 'readonly', (t) => t.getAll('appMetadata'));
  const boundUser = currentMetadata.find((row) => row.key === 'serverBoundUserId') || null;
  const deviceMetadata = boundUser
    ? currentMetadata.filter((row) => row.key === `sync:device:${boundUser.value}`)
    : [];
  const storeNames = [...BACKUP_STORE_KEYS, 'syncOutbox', 'syncStates', 'syncConflicts'];
  await db.transaction(storeNames, 'readwrite', (t) => {
    const ops = [];
    for (const key of storeNames) ops.push(t.clear(key));
    for (const key of BACKUP_STORE_KEYS) {
      const rows = data.stores[key] || [];
      for (const row of rows) {
        if (key === 'appMetadata' && (row.key === 'serverBoundUserId' || String(row.key).startsWith('sync:'))) continue;
        normalizeLegacyCurrencyFields(row);
        ops.push(t.put(key, row));
      }
    }
    if (boundUser) ops.push(t.put('appMetadata', boundUser));
    for (const row of deviceMetadata) ops.push(t.put('appMetadata', row));
    return Promise.all(ops);
  });
  return { ok: true, summary: v.summary };
}

/** حذف امن همه داده‌ها (تنظیمات) — بدون حذف خود پایگاه داده (سازگاری آینده) */
async function deleteAllData() {
  const storeNames = [...BACKUP_STORE_KEYS, 'syncOutbox', 'syncStates', 'syncConflicts'];
  await db.transaction(storeNames, 'readwrite', (t) =>
    Promise.all(storeNames.map((key) => t.clear(key)))
  );
}

async function markBackupTaken() {
  await setLastBackupAt(new Date().toISOString());
}

/** دانلود فایل Backup (Blob) */
function downloadBackupFile(jsonString) {
  const blob = new Blob([jsonString], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  a.href = url;
  a.download = `hamrah-mali-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

  HM.Services = HM.Services || {};
  HM.Services.Backup = HM.Services.Backup || {};
  HM.Services.Backup = { exportBackup, exportBackupJson, inspectBackupJson, restoreBackup, deleteAllData, markBackupTaken, downloadBackupFile };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Services.Backup;
})(typeof window !== 'undefined' ? window : globalThis);
