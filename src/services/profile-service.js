/* eslint-disable */
// services/profile-service.js — classic script (بدون ES Module)؛ namespace: HM.Services.Profile
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../repositories/index.js');
    require('../repositories/indexeddb/seed.js');
    require('../infrastructure/migrations.js');
    require('../infrastructure/errors.js');
    require('../utils/validators.js');
  }
  const { repos, newId } = HM.Repos;
  const { buildDefaultCategories } = HM.Repos.Seed;
  const { SCHEMA_VERSION } = HM.Infra.Migrations;
  const { ValidationError } = HM.Infra.Errors;
  const { validateRequiredName, validateCurrency } = HM.Utils.Validators;

// سرویس پروفایل و راه‌اندازی (فاز ۵) — seed، تنظیمات، ارزیابی اولیه





const APP_VERSION = '1.0.0';

async function ensureSeeded() {
  const cats = await repos.categories.list();
  if (cats.length === 0) {
    const now = new Date().toISOString();
    const defaults = buildDefaultCategories(now);
    await repos.db.transaction('categories', 'readwrite', (t) =>
      Promise.all(defaults.map((c) => t.put('categories', c)))
    );
  }
  const sv = await repos.metadata.get('schemaVersion');
  if (sv == null) await repos.metadata.set('schemaVersion', SCHEMA_VERSION);
}

async function getProfile() {
  const list = await repos.profiles.list();
  return list[0] || null;
}

/** Create a minimal profile so the app can start without a setup wizard. */
async function ensureProfile() {
  const existing = await getProfile();
  if (existing) return existing;
  return createProfile({ displayName: 'کاربر', baseCurrency: 'IRR' });
}

async function createProfile({ displayName, baseCurrency = 'IRR', calendarType = 'jalali', digitStyle = 'fa', onboardingStatus = 'profile-done' }) {
  const name = validateRequiredName(displayName, { label: 'نام نمایشی', field: 'displayName' });
  const currency = validateCurrency(baseCurrency);
  const now = new Date().toISOString();
  const existing = await getProfile();
  if (existing) throw new ValidationError('پروفایل از قبل وجود دارد؛ از ویرایش استفاده کنید.', 'displayName');
  const profile = {
    id: newId('p'),
    displayName: name,
    baseCurrency: currency,
    calendarType,
    digitStyle,
    onboardingStatus,
    createdAt: now,
    updatedAt: now
  };
  await repos.profiles.create(profile);
  return profile;
}

async function updateProfile(id, patch) {
  return repos.profiles.update(id, (rec) => {
    if (patch.displayName != null) rec.displayName = validateRequiredName(patch.displayName, { label: 'نام نمایشی', field: 'displayName' });
    if (patch.baseCurrency != null) rec.baseCurrency = validateCurrency(patch.baseCurrency);
    if (patch.calendarType != null) rec.calendarType = patch.calendarType === 'gregorian' ? 'gregorian' : 'jalali';
    if (patch.digitStyle != null) rec.digitStyle = patch.digitStyle === 'en' ? 'en' : 'fa';
    if (patch.onboardingStatus != null) rec.onboardingStatus = patch.onboardingStatus;
    rec.updatedAt = new Date().toISOString();
    return rec;
  });
}

/* ---------- ارزیابی اولیه onboarding (ADR-005: برآورد، نه تراکنش) ---------- */
async function getInitialAssessment() {
  return repos.metadata.get('initialAssessment', {
    avgMonthlyIncomeMinor: null,
    monthlyExpenseEstimateMinor: null,
    debtChecked: false,
    hasNoDebt: false,
    capturedAt: null,
    source: 'onboarding'
  });
}

async function saveInitialAssessment(patch) {
  const current = await getInitialAssessment();
  const next = { ...current, ...patch, capturedAt: new Date().toISOString(), source: 'onboarding' };
  await repos.metadata.set('initialAssessment', next);
  return next;
}

async function getSettingsMeta() {
  return repos.metadata.get('settings', { lastBackupAt: null });
}
async function setLastBackupAt(iso) {
  const s = await getSettingsMeta();
  await repos.metadata.set('settings', { ...s, lastBackupAt: iso });
  return iso;
}

function appVersion() { return APP_VERSION; }

  HM.Services = HM.Services || {};
  HM.Services.Profile = HM.Services.Profile || {};
  HM.Services.Profile = { ensureSeeded, getProfile, ensureProfile, createProfile, updateProfile, getInitialAssessment, saveInitialAssessment, getSettingsMeta, setLastBackupAt, appVersion };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Services.Profile;
})(typeof window !== 'undefined' ? window : globalThis);
