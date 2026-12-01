<?php

use Illuminate\Database\Migrations\Migration;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * OWNER-2 (round 6): the five areas that had no ability keys at all — hr,
 * procurement, tasks, chat polls and broadcasts. Additive and idempotent: the
 * same five permissions the RoleAndPermissionSeeder creates for fresh installs,
 * delivered as a migration so production (which forbids db:seed) receives them
 * through `php artisan migrate --force`.
 *
 * Grants: مدير — all five; محاسب — manage_hr + manage_procurement;
 * مشرف — manage_tasks. givePermissionTo only ADDS — nothing is ever revoked.
 */
return new class extends Migration
{
    public function up(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $permissions = [
            'manage_hr',           // مدير+محاسب: employees, attendance, KPI, salaries
            'manage_procurement',  // مدير+محاسب: purchase/maintenance requests, suppliers
            'approve_procurement', // مدير: approving purchase spending
            'manage_tasks',        // مدير+مشرف: create/delegate/delete tasks
            'broadcast',           // مدير: org-wide broadcasts and chat polls
        ];

        foreach ($permissions as $name) {
            Permission::firstOrCreate(['name' => $name, 'guard_name' => 'web']);
        }

        Role::where('name', 'مدير')->first()?->givePermissionTo($permissions);
        Role::where('name', 'محاسب')->first()?->givePermissionTo(['manage_hr', 'manage_procurement']);
        Role::where('name', 'مشرف')->first()?->givePermissionTo(['manage_tasks']);

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        Permission::whereIn('name', [
            'manage_hr', 'manage_procurement', 'approve_procurement', 'manage_tasks', 'broadcast',
        ])->delete();

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
