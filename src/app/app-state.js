/* eslint-disable */
// app/app-state.js — classic script (بدون ES Module)؛ namespace: HM.AppState
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است

// وضعیت اپ (app-state) — اشتراک ساده + آینه تنظیمات در LocalStorage برای بوت سریع
const LS_KEY = 'hamrah-mali:settings';

const listeners = new Set();
const state = {
  booted: false,
  profile: null,              // UserProfile جاری
  authUser: null,
  authStatus: 'unknown',
  authError: null,
  syncStatus: null,
  settings: {
    calendar: 'jalali',       // تقویم نمایشی
    digitStyle: 'fa'          // ارقام فارسی/لاتین
  },
  dataVersion: 0,             // شماره تغییر داده (invalidation کش داشبورد)
  route: { name: 'dashboard', params: {} }
};

function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function notify(reason) {
  for (const fn of listeners) {
    try { fn(reason); } catch (err) { console.error('app-state listener error', err); }
  }
}

function setProfile(profile) {
  state.profile = profile;
  if (profile) {
    state.settings.calendar = profile.calendarType || 'jalali';
    state.settings.digitStyle = profile.digitStyle || 'fa';
    persistSettingsMirror();
  }
  notify('profile');
}

function updateSettings(patch) {
  Object.assign(state.settings, patch);
  persistSettingsMirror();
  notify('settings');
}

/** پس از هر تغییر داده: افزایش نسخه و اطلاع به مشترک‌ها (بازرسم داشبورد و…) */
function bumpData(reason = 'data') {
  state.dataVersion += 1;
  notify(reason);
}

function persistSettingsMirror() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify({ settings: state.settings, profileName: state.profile?.displayName ?? null }));
  } catch { /* Private mode — نادیده بگیر */ }
}

function loadSettingsMirror() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.settings) Object.assign(state.settings, parsed.settings);
    return parsed;
  } catch { return null; }
}

function fmtOpts() {
  return { calendar: state.settings.calendar, digitStyle: state.settings.digitStyle };
}

  HM.AppState = HM.AppState || {};
  HM.AppState = { state, subscribe, notify, setProfile, updateSettings, bumpData, loadSettingsMirror, fmtOpts };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.AppState;
})(typeof window !== 'undefined' ? window : globalThis);
