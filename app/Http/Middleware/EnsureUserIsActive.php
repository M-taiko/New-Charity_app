<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * A deactivated user is out at once: sessions and "remember me" live for months,
 * so refusing the next login alone would leave the open ones working.
 */
class EnsureUserIsActive
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user instanceof User || $user->is_active !== false) {
            return $next($request);
        }

        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        // someone else may be signing in on the same browser
        if ($request->is('login', 'api/v1/auth/login')) {
            return $next($request);
        }

        if ($request->is('api/v1/*') || $request->expectsJson()) {
            return response()->json(['message' => User::DEACTIVATED_MESSAGE], 401);
        }

        return redirect()->route('login')->withErrors(['email' => User::DEACTIVATED_MESSAGE]);
    }
}
