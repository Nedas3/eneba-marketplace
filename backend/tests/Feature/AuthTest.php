<?php

namespace Tests\Feature;

use App\Http\Requests\Auth\LoginRequest;
use App\Models\User;
use Database\Seeders\DemoUserSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD = 'correct-horse';

    public function test_register_creates_an_account_with_a_working_token(): void
    {
        $response = $this->postJson('/api/auth/register', [
            'name' => 'Ada',
            'email' => '  Ada@Example.com ',
            'password' => self::PASSWORD,
            'password_confirmation' => self::PASSWORD,
        ]);

        $response->assertCreated()
            ->assertJsonPath('user.name', 'Ada')
            ->assertJsonPath('user.email', 'ada@example.com')
            ->assertJsonMissingPath('user.password');

        $this->withToken($response->json('token'))->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('user.email', 'ada@example.com');
    }

    public function test_register_rejects_taken_emails_and_weak_passwords(): void
    {
        User::factory()->create(['email' => 'ada@example.com']);

        $this->postJson('/api/auth/register', $this->registration(['email' => 'ADA@example.com']))
            ->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->postJson('/api/auth/register', $this->registration(['password' => 'short', 'password_confirmation' => 'short']))
            ->assertUnprocessable()->assertJsonValidationErrors('password');
        $this->postJson('/api/auth/register', $this->registration(['password_confirmation' => 'something-else']))
            ->assertUnprocessable()->assertJsonValidationErrors('password');
        $this->postJson('/api/auth/register', $this->registration(['name' => '']))
            ->assertUnprocessable()->assertJsonValidationErrors('name');
    }

    public function test_login_returns_a_token(): void
    {
        User::factory()->create(['email' => 'ada@example.com', 'password' => self::PASSWORD]);

        $token = $this->postJson('/api/auth/login', ['email' => 'Ada@Example.com', 'password' => self::PASSWORD])
            ->assertOk()
            ->assertJsonPath('user.email', 'ada@example.com')
            ->json('token');

        $this->withToken($token)->getJson('/api/auth/me')->assertOk();
    }

    public function test_the_demo_account_can_log_in(): void
    {
        $this->seed(DemoUserSeeder::class);

        $this->postJson('/api/auth/login', ['email' => DemoUserSeeder::EMAIL, 'password' => DemoUserSeeder::PASSWORD])
            ->assertOk();
    }

    public function test_wrong_password_and_unknown_email_get_the_same_answer(): void
    {
        User::factory()->create(['email' => 'ada@example.com', 'password' => self::PASSWORD]);

        $wrongPassword = $this->postJson('/api/auth/login', ['email' => 'ada@example.com', 'password' => 'nope-nope']);
        $unknownEmail = $this->postJson('/api/auth/login', ['email' => 'nobody@example.com', 'password' => 'nope-nope']);

        $wrongPassword->assertUnprocessable();
        $unknownEmail->assertUnprocessable();
        $this->assertSame($wrongPassword->json(), $unknownEmail->json());
        $this->assertSame('These credentials do not match our records.', $wrongPassword->json('errors.email.0'));
    }

    public function test_too_many_failed_logins_are_blocked_for_a_minute(): void
    {
        User::factory()->create(['email' => 'ada@example.com', 'password' => self::PASSWORD]);

        foreach (range(1, LoginRequest::MAX_ATTEMPTS) as $attempt) {
            $this->postJson('/api/auth/login', ['email' => 'ada@example.com', 'password' => 'guess-'.$attempt])->assertUnprocessable();
        }

        // Even the right password is refused while blocked.
        $this->postJson('/api/auth/login', ['email' => 'ada@example.com', 'password' => self::PASSWORD])
            ->assertTooManyRequests()
            ->assertHeader('Retry-After');

        $this->travel(61)->seconds();
        $this->postJson('/api/auth/login', ['email' => 'ada@example.com', 'password' => self::PASSWORD])->assertOk();
    }

    public function test_logout_revokes_only_the_token_used(): void
    {
        $user = User::factory()->create();
        $laptop = $user->createToken('spa')->plainTextToken;
        $phone = $user->createToken('spa')->plainTextToken;

        $this->withToken($laptop)->postJson('/api/auth/logout')->assertNoContent();
        $this->app['auth']->forgetGuards();    // don't reuse the user resolved for the previous request

        $this->withToken($laptop)->getJson('/api/auth/me')->assertUnauthorized();
        $this->app['auth']->forgetGuards();
        $this->withToken($phone)->getJson('/api/auth/me')->assertOk();
    }

    public function test_tokens_expire_after_seven_days(): void
    {
        $token = User::factory()->create()->createToken('spa')->plainTextToken;

        $this->travel(7)->days();
        $this->travel(1)->minutes();

        $this->withToken($token)->getJson('/api/auth/me')->assertUnauthorized();
    }

    public function test_me_requires_a_token(): void
    {
        $this->getJson('/api/auth/me')->assertUnauthorized()->assertJsonPath('message', 'Unauthenticated.');
        $this->withToken('not-a-real-token')->getJson('/api/auth/me')->assertUnauthorized();
    }

    /**
     * @param  array<string, string>  $overrides
     * @return array<string, string>
     */
    private function registration(array $overrides = []): array
    {
        return [
            'name' => 'Ada',
            'email' => 'new@example.com',
            'password' => self::PASSWORD,
            'password_confirmation' => self::PASSWORD,
            ...$overrides,
        ];
    }
}
