<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class ApiAuthTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'sanctum.stateful' => ['localhost', 'localhost:5173', '127.0.0.1', '127.0.0.1:5173'],
        ]);
    }

    public function test_health_endpoint_returns_standard_envelope(): void
    {
        $this->getJson('/api/v1/health')
            ->assertOk()
            ->assertJsonPath('data.status', 'ok')
            ->assertJsonPath('data.service', 'hamrah-mali-api');
    }

    public function test_registration_creates_unverified_user_and_starts_session(): void
    {
        Notification::fake();

        $response = $this->withHeader('Origin', 'http://127.0.0.1:5173')
            ->postJson('/api/v1/auth/register', [
                'name' => 'Test User',
                'email' => 'Test.User@example.com',
                'password' => 'very-secure-password',
                'password_confirmation' => 'very-secure-password',
            ]);

        $response->assertCreated()
            ->assertJsonPath('data.user.email', 'test.user@example.com')
            ->assertJsonPath('data.user.email_verified', false)
            ->assertJsonPath('data.user.profile.timezone', 'Asia/Tehran')
            ->assertJsonPath('data.user.profile.calendar_type', 'jalali');

        $user = User::query()->where('email', 'test.user@example.com')->firstOrFail();

        $this->assertAuthenticatedAs($user, 'web');
        $this->assertDatabaseHas('profiles', [
            'user_id' => $user->id,
            'display_name' => 'Test User',
            'timezone' => 'Asia/Tehran',
        ]);
        Notification::assertSentTo($user, VerifyEmail::class);
    }

    public function test_login_and_current_user_endpoint_work_with_session_authentication(): void
    {
        $user = User::query()->create([
            'name' => 'Test User',
            'email' => 'test@example.com',
            'password' => Hash::make('very-secure-password'),
        ]);

        $this->withHeader('Origin', 'http://127.0.0.1:5173')
            ->postJson('/api/v1/auth/login', [
                'email' => 'TEST@example.com',
                'password' => 'very-secure-password',
            ])
            ->assertOk()
            ->assertJsonPath('data.user.id', (string) $user->id);

        $this->assertAuthenticatedAs($user, 'web');

        $this->actingAs($user, 'web')
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.user.email', 'test@example.com');
    }

    public function test_invalid_credentials_return_stable_error_envelope(): void
    {
        $this->withHeader('Origin', 'http://127.0.0.1:5173')
            ->postJson('/api/v1/auth/login', [
                'email' => 'missing@example.com',
                'password' => 'not-the-password',
            ])
            ->assertUnauthorized()
            ->assertJsonPath('error.code', 'INVALID_CREDENTIALS')
            ->assertJsonStructure(['error' => ['code', 'message', 'details', 'request_id']]);
    }

    public function test_validation_errors_use_the_api_error_envelope(): void
    {
        $this->withHeader('Origin', 'http://127.0.0.1:5173')
            ->postJson('/api/v1/auth/register', [])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'VALIDATION_FAILED')
            ->assertJsonStructure(['error' => ['code', 'message', 'details', 'request_id']]);
    }
}
