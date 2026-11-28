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
    notify('auth');
  }

  async function restoreSession() {
    try {
      const response = await getApi().get('/auth/me');
      const user = response?.data?.user || null;
      setUser(user, user ? 'authenticated' : 'unauthenticated');
      if (user) await applyUserProfile(user);
      return { authenticated: Boolean(user), user };
    } catch (error) {
      if (error?.status === 401) {
        setUser(null, 'unauthenticated');
        return { authenticated: false, user: null };
      }
      throw error;
    }
  }

  async function login({ email, password, remember = false }) {
    const response = await getApi().post('/auth/login', { email, password, remember });
    const user = response?.data?.user || null;
    setUser(user, user ? 'authenticated' : 'unauthenticated');
    if (user) await applyUserProfile(user);
    return user;
  }

  async function register({ name, email, password, passwordConfirmation }) {
    const response = await getApi().post('/auth/register', {
      name,
      email,
      password,
      password_confirmation: passwordConfirmation
    });
    const user = response?.data?.user || null;
    setUser(user, user ? 'authenticated' : 'unauthenticated');
    if (user) await applyUserProfile(user);
    return user;
  }

  async function logout() {
    await getApi().post('/auth/logout', {});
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
