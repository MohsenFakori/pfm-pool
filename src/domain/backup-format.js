/* eslint-disable */
// domain/backup-format.js — classic script (بدون ES Module)؛ namespace: HM.Domain.BackupFormat
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است

// قالب Backup JSON (PRD §10.13, §12 فاز ۱۱) — اعتبارسنجی خالص و قابل‌تست در Node
const BACKUP_FORMAT = 'hamrah-mali-backup';
const BACKUP_SUPPORTED_VERSIONS = [1];
const BACKUP_MAX_SCHEMA_VERSION = 5;

const BACKUP_STORE_KEYS = [
  'profiles', 'accounts', 'categories', 'transactions', 'exchangeRates', 'assets',
  'liabilities', 'goals', 'goalAllocations', 'budgets', 'coachRecommendations',
  'pyramidAssessments', 'monthlySnapshots', 'accountEffects', 'appMetadata'
];

/** ساختار فایل Backup */
function buildBackup({ schemaVersion, profile, stores, appVersion, checksum = null }) {
  return {
    format: BACKUP_FORMAT,
    version: 1,
    schemaVersion,
    exportedAt: new Date().toISOString(),
    appVersion,
    profile,
    stores,
    checksum
  };
}

/** اعتبارسنجی فایل — خطاها فارسی و قابل نمایش به کاربر */
function validateBackup(data) {
  if (data == null || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: 'فایل معتبر نیست (JSON object انتظار می‌رود).' };
  }
  if (data.format !== BACKUP_FORMAT) {
    return { ok: false, error: `این فایل Backup «همراه مالی» نیست (format: ${String(data.format)}).` };
  }
  if (!BACKUP_SUPPORTED_VERSIONS.includes(data.version)) {
    return { ok: false, error: `نسخه قالب Backup (${String(data.version)}) پشتیبانی نمی‌شود.` };
  }
  if (!Number.isInteger(data.schemaVersion) || data.schemaVersion < 1 || data.schemaVersion > BACKUP_MAX_SCHEMA_VERSION) {
    return { ok: false, error: `نسخه schema فایل (${String(data.schemaVersion)}) قابل بازیابی نیست.` };
  }
  if (!data.stores || typeof data.stores !== 'object' || Array.isArray(data.stores)) {
    return { ok: false, error: 'بخش stores فایل خراب است.' };
  }
  for (const key of BACKUP_STORE_KEYS) {
    const v = data.stores[key];
    if (v != null && !Array.isArray(v)) {
      return { ok: false, error: `بخش «${key}» باید آرایه باشد.` };
    }
  }
  if (!Array.isArray(data.stores.profiles) || data.stores.profiles.length === 0) {
    return { ok: false, error: 'در فایل، پروفایلی وجود ندارد.' };
  }
  // checksum اختیاری
  if (data.checksum != null && typeof data.checksum !== 'string') {
    return { ok: false, error: 'checksum فایل نامعتبر است.' };
  }
  return {
    ok: true,
    summary: {
      exportedAt: data.exportedAt || null,
      schemaVersion: data.schemaVersion,
      displayName: data.stores.profiles[0]?.displayName || '—',
      baseCurrency: data.stores.profiles[0]?.baseCurrency || '—',
      counts: Object.fromEntries(
        BACKUP_STORE_KEYS.map((k) => [k, Array.isArray(data.stores[k]) ? data.stores[k].length : 0])
      )
    }
  };
}

  HM.Domain = HM.Domain || {};
  HM.Domain.BackupFormat = HM.Domain.BackupFormat || {};
  HM.Domain.BackupFormat = { BACKUP_FORMAT, BACKUP_SUPPORTED_VERSIONS, BACKUP_MAX_SCHEMA_VERSION, BACKUP_STORE_KEYS, buildBackup, validateBackup };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Domain.BackupFormat;
})(typeof window !== 'undefined' ? window : globalThis);
