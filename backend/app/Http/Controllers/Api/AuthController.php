<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * Token auth (Sanctum): the frontend and API are on different domains, so the
 * SPA sends "Authorization: Bearer <token>" instead of using cookies. Each
 * login gets its own token; tokens are stored hashed and expire after 7 days.
 */
class AuthController extends Controller
{
    public function register(RegisterRequest $request): JsonResponse
    {
        $user = User::create($request->validated());

        return $this->withToken($user, status: 201);
    }

    public function login(LoginRequest $request): JsonResponse
    {
        return $this->withToken($request->authenticate());
    }

    /** Revokes only the token used for this request (other devices stay logged in). */
    public function logout(Request $request): Response
    {
        $request->user()->currentAccessToken()->delete();

        return response()->noContent();
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json(['user' => new UserResource($request->user())]);
    }

    private function withToken(User $user, int $status = 200): JsonResponse
    {
        return response()->json([
            'user' => new UserResource($user),
            'token' => $user->createToken('spa')->plainTextToken,
        ], $status);
    }
}
