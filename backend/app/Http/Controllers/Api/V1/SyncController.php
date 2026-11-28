<?php

namespace App\Http\Controllers\Api\V1;

use App\Services\SyncService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class SyncController
{
    public function __construct(private readonly SyncService $sync)
    {
    }

    public function push(Request $request): JsonResponse
    {
        $data = $request->validate([
            'device_id' => ['required', 'uuid'],
            'operations' => ['required', 'array', 'min:1', 'max:50'],
        ]);

        return ApiResponse::success(
            $this->sync->push($request->user(), $data['device_id'], $data['operations']),
        );
    }

    public function pull(Request $request): JsonResponse
    {
        $data = $request->validate([
            'cursor' => ['nullable', 'string', 'max:2048'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        return ApiResponse::success(
            $this->sync->pull($request->user(), $data['cursor'] ?? null, (int) ($data['limit'] ?? 100)),
        );
    }

    public function status(Request $request): JsonResponse
    {
        return ApiResponse::success($this->sync->status($request->user()));
    }

    public function resolveConflict(Request $request, string $conflictId): JsonResponse
    {
        $data = $request->validate([
            'resolution' => ['required', 'in:server,client'],
            'new_operation_id' => ['required_if:resolution,client', 'uuid'],
        ]);

        return ApiResponse::success(
            $this->sync->resolveConflict($request->user(), $conflictId, $data),
        );
    }
}
