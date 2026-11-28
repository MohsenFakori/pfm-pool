<?php

namespace App\\Support;

use Illuminate\\Http\\JsonResponse;
use Illuminate\\Support\\Str;

final class ApiResponse
{
    public static function success(mixed $data, int $status = 200, array $meta = []): JsonResponse
    {
        return response()->json([
            'data' => $data,
            'meta' => (object) $meta,
        ], $status);
    }

    public static function error(
        string $code,
        string $message,
        int $status,
        ?array $details = null,
    ): JsonResponse {
        return response()->json([
            'error' => [
                'code' => $code,
                'message' => $message,
                'details' => $details,
                'request_id' => request()->attributes->get('request_id') ?? (string) Str::uuid(),
            ],
        ], $status);
    }
}
