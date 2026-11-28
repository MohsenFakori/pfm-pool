// Runtime configuration for local-first and server-auth modes.
(function (global) {
  'use strict';
  const config = global.HM_CONFIG = global.HM_CONFIG || {};

  if (!config.authMode) config.authMode = 'local';

  if (!config.apiBaseUrl) {
    const location = global.location;
    const localHost = location && ['127.0.0.1', 'localhost'].includes(location.hostname);
    const localFrontendPort = location && ['4020', '5173'].includes(location.port);
    config.apiBaseUrl = localHost && localFrontendPort
      ? `${location.protocol}//${location.hostname}:8000/api/v1`
      : '/api/v1';
  }
})(typeof window !== 'undefined' ? window : globalThis);
