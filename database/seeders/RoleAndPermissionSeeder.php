<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Role;
use Spatie\Permission\Models\Permission;

class RoleAndPermissionSeeder extends Seeder
{
    public function run(): void
    {
        // Reset cached roles and permissions
        app()[\Spatie\Permission\PermissionRegistrar::class]->forgetCachedPermissions();

        // Create permissions
        $permissions = [
            'manage_treasury',
            'create_custody',
            'approve_custody',
            'receive_custody',
            'spend_money',
            'create_social_case',
            'review_social_case',
            'view_reports',
            'manage_users',
            'manage_settings',
            'transfer_custody',
            'approve_custody_transfer',
            'direct_spend_from_treasury',
            'manage_expense_categories',
            'view_all_records',   // مشرف: عرض كل شيء
            'add_comments',       // مشرف: إضافة تعليقات
            // OWNER-2 (round 6): the five areas that had no ability keys at all
            'manage_hr',              // مدير+محاسب: employees, attendance, KPI, salaries
            'manage_procurement',     // مدير+محاسب: purchase/maintenance requests, suppliers
            'approve_procurement',    // مدير: approving purchase spending
            'manage_tasks',           // مدير+مشرف: create/delegate/delete tasks
            'broadcast',              // مدير: org-wide broadcasts and chat polls
        ];

        foreach ($permissions as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }

        // Create roles
        $managerRole = Role::firstOrCreate(['name' => 'مدير', 'guard_name' => 'web']);
        $accountantRole = Role::firstOrCreate(['name' => 'محاسب', 'guard_name' => 'web']);
        $agentRole = Role::firstOrCreate(['name' => 'مندوب', 'guard_name' => 'web']);
        $researcherRole = Role::firstOrCreate(['name' => 'باحث اجتماعي', 'guard_name' => 'web']);

        // Assign permissions to manager
        $managerRole->syncPermissions([
            'manage_treasury',
            'create_custody',
            'approve_custody',
            'spend_money',
            'review_social_case',
            'view_reports',
            'manage_users',
            'manage_settings',
            'transfer_custody',
            'approve_custody_transfer',
            'direct_spend_from_treasury',
            'manage_expense_categories',
            'manage_hr',
            'manage_procurement',
            'approve_procurement',
            'manage_tasks',
            'broadcast',
        ]);

        // Assign permissions to accountant
        $accountantRole->syncPermissions([
            'manage_treasury',
            'create_custody',
            'approve_custody',
            'spend_money',
            'review_social_case',
            'view_reports',
            'direct_spend_from_treasury',
            'manage_expense_categories',
            'manage_hr',
            'manage_procurement',
        ]);

        // Assign permissions to agent
        $agentRole->syncPermissions([
            'receive_custody',
            'spend_money',
            'transfer_custody',
            'approve_custody_transfer',
        ]);

        // Assign permissions to researcher
        $researcherRole->syncPermissions([
            'create_social_case',
            'view_reports',
        ]);

        // Create viewer (مشرف) role — read-only + comments
        $viewerRole = Role::firstOrCreate(['name' => 'مشرف', 'guard_name' => 'web']);
        $viewerRole->syncPermissions([
            'view_reports',
            'view_all_records',
            'add_comments',
            'manage_tasks',
        ]);

        // Also give manager the new permissions
        $managerRole->givePermissionTo(['view_all_records', 'add_comments']);
        $accountantRole->givePermissionTo(['view_all_records', 'add_comments']);
    }
}
