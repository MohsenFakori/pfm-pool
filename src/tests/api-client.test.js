// Tests for the Laravel Sanctum API transport.
const { test, assertEqual } = require('./framework.js');
const { createApiClient, ApiError } = require('../infrastructure/api-client.js');

test('API client: mutating requests initialize Sanctum CSRF and send the decoded token', async () => {
  const calls = [];
  let cookie = '';
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    if (url === '/sanctum/csrf-cookie') {
      cookie = 'XSRF-TOKEN=csrf%2Btoken';
      return { ok: true, status: 204, text: async () => '' };
    }
    return { ok: true, status: 200, text: async () => JSON.stringify({ data: { id: 'user-1' } }) };
  };
  const api = createApiClient({ fetchImpl, cookieReader: () => cookie });
  const response = await api.post('/auth/login', { email: 'user@example.com', password: 'secret' });
  assertEqual(response.data.id, 'user-1');
  assertEqual(calls.length, 2);
  assertEqual(calls[0].url, '/sanctum/csrf-cookie');
  assertEqual(calls[1].url, '/api/v1/auth/login');
  assertEqual(calls[1].options.credentials, 'include');
  assertEqual(calls[1].options.headers['X-XSRF-TOKEN'], 'csrf+token');
  assertEqual(calls[1].options.headers['Content-Type'], 'application/json');
});

test('API client: GET does not request CSRF cookie', async () => {
  const calls = [];
  const api = createApiClient({
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return { ok: true, status: 200, text: async () => JSON.stringify({ data: [] }) };
    }
  });
  await api.get('/plans');
  assertEqual(calls.length, 1);
  assertEqual(calls[0].url, '/api/v1/plans');
});

test('API client: maps Laravel validation errors into ApiError', async () => {
  const api = createApiClient({
    fetchImpl: async () => ({
      ok: false,
      status: 422,
      text: async () => JSON.stringify({
        error: { code: 'VALIDATION_FAILED', message: 'Invalid input', details: { email: ['Invalid'] }, request_id: 'req-1' }
      })
    })
  });
  let error;
  try { await api.get('/auth/me'); } catch (caught) { error = caught; }
  assertEqual(error instanceof ApiError, true);
  assertEqual(error.status, 422);
  assertEqual(error.code, 'VALIDATION_FAILED');
  assertEqual(error.details.email[0], 'Invalid');
  assertEqual(error.requestId, 'req-1');
});

test('API client: rejects external and protocol-relative paths', async () => {
  const api = createApiClient({ fetchImpl: async () => ({ ok: true, status: 200, text: async () => '{}' }) });
  let rejected = 0;
  try { await api.get('https://example.com'); } catch (error) { rejected += 1; }
  try { await api.get('//example.com'); } catch (error) { rejected += 1; }
  assertEqual(rejected, 2);
});

test('API client: absolute API origin derives the matching Sanctum CSRF URL', async () => {
  const calls = [];
  let cookie = '';
  const api = createApiClient({
    baseUrl: 'http://127.0.0.1:8000/api/v1',
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (url.endsWith('/sanctum/csrf-cookie')) {
        cookie = 'XSRF-TOKEN=local-token';
        return { ok: true, status: 204, text: async () => '' };
      }
      return { ok: true, status: 200, text: async () => JSON.stringify({ data: { ok: true } }) };
    },
    cookieReader: () => cookie
  });
  await api.post('/auth/login', { email: 'user@example.com', password: 'secret' });
  assertEqual(calls[0].url, 'http://127.0.0.1:8000/sanctum/csrf-cookie');
  assertEqual(calls[1].url, 'http://127.0.0.1:8000/api/v1/auth/login');
});
