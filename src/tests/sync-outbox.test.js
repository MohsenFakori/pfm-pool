const { test, assertEqual, assert } = require('./framework.js');

require('../infrastructure/ids.js');
require('../app/app-state.js');
const Sync = require('../services/sync-service.js');

function fakeTransaction(syncState = null) {
  const rows = new Map();
  if (syncState) rows.set('syncStates:' + syncState.id, syncState);
  return {
    rows,
    async get(store, key) {
      return rows.get(store + ':' + key) || null;
    },
    async byIndex(store, index, key) {
      if (store !== 'syncOutbox' || index !== 'by-user-aggregate') return [];
      return Array.from(rows.values()).filter((row) =>
        row && row.userId === key[0] &&
        row.aggregateType === key[1] &&
        row.aggregateId === key[2]
      );
    },
    async put(store, record) {
      rows.set(store + ':' + record.id, record);
      return record.id;
    }
  };
}

test('Sync Outbox: creates UUID operation with current server base version', async () => {
  const tx = fakeTransaction({
    id: '42:account:acc_1',
    userId: '42',
    aggregateType: 'account',
    aggregateId: 'acc_1',
    serverVersion: 3
  });
  const context = { userId: '42', deviceId: 'device-uuid' };
  const operation = await Sync.queueInTransaction(tx, context, 'account', {
    id: 'acc_1',
    name: 'Main account',
    currency: 'IRT'
  }, 'upsert');

  assert(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(operation.operationId), 'operation ID باید UUID v4 باشد');
  assertEqual(operation.baseVersion, 3);
  assertEqual(operation.status, 'queued');
  assertEqual(operation.payload.name, 'Main account');
});

test('Sync Outbox: coalesces unsent updates and converts a pending create into a tombstone', async () => {
  const tx = fakeTransaction();
  const context = { userId: '42', deviceId: 'device-uuid' };
  const first = await Sync.queueInTransaction(tx, context, 'account', { id: 'acc_1', name: 'First' }, 'upsert');
  const second = await Sync.queueInTransaction(tx, context, 'account', { id: 'acc_1', name: 'Latest' }, 'upsert');
  const deleted = await Sync.queueInTransaction(tx, context, 'account', { id: 'acc_1', name: 'Latest' }, 'delete');

  assertEqual(first.operationId, second.operationId);
  assertEqual(second.operationId, deleted.operationId);
  assertEqual(deleted.operationType, 'delete');
  assertEqual(deleted.payload, null);
  const operations = Array.from(tx.rows.values()).filter((row) => row && row.operationId);
  assertEqual(operations.length, 1);
});

test('Sync Outbox: same aggregate ID is isolated by account owner', async () => {
  const tx = fakeTransaction();
  await Sync.queueInTransaction(tx, { userId: 'user-a', deviceId: 'device-a' }, 'account', { id: 'acc_shared', name: 'A' });
  await Sync.queueInTransaction(tx, { userId: 'user-b', deviceId: 'device-b' }, 'account', { id: 'acc_shared', name: 'B' });

  const operations = Array.from(tx.rows.values()).filter((row) => row && row.operationId);
  assertEqual(operations.length, 2);
  assert(operations.some((row) => row.userId === 'user-a'));
  assert(operations.some((row) => row.userId === 'user-b'));
});
