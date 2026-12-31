<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class AuthenticatedSessionController extends Controller
{
    public function create()
    {
        return view('auth.login');
    }

    public function store(Request $request)
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required'],
        ]);

        $deactivated = false;
        $activeOnly = function (User $user) use (&$deactivated): bool {
            $deactivated = ! $user->is_active; // reached only with the right password

            return ! $deactivated;
        };

        if (Auth::attemptWhen($credentials, $activeOnly, $request->boolean('remember'))) {
            $request->session()->regenerate();

            // Redirect to last visited page or dashboard
            $lastPage = session('last_page_url', '/dashboard');
            return redirect()->to($lastPage);
        }

        return back()->withErrors([
            'email' => $deactivated ? User::DEACTIVATED_MESSAGE : 'بيانات الدخول غير صحيحة',
        ])->onlyInput('email');
    }

    public function destroy(Request $request)
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();
        return redirect('/');
    }
}
