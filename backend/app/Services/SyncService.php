<?php

namespace App\Services;

use App\Models\SyncChange;
use App\Models\SyncConflict;
use App\Models\SyncDevice;
use App\Models\SyncOperation;
use App\Models\SyncRecord;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

final class SyncService
{
    private const AGGREGATE_TYPES = [
        'account',
        'account_effect',
        'exchange_rate',
        'category',
        'transaction',
        'asset',
        'liability',
        'goal',
        'goal_allocation',
        'budget',
    ];

    private const PROTECTED_FIELDS = [
        'user_id',
        'userId',
        'owner_id',
        'ownerId',
        'version',
        'server_version',
        'serverVersion',
        'server_sequence',
        'serverSequence',
        'deleted_at',
        'sync_status',
        'sync_version',
    ];

    private const MONEY_FIELDS = [
        'amountMinor',
        'baseAmountMinor',
        'openingBalanceMinor',
        'currentBalanceMinor',
        'currentValueMinor',
        'principalMinor',
        'paidAmountMinor',
        'outstandingAmountMinor',
        'remainingMinor',
        'purchasePriceMinor',
        'unitPriceMinor',
        'fundedAmountMinor',
        'carryForwardAmountMinor',
        'targetAmountMinor',
        'monthlyAmountMinor',
        'allocatedAmountMinor',
        'plannedAmountMinor',
        'limitMinor',
        'deltaMinor',
    ];

    public function registerDevice(User $user, array $data): SyncDevice
    {
        $existing = SyncDevice::query()->find($data['device_id']);

        if ($existing && (int) $existing->user_id !== (int) $user->id) {
            throw new AuthorizationException('این شناسه دستگاه قبلاً به حساب دیگری متصل شده است.');
        }

        if ($existing && $existing->revoked_at) {
            throw new AuthorizationException('دسترسی این دستگاه لغو شده است؛ برای ثبت دوباره شناسه دستگاه جدید بسازید.');
        }

        if ($existing) {
            $existing->forceFill([
                'name' => trim($data['name']),
                'platform' => $data['platform'] ?? null,
                'last_seen_at' => now(),
            ])->save();

            return $existing->refresh();
        }

        return SyncDevice::query()->create([
            'id' => $data['device_id'],
            'user_id' => $user->id,
            'name' => trim($data['name']),
            'platform' => $data['platform'] ?? null,
            'last_seen_at' => now(),
        ]);
    }

    public function devices(User $user)
    {
        return SyncDevice::query()
            ->where('user_id', $user->id)
            ->orderByDesc('last_seen_at')
            ->get();
    }

    public function revokeDevice(User $user, string $deviceId): SyncDevice
    {
        $device = SyncDevice::query()
            ->where('user_id', $user->id)
            ->whereKey($deviceId)
            ->firstOrFail();

        $device->forceFill(['revoked_at' => now()])->save();

        return $device->refresh();
    }

    public function push(User $user, string $deviceId, array $operations): array
    {
        $device = $this->activeDevice($user, $deviceId);
        $device->forceFill(['last_seen_at' => now()])->save();

        $results = [];
        foreach ($operations as $operation) {
            try {
                $results[] = $this->applyOperation($user, $device, $operation);
            } catch (ValidationException $exception) {
                $results[] = [
                    'operation_id' => $operation['operation_id'] ?? null,
                    'status' => 'rejected',
                    'error' => [
                        'code' => 'VALIDATION_FAILED',
                        'details' => $exception->errors(),
                    ],
                ];
            }
        }

        $sequence = (int) (SyncChange::query()->where('user_id', $user->id)->max('id') ?? 0);

        return [
            'results' => $results,
            'next_cursor' => $this->encodeCursor($user, $sequence),
        ];
    }

    public function pull(User $user, ?string $cursor, int $limit = 100): array
    {
        $after = $this->decodeCursor($user, $cursor);

        $rows = SyncChange::query()
            ->where('user_id', $user->id)
            ->where('id', '>', $after)
            ->orderBy('id')
            ->limit($limit + 1)
            ->get();

        $hasMore = $rows->count() > $limit;
        $changes = $rows->take($limit)->values();
        $nextSequence = $changes->isNotEmpty()
            ? (int) $changes->last()->id
            : $after;

        return [
            'changes' => $changes->map(fn (SyncChange $change) => [
                'sequence' => (int) $change->id,
                'aggregate_type' => $change->aggregate_type,
                'aggregate_id' => $change->aggregate_id,
                'aggregate_version' => (int) $change->aggregate_version,
                'change_type' => $change->change_type,
                'record' => $change->record,
            ])->all(),
            'next_cursor' => $this->encodeCursor($user, $nextSequence),
            'has_more' => $hasMore,
        ];
    }

    public function status(User $user): array
    {
        $sequence = (int) (SyncChange::query()->where('user_id', $user->id)->max('id') ?? 0);

        return [
            'cursor' => $this->encodeCursor($user, $sequence),
            'last_sequence' => $sequence,
            'open_conflicts' => SyncConflict::query()
                ->where('user_id', $user->id)
                ->where('status', 'open')
                ->count(),
            'active_devices' => SyncDevice::query()
                ->where('user_id', $user->id)
                ->whereNull('revoked_at')
                ->count(),
        ];
    }

    public function resolveConflict(User $user, string $conflictId, array $data): array
    {
        $conflict = SyncConflict::query()
            ->where('user_id', $user->id)
            ->whereKey($conflictId)
            ->firstOrFail();

        if ($conflict->status !== 'open') {
            throw ValidationException::withMessages(['conflict' => 'این تعارض قبلاً تعیین تکلیف شده است.']);
        }

        if ($data['resolution'] === 'server') {
            $conflict->forceFill([
                'status' => 'resolved',
                'resolution' => 'server',
                'resolved_at' => now(),
            ])->save();

            return [
                'resolution' => 'server',
                'server_record' => $conflict->server_snapshot,
            ];
        }

        $device = $this->activeDevice($user, $conflict->device_id);
        $result = $this->applyOperation($user, $device, [
            'operation_id' => $data['new_operation_id'],
            'aggregate_type' => $conflict->aggregate_type,
            'aggregate_id' => $conflict->aggregate_id,
            'operation_type' => $conflict->operation_type,
            'base_version' => $conflict->server_version,
            'schema_version' => 1,
            'client_created_at' => now()->toISOString(),
            'payload' => $conflict->local_payload,
        ]);

        if (($result['status'] ?? null) === 'accepted') {
            $conflict->forceFill([
                'status' => 'resolved',
                'resolution' => 'client',
                'resolved_at' => now(),
            ])->save();
        }

        return $result;
    }

    private function applyOperation(User $user, SyncDevice $device, array $input): array
    {
        $data = Validator::make($input, [
            'operation_id' => ['required', 'uuid'],
            'aggregate_type' => ['required', 'string', 'in:'.implode(',', self::AGGREGATE_TYPES)],
            'aggregate_id' => ['required', 'string', 'max:64'],
            'operation_type' => ['required', 'in:upsert,delete'],
            'base_version' => ['required', 'integer', 'min:0'],
            'schema_version' => ['required', 'integer', 'in:1'],
            'client_created_at' => ['nullable', 'date'],
            'payload' => ['nullable', 'array'],
        ])->validate();

        if ($data['operation_type'] === 'upsert') {
            $this->validatePayload($data['payload'] ?? null, $data['aggregate_id']);
        }

        try {
            return DB::transaction(function () use ($user, $device, $data): array {
                $prior = SyncOperation::query()
                    ->where('user_id', $user->id)
                    ->where('operation_id', $data['operation_id'])
                    ->lockForUpdate()
                    ->first();

                if ($prior) {
                    $result = $prior->result ?? [];
                    if ($prior->status === 'accepted') {
                        $result['status'] = 'duplicate';
                    }
                    return $result;
                }

                $record = SyncRecord::query()
                    ->where('user_id', $user->id)
                    ->where('aggregate_type', $data['aggregate_type'])
                    ->where('aggregate_id', $data['aggregate_id'])
                    ->lockForUpdate()
                    ->first();

                $currentVersion = (int) ($record?->version ?? 0);
                $tombstoneConflict = $record && $record->deleted_at && $data['operation_type'] === 'upsert';

                if ($data['base_version'] !== $currentVersion || $tombstoneConflict) {
                    return $this->storeConflict($user, $device, $data, $record, $currentVersion);
                }

                $now = now();
                if (! $record) {
                    $record = new SyncRecord([
                        'user_id' => $user->id,
                        'aggregate_type' => $data['aggregate_type'],
                        'aggregate_id' => $data['aggregate_id'],
                    ]);
                }

                $record->version = $currentVersion + 1;
                $record->schema_version = $data['schema_version'];
                if ($data['operation_type'] === 'delete') {
                    if (! $record->exists) {
                        $record->payload = [];
                    }
                    $record->deleted_at = $now;
                    $changeType = 'delete';
                } else {
                    $record->payload = $data['payload'];
                    $record->deleted_at = null;
                    $changeType = 'upsert';
                }
                $record->save();

                $envelope = $this->recordEnvelope($record);
                $change = SyncChange::query()->create([
                    'user_id' => $user->id,
                    'aggregate_type' => $record->aggregate_type,
                    'aggregate_id' => $record->aggregate_id,
                    'aggregate_version' => $record->version,
                    'change_type' => $changeType,
                    'record' => $changeType === 'delete' ? null : $envelope,
                    'operation_id' => $data['operation_id'],
                    'created_at' => $now,
                ]);

                $record->forceFill(['last_sequence' => $change->id])->save();

                $result = [
                    'operation_id' => $data['operation_id'],
                    'status' => 'accepted',
                    'aggregate_id' => $record->aggregate_id,
                    'server_version' => (int) $record->version,
                    'server_sequence' => (int) $change->id,
                    'server_record' => $this->recordEnvelope($record),
                ];

                SyncOperation::query()->create([
                    'user_id' => $user->id,
                    'operation_id' => $data['operation_id'],
                    'device_id' => $device->id,
                    'aggregate_type' => $data['aggregate_type'],
                    'aggregate_id' => $data['aggregate_id'],
                    'operation_type' => $data['operation_type'],
                    'base_version' => $data['base_version'],
                    'status' => 'accepted',
                    'result' => $result,
                ]);

                return $result;
            }, 3);
        } catch (Throwable $exception) {
            // A concurrent retry may win the unique idempotency key.
            $prior = SyncOperation::query()
                ->where('user_id', $user->id)
                ->where('operation_id', $data['operation_id'])
                ->first();

            if ($prior) {
                $result = $prior->result ?? [];
                if ($prior->status === 'accepted') {
                    $result['status'] = 'duplicate';
                }
                return $result;
            }

            throw $exception;
        }
    }

    private function storeConflict(User $user, SyncDevice $device, array $data, ?SyncRecord $record, int $currentVersion): array
    {
        $serverSnapshot = $record ? $this->recordEnvelope($record) : null;
        $conflict = SyncConflict::query()->create([
            'id' => (string) Str::uuid(),
            'user_id' => $user->id,
            'operation_id' => $data['operation_id'],
            'device_id' => $device->id,
            'aggregate_type' => $data['aggregate_type'],
            'aggregate_id' => $data['aggregate_id'],
            'operation_type' => $data['operation_type'],
            'base_version' => $data['base_version'],
            'server_version' => $currentVersion,
            'server_snapshot' => $serverSnapshot,
            'local_payload' => $data['payload'] ?? null,
            'status' => 'open',
        ]);

        $result = [
            'operation_id' => $data['operation_id'],
            'status' => 'conflict',
            'conflict_id' => $conflict->id,
            'aggregate_id' => $data['aggregate_id'],
            'server_version' => $currentVersion,
            'server_record' => $serverSnapshot,
        ];

        SyncOperation::query()->create([
            'user_id' => $user->id,
            'operation_id' => $data['operation_id'],
            'device_id' => $device->id,
            'aggregate_type' => $data['aggregate_type'],
            'aggregate_id' => $data['aggregate_id'],
            'operation_type' => $data['operation_type'],
            'base_version' => $data['base_version'],
            'status' => 'conflict',
            'result' => $result,
        ]);

        return $result;
    }

    private function validatePayload(?array $payload, string $aggregateId): void
    {
        if (! is_array($payload)) {
            throw ValidationException::withMessages(['payload' => 'داده رکورد باید یک شیء معتبر باشد.']);
        }

        if (isset($payload['id']) && (string) $payload['id'] !== $aggregateId) {
            throw ValidationException::withMessages(['payload.id' => 'شناسه payload با شناسه aggregate یکسان نیست.']);
        }

        $walk = function (array $value, string $path = 'payload') use (&$walk): void {
            foreach ($value as $key => $item) {
                if (in_array((string) $key, self::PROTECTED_FIELDS, true)) {
                    throw ValidationException::withMessages(["{$path}.{$key}" => 'این فیلد فقط توسط سرور تعیین می‌شود.']);
                }

                if (in_array((string) $key, self::MONEY_FIELDS, true) && $item !== null && ! is_int($item)) {
                    throw ValidationException::withMessages(["{$path}.{$key}" => 'مقدار پولی باید عدد صحیح باشد.']);
                }

                if (in_array((string) $key, ['currency', 'baseCurrency', 'quoteCurrency'], true)
                    && $item !== null && ! in_array($item, ['IRT', 'USD'], true)) {
                    throw ValidationException::withMessages(["{$path}.{$key}" => 'کد ارز پشتیبانی نمی‌شود.']);
                }

                if (is_array($item)) {
                    $walk($item, "{$path}.{$key}");
                }
            }
        };

        $walk($payload);
    }

    private function activeDevice(User $user, string $deviceId): SyncDevice
    {
        $device = SyncDevice::query()
            ->where('user_id', $user->id)
            ->whereKey($deviceId)
            ->whereNull('revoked_at')
            ->first();

        if (! $device) {
            throw new AuthorizationException('این دستگاه ثبت نشده یا دسترسی آن لغو شده است.');
        }

        return $device;
    }

    private function recordEnvelope(SyncRecord $record): array
    {
        return [
            'id' => $record->aggregate_id,
            'version' => (int) $record->version,
            'schema_version' => (int) $record->schema_version,
            'deleted_at' => $record->deleted_at?->toISOString(),
            'data' => $record->payload,
        ];
    }

    private function encodeCursor(User $user, int $sequence): string
    {
        $json = json_encode(['user_id' => (string) $user->id, 'sequence' => $sequence], JSON_THROW_ON_ERROR);
        $encrypted = Crypt::encryptString($json);

        return rtrim(strtr(base64_encode($encrypted), '+/', '-_'), '=');
    }

    private function decodeCursor(User $user, ?string $cursor): int
    {
        if ($cursor === null || $cursor === '') {
            return 0;
        }

        try {
            $base64 = strtr($cursor, '-_', '+/');
            $base64 .= str_repeat('=', (4 - strlen($base64) % 4) % 4);
            $encrypted = base64_decode($base64, true);
            if ($encrypted === false) {
                throw new \RuntimeException('Invalid cursor encoding');
            }

            $data = json_decode(Crypt::decryptString($encrypted), true, 512, JSON_THROW_ON_ERROR);
            if ((string) ($data['user_id'] ?? '') !== (string) $user->id) {
                throw new \RuntimeException('Cursor owner mismatch');
            }

            return max(0, (int) ($data['sequence'] ?? 0));
        } catch (Throwable) {
            throw ValidationException::withMessages(['cursor' => 'نشانگر Sync معتبر نیست یا به حساب دیگری تعلق دارد.']);
        }
    }
}
