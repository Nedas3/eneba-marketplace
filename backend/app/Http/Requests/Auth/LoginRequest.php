<?php

namespace App\Http\Requests\Auth;

use App\Models\User;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class LoginRequest extends FormRequest
{
    /** Failed attempts allowed per email + visitor IP per minute. */
    public const MAX_ATTEMPTS = 5;

    /**
     * Checked against when the email doesn't exist, so an unknown email takes as
     * long to answer as a wrong password (no way to probe which emails exist).
     */
    private const DUMMY_HASH = '$2y$12$XQ5h4YJhImyXA8j/9l21NuaQhqHez/kM/xzB.z.EK5vB6FbOWL5Q.';

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge(['email' => mb_strtolower(trim((string) $this->input('email')))]);
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'email' => ['required', 'string', 'email', 'max:255'],
            'password' => ['required', 'string'],
        ];
    }

    /**
     * The user these credentials belong to. Unknown email and wrong password get
     * the same answer; too many failures in a minute get 429 with Retry-After.
     */
    public function authenticate(): User
    {
        $key = $this->throttleKey();

        if (RateLimiter::tooManyAttempts($key, self::MAX_ATTEMPTS)) {
            $seconds = RateLimiter::availableIn($key);
            throw new ThrottleRequestsException(
                "Too many login attempts. Please try again in {$seconds} seconds.",
                headers: ['Retry-After' => $seconds],
            );
        }

        $user = User::query()->where('email', $this->validated('email'))->first();

        if (! Hash::check($this->validated('password'), $user->password ?? self::DUMMY_HASH) || $user === null) {
            RateLimiter::hit($key, 60);
            throw ValidationException::withMessages([
                'email' => 'These credentials do not match our records.',
            ]);
        }

        RateLimiter::clear($key);

        return $user;
    }

    private function throttleKey(): string
    {
        return 'login:'.Str::transliterate($this->validated('email').'|'.$this->ip());
    }
}
