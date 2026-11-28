/* eslint-disable */
// services/auth-service.js — server session authentication; no token is persisted in browser storage.
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../infrastructure/api-client.js');
    require('../app/app-state.js');
  }

  const { createApiClient } = HM.Infra.ApiClient;
  const { state, notify } = HM.AppState;
  let api = null;

  function isServerMode() {
    return global.HM_CONFIG?.authMode === 'server';
  }

  function getApi() {
    if (!api) {
      api = createApiClient({ baseUrl: global.HM_CONFIG?.apiBaseUrl || '/api/v1' });
    }
    return api;
  }

  async function applyUserProfile(user) {
    const remote = user?.profile;
    const profileService = HM.Services?.Profile;
    if (!remote || !profileService) return;
    const local = await profileService.getProfile();
    if (!local) return;
    const updated = await profileService.updateProfile(local.id, {
      displayName: remote.display_name || user.name || local.displayName,
      calendarType: remote.calendar_type || local.calendarType,
      digitStyle: remote.digit_style || local.digitStyle
    });
    HM.AppState.setProfile(updated);
  }

  function setUser(user, status) {
    state.authUser = user || null;
    state.authStatus = status;
    state.authError = null;
    notify('auth');
  }

  async function bindLocalAccount(user) {
    const metadata = HM.Repos?.repos?.metadata;
    if (!metadata) throw new Error('ذخیره‌سازی محلی برای اتصال حساب آماده نیست.');
    const current = await metadata.get('serverBoundUserId');
    const userId = String(user.id);
    if (current && String(current) !== userId) {
      const error = new Error('این دستگاه به حساب دیگری متصل است. برای ورود با حساب جدید، ابتدا از داده‌های محلی پشتیبان بگیرید و آن‌ها را پاک کنید.');
      error.code = 'LOCAL_ACCOUNT_MISMATCH';
      throw error;
    }
    if (!current) await metadata.set('serverBoundUserId', userId);
  }

  async function activateUser(user) {
    try {
      await bindLocalAccount(user);
      state.authUser = user;
      state.authStatus = 'authenticated';
      if (HM.Services.Sync?.start) await HM.Services.Sync.start();
      await applyUserProfile(user);
      notify('auth');
      return user;
    } catch (error) {
      await getApi().post('/auth/logout', {}).catch(() => null);
      if (HM.Services.Sync?.stop) await HM.Services.Sync.stop();
      setUser(null, 'unauthenticated');
      throw error;
    }
  }

  async function restoreSession() {
    try {
      const response = await getApi().get('/auth/me');
      const user = response?.data?.user || null;
      if (user) await activateUser(user);
      else setUser(null, 'unauthenticated');
      return { authenticated: Boolean(user), user };
    } catch (error) {
      if (error?.status === 401) {
        setUser(null, 'unauthenticated');
        return { authenticated: false, user: null };
      }
      if (error?.code === 'LOCAL_ACCOUNT_MISMATCH') {
        setUser(null, 'unauthenticated');
        state.authError = error.message;
        return { authenticated: false, user: null, error: error.message };
      }
      throw error;
    }
  }

  async function login({ email, password, remember = false }) {
    const response = await getApi().post('/auth/login', { email, password, remember });
    const user = response?.data?.user || null;
    if (!user) throw new Error('پاسخ حساب کاربری از سرور دریافت نشد.');
    try {
      await activateUser(user);
      return user;
    } catch (error) {
      await getApi().post('/auth/logout', {}).catch(() => null);
      throw error;
    }
  }

  async function register({ name, email, password, passwordConfirmation }) {
    const bound = await HM.Repos.repos.metadata.get('serverBoundUserId');
    if (bound) {
      throw new Error('این دستگاه قبلاً به یک حساب متصل شده است. برای ساخت حساب جدید، ابتدا از داده‌های محلی پشتیبان بگیرید و آن‌ها را پاک کنید.');
    }
    const response = await getApi().post('/auth/register', {
      name,
      email,
      password,
      password_confirmation: passwordConfirmation
    });
    const user = response?.data?.user || null;
    if (!user) throw new Error('پاسخ حساب کاربری از سرور دریافت نشد.');
    try {
      await activateUser(user);
      return user;
    } catch (error) {
      await getApi().post('/auth/logout', {}).catch(() => null);
      throw error;
    }
  }

  async function logout() {
    await getApi().post('/auth/logout', {});
    if (HM.Services.Sync?.stop) await HM.Services.Sync.stop();
    setUser(null, 'unauthenticated');
  }

  async function sendVerification() {
    return getApi().post('/auth/email/verification-notification', {});
  }

  function currentUser() { return state.authUser; }
  function getApiBaseUrl() { return global.HM_CONFIG?.apiBaseUrl || '/api/v1'; }

  HM.Services = HM.Services || {};
  HM.Services.Auth = { isServerMode, getApi, getApiBaseUrl, restoreSession, login, register, logout, sendVerification, currentUser, applyUserProfile };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Services.Auth;
})(typeof window !== 'undefined' ? window : globalThis);
