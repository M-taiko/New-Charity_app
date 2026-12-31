<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** A deactivated user cannot sign in, and a session already open ends. */
final class DeactivatedUserTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleAndPermissionSeeder::class);
        $this->user = User::factory()->create(['password' => bcrypt('test-pass-1')])->fresh();
        $this->user->assignRole('مدير');
    }

    /** @return array<string, string> */
    private function credentials(string $password = 'test-pass-1'): array
    {
        return ['email' => $this->user->email, 'password' => $password];
    }

    public function test_an_active_user_signs_in_as_before(): void
    {
        $this->postJson('/api/v1/auth/login', $this->credentials())->assertOk();
        $this->assertAuthenticatedAs($this->user);
        $this->getJson('/api/v1/me')->assertOk();
    }

    public function test_a_deactivated_user_cannot_sign_in_on_either_form(): void
    {
        $this->user->update(['is_active' => false]);

        $this->postJson('/api/v1/auth/login', $this->credentials())
            ->assertStatus(422)->assertJsonPath('errors.email.0', User::DEACTIVATED_MESSAGE);
        $this->assertGuest();

        $this->post('/login', $this->credentials())->assertSessionHasErrors(['email' => User::DEACTIVATED_MESSAGE]);
        $this->assertGuest();
    }

    public function test_a_wrong_password_does_not_tell_that_the_account_is_deactivated(): void
    {
        $this->user->update(['is_active' => false]);

        $this->postJson('/api/v1/auth/login', $this->credentials('wrong'))
            ->assertStatus(422)->assertJsonPath('message', 'بيانات الدخول غير صحيحة');
    }

    public function test_an_open_session_ends_when_the_user_is_deactivated(): void
    {
        $this->postJson('/api/v1/auth/login', $this->credentials())->assertOk();
        User::whereKey($this->user->id)->update(['is_active' => false]);
        $this->app['auth']->forgetGuards();

        $this->getJson('/api/v1/me')->assertUnauthorized()->assertJsonPath('message', User::DEACTIVATED_MESSAGE);
        $this->assertGuest();
    }

    public function test_an_open_page_of_a_deactivated_user_goes_to_the_login_form(): void
    {
        $this->user->update(['is_active' => false]);

        $this->actingAs($this->user)->get('/dashboard')->assertRedirect('/login');
        $this->assertGuest();
    }

    public function test_nobody_deactivates_their_own_account(): void
    {
        $this->be($this->user);
        $body = ['name' => 'المدير', 'email' => $this->user->email];

        $this->postJson("/api/v1/users/{$this->user->id}/update", $body + ['is_active' => false])
            ->assertStatus(422)->assertJsonValidationErrors('is_active');
        $this->postJson("/api/v1/users/{$this->user->id}/update", $body + ['is_active' => true])->assertOk();
        $this->assertTrue($this->user->fresh()->is_active);
    }
}
