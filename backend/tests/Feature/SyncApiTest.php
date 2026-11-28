<?php

namespace Tests\Feature;

use App\Models\SyncChange;
use App\Models\SyncConflict;
use App\Models\SyncDevice;
use App\Models\SyncRecord;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class SyncApiTest extends TestCase
{
    use RefreshDatabase;

    private function makeUser(string $email = 'sync@example.com'): User
    {
        return User::query()->create([
            'name' => 'Sync User',
            'email' => $email,
            'password' => Hash::make('very-secure-password'),
        ]);
    }

    private function makeDevice(User $user): string
    {
        $id = (string) Str::uuid();

        SyncDevice::query()->create([
            'id' => $id,
            'user_id' => $user->id,
            'name' => 'Test browser',
            'platform' => 'web',
            'last_seen_at' => now(),
        ]);

        return $id;
    }

    private function operation(string $aggregateId, string $operationId, int $baseVersion, array $payload, string $type = 'upsert'): array
    {
        return [
            'operation_id' => $operationId,
            'aggregate_type' => 'account',
            'aggregate_id' => $aggregateId,
            'operation_type' => $type,
            'base_version' => $baseVersion,
            'schema_version' => 1,
            'client_created_at' => now()->toISOString(),
            'payload' => $type === 'delete' ? null : $payload,
        ];
    }

    public function test_push_is_idempotent_and_pull_returns_the_authoritative_change(): void
    {
        $user = $this->makeUser();
        $deviceId = $this->makeDevice($user);
        $aggregateId = 'acc_sync_test_01';
        $operationId = (string) Str::uuid();
        $operation = $this->operation($aggregateId, $operationId, 0, [
            'id' => $aggregateId,
            'name' => 'Main account',
            'currency' => 'IRT',
            'openingBalanceMinor' => 250000,
            'currentBalanceMinor' => 250000,
            'isActive' => true,
        ]);

        $this->actingAs($user)->postJson('/api/v1/sync/push', [
            'device_id' => $deviceId,
            'operations' => [$operation],
        ])->assertOk()
            ->assertJsonPath('data.results.0.status', 'accepted')
            ->assertJsonPath('data.results.0.server_version', 1);

        $this->actingAs($user)->postJson('/api/v1/sync/push', [
            'device_id' => $deviceId,
            'operations' => [$operation],
        ])->assertOk()
            ->assertJsonPath('data.results.0.status', 'duplicate');

        $this->assertSame(1, SyncChange::query()->where('user_id', $user->id)->count());
        $this->assertSame(1, SyncRecord::query()->where('user_id', $user->id)->count());

        $pull = $this->actingAs($user)->getJson('/api/v1/sync/pull')
            ->assertOk()
            ->assertJsonPath('data.changes.0.aggregate_id', $aggregateId)
            ->assertJsonPath('data.changes.0.aggregate_version', 1)
            ->assertJsonPath('data.changes.0.record.data.name', 'Main account');

        $cursor = $pull->json('data.next_cursor');
        $this->actingAs($user)->getJson('/api/v1/sync/pull?cursor='.urlencode($cursor))
            ->assertOk()
            ->assertJsonCount(0, 'data.changes');

        $otherUser = $this->makeUser('cursor-other@example.com');
        $this->actingAs($otherUser)->getJson('/api/v1/sync/pull?cursor='.urlencode($cursor))
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'VALIDATION_FAILED');
    }

    public function test_stale_write_creates_conflict_and_client_resolution_creates_a_new_version(): void
    {
        $user = $this->makeUser();
        $deviceId = $this->makeDevice($user);
        $aggregateId = 'acc_sync_conflict_01';

        $first = $this->operation($aggregateId, (string) Str::uuid(), 0, [
            'id' => $aggregateId,
            'name' => 'Version one',
            'currency' => 'IRT',
            'currentBalanceMinor' => 1000,
        ]);

        $this->actingAs($user)->postJson('/api/v1/sync/push', [
            'device_id' => $deviceId,
            'operations' => [$first],
        ])->assertOk()->assertJsonPath('data.results.0.status', 'accepted');

        $stale = $this->operation($aggregateId, (string) Str::uuid(), 0, [
            'id' => $aggregateId,
            'name' => 'Local edit',
            'currency' => 'IRT',
            'currentBalanceMinor' => 2000,
        ]);

        $conflictResponse = $this->actingAs($user)->postJson('/api/v1/sync/push', [
            'device_id' => $deviceId,
            'operations' => [$stale],
        ])->assertOk()->assertJsonPath('data.results.0.status', 'conflict');

        $conflictId = $conflictResponse->json('data.results.0.conflict_id');
        $this->assertDatabaseHas('sync_conflicts', ['id' => $conflictId, 'status' => 'open']);

        $this->actingAs($user)->postJson("/api/v1/sync/conflicts/{$conflictId}/resolve", [
            'resolution' => 'client',
            'new_operation_id' => (string) Str::uuid(),
        ])->assertOk()
            ->assertJsonPath('data.status', 'accepted')
            ->assertJsonPath('data.server_version', 2);

        $this->assertDatabaseHas('sync_conflicts', ['id' => $conflictId, 'status' => 'resolved', 'resolution' => 'client']);
        $this->assertSame(2, SyncRecord::query()->where('user_id', $user->id)->where('aggregate_id', $aggregateId)->value('version'));
    }

    public function test_delete_creates_tombstone_and_stale_upsert_cannot_resurrect_it(): void
    {
        $user = $this->makeUser();
        $deviceId = $this->makeDevice($user);
        $aggregateId = 'acc_sync_delete_01';

        $create = $this->operation($aggregateId, (string) Str::uuid(), 0, [
            'id' => $aggregateId,
            'name' => 'Temporary',
            'currency' => 'IRT',
            'currentBalanceMinor' => 0,
        ]);

        $this->actingAs($user)->postJson('/api/v1/sync/push', [
            'device_id' => $deviceId,
            'operations' => [$create],
        ])->assertOk()->assertJsonPath('data.results.0.status', 'accepted');

        $delete = $this->operation($aggregateId, (string) Str::uuid(), 1, [], 'delete');
        $this->actingAs($user)->postJson('/api/v1/sync/push', [
            'device_id' => $deviceId,
            'operations' => [$delete],
        ])->assertOk()->assertJsonPath('data.results.0.status', 'accepted')
            ->assertJsonPath('data.results.0.server_version', 2);

        $this->assertNotNull(SyncRecord::query()->where('aggregate_id', $aggregateId)->value('deleted_at'));

        $stale = $this->operation($aggregateId, (string) Str::uuid(), 1, [
            'id' => $aggregateId,
            'name' => 'Resurrected',
            'currency' => 'IRT',
        ]);

        $this->actingAs($user)->postJson('/api/v1/sync/push', [
            'device_id' => $deviceId,
            'operations' => [$stale],
        ])->assertOk()->assertJsonPath('data.results.0.status', 'conflict');

        $this->assertSame(2, SyncRecord::query()->where('aggregate_id', $aggregateId)->value('version'));
    }

    public function test_user_scope_and_device_revocation_are_enforced(): void
    {
        $owner = $this->makeUser('owner@example.com');
        $other = $this->makeUser('other@example.com');
        $deviceId = $this->makeDevice($owner);

        $this->actingAs($owner)->postJson('/api/v1/sync/push', [
            'device_id' => $deviceId,
            'operations' => [$this->operation('acc_private_01', (string) Str::uuid(), 0, [
                'id' => 'acc_private_01',
                'name' => 'Private',
                'currency' => 'IRT',
                'currentBalanceMinor' => 10,
            ])],
        ])->assertOk();

        $this->actingAs($other)->getJson('/api/v1/sync/pull')
            ->assertOk()
            ->assertJsonCount(0, 'data.changes');

        $this->actingAs($owner)->deleteJson("/api/v1/devices/{$deviceId}")->assertOk();

        $this->actingAs($owner)->postJson('/api/v1/devices/register', [
            'device_id' => $deviceId,
            'name' => 'Try to re-enable',
            'platform' => 'web',
        ])->assertForbidden();

        $this->actingAs($owner)->postJson('/api/v1/sync/push', [
            'device_id' => $deviceId,
            'operations' => [$this->operation('acc_private_02', (string) Str::uuid(), 0, [
                'id' => 'acc_private_02',
                'name' => 'Should be rejected',
                'currency' => 'IRT',
            ])],
        ])->assertForbidden()->assertJsonPath('error.code', 'FORBIDDEN');
    }


    public function test_device_registration_is_idempotent_and_lists_only_the_current_users_devices(): void
    {
        $user = $this->makeUser();
        $deviceId = (string) Str::uuid();

        $this->actingAs($user)->postJson('/api/v1/devices/register', [
            'device_id' => $deviceId,
            'name' => 'My browser',
            'platform' => 'web',
        ])->assertCreated()->assertJsonPath('data.device.id', $deviceId);

        $this->actingAs($user)->postJson('/api/v1/devices/register', [
            'device_id' => $deviceId,
            'name' => 'My browser renamed',
            'platform' => 'web',
        ])->assertCreated();

        $this->actingAs($user)->getJson('/api/v1/devices')
            ->assertOk()
            ->assertJsonCount(1, 'data.devices')
            ->assertJsonPath('data.devices.0.name', 'My browser renamed');

        $otherUser = $this->makeUser('devices-other@example.com');
        $this->actingAs($otherUser)->getJson('/api/v1/devices')
            ->assertOk()
            ->assertJsonCount(0, 'data.devices');
    }

    public function test_server_rejects_client_controlled_fields_and_non_integer_money(): void
    {
        $user = $this->makeUser();
        $deviceId = $this->makeDevice($user);

        $invalid = $this->operation('acc_invalid_01', (string) Str::uuid(), 0, [
            'id' => 'acc_invalid_01',
            'name' => 'Invalid',
            'currency' => 'IRT',
            'currentBalanceMinor' => '1250',
            'user_id' => $user->id,
        ]);

        $this->actingAs($user)->postJson('/api/v1/sync/push', [
            'device_id' => $deviceId,
            'operations' => [$invalid],
        ])->assertOk()
            ->assertJsonPath('data.results.0.status', 'rejected')
            ->assertJsonPath('data.results.0.error.code', 'VALIDATION_FAILED');

        $this->assertSame(0, SyncRecord::query()->count());
    }
}
