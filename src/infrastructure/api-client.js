/* eslint-disable */
// infrastructure/api-client.js — classic script; namespace: HM.Infra.ApiClient
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};

  class ApiError extends Error {
    constructor({ message, status = 0, code = 'API_ERROR', details = null, requestId = null }) {
      super(message || 'ارتباط با سرور ناموفق بود.');
      this.name = 'ApiError';
      this.status = status;
      this.code = code;
      this.details = details;
      this.requestId = requestId;
    }
  }

  function readCookieValue(cookieString, name) {
    const prefix = `${name}=`;
    const part = String(cookieString || '').split(';').map((item) => item.trim()).find((item) => item.startsWith(prefix));
    if (!part) return null;
    const value = part.slice(prefix.length);
    try { return decodeURIComponent(value); } catch { return value; }
  }

  function createApiClient({
    baseUrl = '/api/v1',
    csrfUrl = null,
    fetchImpl = global.fetch?.bind(global),
    cookieReader = () => global.document?.cookie || ''
  } = {}) {
    if (typeof fetchImpl !== 'function') throw new Error('Fetch API در این محیط در دسترس نیست.');
    const apiBase = String(baseUrl).replace(/\/+$/, '');
    const csrfEndpoint = csrfUrl || (/^https?:\/\//i.test(apiBase) ? new URL('/sanctum/csrf-cookie', apiBase).toString() : '/sanctum/csrf-cookie');
    let csrfPromise = null;
    let csrfReady = false;

    async function ensureCsrf() {
      const existing = readCookieValue(cookieReader(), 'XSRF-TOKEN');
      if (csrfReady && existing) return existing;
      if (!csrfPromise) {
        csrfPromise = (async () => {
          const response = await fetchImpl(csrfEndpoint, {
            method: 'GET',
            credentials: 'include',
            headers: { Accept: 'application/json' }
          });
          if (!response.ok) {
            throw new ApiError({ status: response.status, code: 'CSRF_INITIALIZATION_FAILED', message: 'آماده‌سازی نشست امن ناموفق بود.' });
          }
          const token = readCookieValue(cookieReader(), 'XSRF-TOKEN');
          if (!token) {
            throw new ApiError({ status: response.status, code: 'CSRF_COOKIE_MISSING', message: 'کوکی امنیتی سرور دریافت نشد.' });
          }
          csrfReady = true;
          return token;
        })().finally(() => { csrfPromise = null; });
      }
      return csrfPromise;
    }

    async function request(method, path, options = {}) {
      const verb = String(method || 'GET').toUpperCase();
      const route = String(path || '');
      if (!route.startsWith('/') || route.startsWith('//')) {
        throw new TypeError('مسیر API باید یک مسیر نسبی داخلی باشد.');
      }

      const headers = { Accept: 'application/json', ...(options.headers || {}) };
      const init = { method: verb, credentials: 'include', headers };
      if (options.signal) init.signal = options.signal;

      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(verb)) {
        headers['X-XSRF-TOKEN'] = await ensureCsrf();
      }
      if (options.body !== undefined) {
        headers['Content-Type'] = 'application/json';
        init.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
      }

      let response;
      try {
        response = await fetchImpl(`${apiBase}${route}`, init);
      } catch (error) {
        throw new ApiError({ code: 'NETWORK_ERROR', message: 'ارتباط با سرور برقرار نشد.' });
      }

      const raw = response.status === 204 ? '' : await response.text();
      let payload = null;
      if (raw) {
        try { payload = JSON.parse(raw); }
        catch {
          throw new ApiError({ status: response.status, code: 'INVALID_SERVER_RESPONSE', message: 'پاسخ سرور قابل خواندن نیست.' });
        }
      }

      if (!response.ok) {
        const error = payload?.error || {};
        throw new ApiError({
          status: response.status,
          code: error.code || 'API_ERROR',
          message: error.message || 'درخواست ناموفق بود.',
          details: error.details || null,
          requestId: error.request_id || null
        });
      }
      return payload;
    }

    return {
      request,
      get: (path, options) => request('GET', path, options),
      post: (path, body, options = {}) => request('POST', path, { ...options, body }),
      put: (path, body, options = {}) => request('PUT', path, { ...options, body }),
      patch: (path, body, options = {}) => request('PATCH', path, { ...options, body }),
      delete: (path, options) => request('DELETE', path, options)
    };
  }

  HM.Infra = HM.Infra || {};
  HM.Infra.ApiClient = { ApiError, createApiClient, readCookieValue };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Infra.ApiClient;
})(typeof window !== 'undefined' ? window : globalThis);
