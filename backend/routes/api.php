<?php

use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\DeviceController;
use App\Http\Controllers\Api\V1\SyncController;
use App\Http\Controllers\Api\V1\HealthController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function (): void {
    Route::get('/health', HealthController::class)->name('api.v1.health');

    Route::middleware('throttle:10,1')->group(function (): void {
        Route::post('/auth/register', [AuthController::class, 'register'])->name('api.v1.auth.register');
        Route::post('/auth/login', [AuthController::class, 'login'])->name('api.v1.auth.login');
    });

    Route::middleware('auth:sanctum')->group(function (): void {
        Route::get('/auth/me', [AuthController::class, 'me'])->name('api.v1.auth.me');
        Route::post('/auth/logout', [AuthController::class, 'logout'])->name('api.v1.auth.logout');
        Route::post('/auth/email/verification-notification', [AuthController::class, 'sendVerification'])->middleware('throttle:6,1')->name('api.v1.auth.verification.send');

        Route::get('/devices', [DeviceController::class, 'index'])->name('api.v1.devices.index');
        Route::post('/devices/register', [DeviceController::class, 'register'])->middleware('throttle:20,1')->name('api.v1.devices.register');
        Route::delete('/devices/{deviceId}', [DeviceController::class, 'destroy'])->name('api.v1.devices.destroy');

        Route::prefix('sync')->middleware('throttle:60,1')->group(function (): void {
            Route::post('/push', [SyncController::class, 'push'])->name('api.v1.sync.push');
            Route::get('/pull', [SyncController::class, 'pull'])->name('api.v1.sync.pull');
            Route::get('/status', [SyncController::class, 'status'])->name('api.v1.sync.status');
            Route::post('/conflicts/{conflictId}/resolve', [SyncController::class, 'resolveConflict'])->name('api.v1.sync.conflicts.resolve');
        });
    });
});
