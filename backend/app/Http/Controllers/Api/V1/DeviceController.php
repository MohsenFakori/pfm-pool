<?php

namespace App\Http\Controllers\Api\V1;

use App\Services\SyncService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class DeviceController
{
    public function __construct(private readonly SyncService $sync)
    {
    }

    public function index(Request $request): JsonResponse
    {
        return ApiResponse::success([
            'devices' => $this->sync->devices($request->user()),
        ]);
    }

    public function register(Request $request): JsonResponse
    {
        $data = $request->validate([
            'device_id' => ['required', 'uuid'],
            'name' => ['required', 'string', 'max:100'],
            'platform' => ['nullable', 'string', 'max:32'],
        ]);

        $device = $this->sync->registerDevice($request->user(), $data);

        return ApiResponse::success(['device' => $device], 201);
    }

    public function destroy(Request $request, string $deviceId): JsonResponse
    {
        $device = $this->sync->revokeDevice($request->user(), $deviceId);

        return ApiResponse::success([
            'device_id' => $device->id,
            'revoked_at' => $device->revoked_at?->toISOString(),
        ]);
    }
}
