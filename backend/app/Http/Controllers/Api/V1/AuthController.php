<?php

namespace App\Http\Controllers\Api\V1;

use App\Models\User;
use App\Support\ApiResponse;
use Illuminate\Auth\Events\Registered;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class AuthController
{
    public function register(Request $request): JsonResponse
    {
        $request->merge([
            'email' => Str::lower(trim((string) $request->input('email'))),
        ]);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'email' => ['required', 'string', 'email', 'max:254', 'unique:users,email'],
            'password' => ['required', 'string', 'min:12', 'confirmed'],
        ]);

        $user = DB::transaction(function () use ($data): User {
            $user = User::query()->create([
                'name' => trim($data['name']),
                'email' => $data['email'],
                'password' => $data['password'],
            ]);

            $user->profile()->create([
                'display_name' => trim($data['name']),
                'timezone' => 'Asia/Tehran',
                'locale' => 'fa',
                'calendar_type' => 'jalali',
                'digit_style' => 'fa',
            ]);

            return $user;
        });

        event(new Registered($user));
        Auth::guard('web')->login($user);
        $request->session()->regenerate();

        return ApiResponse::success(['user' => $this->userData($user)], 201);
    }

    public function login(Request $request): JsonResponse
    {
        $request->merge([
            'email' => Str::lower(trim((string) $request->input('email'))),
        ]);

        $credentials = $request->validate([
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string'],
        ]);

        if (! Auth::guard('web')->attempt($credentials, $request->boolean('remember'))) {
            return ApiResponse::error('INVALID_CREDENTIALS', 'ایمیل یا گذرواژه صحیح نیست.', 401);
        }

        $request->session()->regenerate();

        return ApiResponse::success(['user' => $this->userData($request->user('web'))]);
    }

    public function me(Request $request): JsonResponse
    {
        return ApiResponse::success(['user' => $this->userData($request->user())]);
    }

    public function logout(Request $request): JsonResponse
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return ApiResponse::success(['logged_out' => true]);
    }

    public function sendVerification(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if ($user->hasVerifiedEmail()) {
            return ApiResponse::success(['sent' => false, 'already_verified' => true]);
        }

        $user->sendEmailVerificationNotification();

        return ApiResponse::success(['sent' => true]);
    }

    private function userData(User $user): array
    {
        return [
            'id' => (string) $user->getKey(),
            'name' => $user->name,
            'email' => $user->email,
            'email_verified' => $user->hasVerifiedEmail(),
            'email_verified_at' => $user->email_verified_at?->toISOString(),
            'profile' => $user->profile?->only(['display_name', 'timezone', 'locale', 'calendar_type', 'digit_style']),
        ];
    }
}
