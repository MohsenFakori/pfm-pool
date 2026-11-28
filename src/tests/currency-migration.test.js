// Tests for the v4 Toman currency-code migration.
const { test, assertEqual } = require('./framework.js');
const { SCHEMA_VERSION, normalizeLegacyCurrencyFields, planMigrations } = require('../infrastructure/migrations.js');
const { validateBackup } = require('../domain/backup-format.js');

test('Currency migration: upgrades legacy IRR fields without changing amounts', () => {
  const record = {
    currency: 'IRR',
    amountMinor: 1250000,
    baseCurrency: 'IRR',
    exchangeRates: { USD_IRR: 72000, effectiveAt: '2026-11-01T00:00:00Z' },
    nested: [{ quoteCurrency: 'IRR', rate: 72000 }]
  };
  assertEqual(normalizeLegacyCurrencyFields(record), true);
  assertEqual(record.currency, 'IRT');
  assertEqual(record.baseCurrency, 'IRT');
  assertEqual(record.amountMinor, 1250000);
  assertEqual(record.exchangeRates.USD_IRT, 72000);
  assertEqual(Object.prototype.hasOwnProperty.call(record.exchangeRates, 'USD_IRR'), false);
  assertEqual(record.nested[0].quoteCurrency, 'IRT');
});

test('Currency migration: is idempotent', () => {
  const record = { currency: 'IRT', amountMinor: 9900 };
  assertEqual(normalizeLegacyCurrencyFields(record), false);
  assertEqual(record.amountMinor, 9900);
});

test('IndexedDB schema: version 5 adds durable sync stores after currency migration', () => {
  assertEqual(SCHEMA_VERSION, 5);
  assertEqual(planMigrations(4, 5)[0].to, 5);
});

test('Backup: schema v5 can be restored and future schemas are rejected', () => {
  const base = { format: 'hamrah-mali-backup', version: 1, stores: { profiles: [{ displayName: 'کاربر' }] } };
  assertEqual(validateBackup({ ...base, schemaVersion: 5 }).ok, true);
  assertEqual(validateBackup({ ...base, schemaVersion: 6 }).ok, false);
});
