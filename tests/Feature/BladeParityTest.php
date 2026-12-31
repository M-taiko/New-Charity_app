<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Broadcast;
use App\Models\Custody;
use App\Models\CustodyReturnRequest;
use App\Models\CustodyTransfer;
use App\Models\Employee;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\ExpenseItem;
use App\Models\PurchaseRequest;
use App\Models\SalaryCalculation;
use App\Models\SocialCase;
use App\Models\Supplier;
use App\Models\Treasury;
use App\Models\TreasuryTransaction;
use App\Models\User;
use App\Support\Api\NotificationLink;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** What the Blade pages offer each role, asked of the API the Angular app uses. */
final class BladeParityTest extends TestCase
{
    use RefreshDatabase;

    private User $manager;

    private User $accountant;

    private User $agent;

    private User $other;

    private User $researcher;

    private User $supervisor;

    private Treasury $treasury;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleAndPermissionSeeder::class);
        $this->manager = $this->userWithRole('مدير');
        $this->accountant = $this->userWithRole('محاسب');
        $this->agent = $this->userWithRole('مندوب');
        $this->other = $this->userWithRole('مندوب');
        $this->researcher = $this->userWithRole('باحث اجتماعي');
        $this->supervisor = $this->userWithRole('مشرف');
        $this->treasury = Treasury::create(['name' => 'خزينة', 'balance' => 10000]);
    }

    private function userWithRole(string $role): User
    {
        $user = User::factory()->create();
        $user->assignRole($role);

        return $user;
    }

    /** @param array<string, mixed> $attributes */
    private function custody(array $attributes = []): Custody
    {
        return Custody::create($attributes + [
            'agent_id' => $this->agent->id, 'accountant_id' => $this->accountant->id, 'treasury_id' => $this->treasury->id,
            'amount' => 1000, 'spent' => 0, 'returned' => 0, 'status' => 'active', 'initiated_by' => 'accountant',
        ]);
    }

    private function category(string $name, ?ExpenseCategory $parent = null, bool $active = true): ExpenseCategory
    {
        return ExpenseCategory::create([
            'name' => $name, 'code' => uniqid(), 'level' => $parent ? $parent->level + 1 : 1,
            'parent_id' => $parent?->id, 'is_active' => $active, 'order' => 1,
        ]);
    }

    // ── expenses ──────────────────────────────────────────────────────────────

    public function test_lookups_carry_the_items_of_a_first_level_direction(): void
    {
        $root = $this->category('إدارية');
        ExpenseItem::create(['expense_category_id' => $root->id, 'name' => 'كهرباء', 'code' => 'E1', 'order' => 1, 'is_active' => true]);
        $this->category('متوقف', $root, false);

        $node = collect($this->actingAs($this->agent)->getJson('/api/v1/lookups')->assertOk()->json('data.direction_tree'))->firstWhere('id', $root->id);

        $this->assertSame('كهرباء', $node['items'][0]['name']);
        $this->assertFalse($node['children'][0]['is_active']);
    }

    public function test_the_expense_form_offers_every_custody_to_the_office_and_their_own_to_agents(): void
    {
        $mine = $this->custody();
        $theirs = $this->custody(['agent_id' => $this->other->id]);
        $ids = fn (User $user, string $scope) => collect($this->actingAs($user)->getJson("/api/v1/user-custodies?scope={$scope}")->assertOk()->json('data'))->pluck('id')->all();

        $this->assertEqualsCanonicalizing([$mine->id, $theirs->id], $ids($this->accountant, 'spend'));
        $this->assertSame([$mine->id], $ids($this->agent, 'spend'));
        $this->assertEqualsCanonicalizing([$mine->id, $theirs->id], $ids($this->supervisor, 'filter'));
        $this->actingAs($this->agent)->getJson('/api/v1/user-custodies?scope=filter')->assertForbidden();
    }

    public function test_an_expense_is_paid_from_the_chosen_treasury(): void
    {
        $category = $this->category('إدارية');
        $this->actingAs($this->accountant)->postJson('/api/v1/expenses', [
            'source' => 'treasury', 'treasury_id' => $this->treasury->id, 'amount' => 250, 'expense_type' => 'general',
            'expense_category_id' => $category->id, 'expense_date' => now()->toDateString(), 'description' => 'فاتورة',
        ])->assertOk();

        $this->assertSame(9750.0, (float) $this->treasury->fresh()->balance);
    }

    public function test_an_agent_sees_what_was_spent_from_their_custody(): void
    {
        $custody = $this->custody();
        $expense = Expense::create(['user_id' => $this->accountant->id, 'custody_id' => $custody->id, 'type' => 'general', 'amount' => 50, 'description' => 'من المكتب']);

        $list = $this->actingAs($this->agent)->getJson('/api/v1/my-expenses')->assertOk();
        $this->assertSame([$expense->id], array_column($list->json('data'), 'id'));
        $this->assertSame('50.00', $list->json('meta.summary.total_amount'));
        $this->getJson("/api/v1/expenses/{$expense->id}")->assertOk()->assertJsonPath('data.can_request_edit', false);

        $this->actingAs($this->other)->getJson("/api/v1/expenses/{$expense->id}")->assertForbidden();
    }

    public function test_an_edit_request_names_what_it_asks_for(): void
    {
        $old = $this->category('قديم');
        $new = $this->category('جديد');
        $expense = Expense::create(['user_id' => $this->agent->id, 'type' => 'general', 'amount' => 50, 'description' => 'مصروف', 'expense_category_id' => $old->id]);
        $this->actingAs($this->agent)->getJson("/api/v1/expenses/{$expense->id}")->assertJsonPath('data.can_request_edit', true);

        // not reviewed yet: the edit applies at once, and the history says it was direct
        $this->postJson("/api/v1/expenses/{$expense->id}/edit-request", [
            'amount' => 50, 'description' => 'مصروف', 'expense_category_id' => $new->id, 'expense_type' => 'general',
        ])->assertOk();
        $this->getJson("/api/v1/expenses/{$expense->id}")->assertOk()
            ->assertJsonPath('data.edit_requests.0.is_direct', true)
            ->assertJsonPath('data.edit_requests.0.requested_changes.expense_category_path', 'جديد');
    }

    public function test_directions_show_what_was_spent_under_them(): void
    {
        $root = $this->category('إدارية');
        $child = $this->category('مكتب', $root);
        $item = ExpenseItem::create(['expense_category_id' => $child->id, 'name' => 'ورق', 'code' => 'P1', 'order' => 1, 'is_active' => true]);
        Expense::create(['user_id' => $this->agent->id, 'type' => 'general', 'amount' => 75, 'description' => 'ورق', 'expense_category_id' => $child->id, 'expense_item_id' => $item->id]);

        $rows = collect($this->actingAs($this->manager)->getJson('/api/v1/expense-items')->assertOk()->json('data.categories'));
        $this->assertSame('75.00', $rows->firstWhere('id', $root->id)['spent']);
    }

    // ── social cases ──────────────────────────────────────────────────────────

    /** @return array<string, mixed> */
    private function caseForm(): array
    {
        return [
            'name' => 'أسرة', 'phone' => '01000000000', 'nationality' => 'egyptian', 'national_id' => '29001010100000',
            'case_intake_status' => 'needs_research', 'house_type' => 'rented', 'house_condition' => 'fair', 'address' => 'شارع',
            'monthly_income' => 1000, 'income_source' => 'معاش', 'family_composition' => 'أم وثلاثة أبناء', 'children_count' => 3,
            'disabled_count' => 1, 'disability_type' => 'حركية', 'assistance_type' => 'financial', 'assistance_reason' => 'مصاريف',
            'city' => 'القاهرة', 'district' => 'شبرا', 'family_members_count' => 4,
        ];
    }

    public function test_a_case_keeps_everything_the_form_sent(): void
    {
        $this->actingAs($this->researcher)->postJson('/api/v1/social-cases', $this->caseForm())->assertOk();

        $case = SocialCase::firstOrFail();
        $this->assertSame($this->researcher->id, $case->researcher_id);
        $this->getJson("/api/v1/social-cases/{$case->id}")->assertOk()->assertJson(['data' => [
            'assistance_type' => 'financial', 'housing_type' => 'rented', 'housing_status' => 'fair', 'income_source' => 'معاش',
            'family_composition' => 'أم وثلاثة أبناء', 'children_count' => 3, 'disabled_count' => 1, 'disability_type' => 'حركية',
            'assistance_reason' => 'مصاريف', 'district' => 'شبرا', 'family_members_count' => 4,
        ]]);

        // the edit form leaves the affiliation empty when there is none
        $this->postJson("/api/v1/social-cases/{$case->id}/update", ['affiliated_to' => '', 'house_condition' => 'good', 'district' => 'المعادي'] + $this->caseForm())->assertOk();
        $this->assertSame(['good', 'المعادي'], [$case->fresh()->house_condition, $case->fresh()->district]);

        $this->postJson('/api/v1/social-cases', ['assistance_type' => 'unknown'] + $this->caseForm())->assertStatus(422)->assertJsonValidationErrors('assistance_type');
    }

    public function test_the_cases_list_filters_by_governorate_and_totals_the_spending(): void
    {
        $case = SocialCase::create(['researcher_id' => $this->researcher->id, 'name' => 'أ', 'status' => 'approved', 'city' => 'القاهره']);
        SocialCase::create(['researcher_id' => $this->researcher->id, 'name' => 'ب', 'status' => 'pending', 'city' => 'الجيزة']);
        Expense::create(['user_id' => $this->agent->id, 'type' => 'social_case', 'social_case_id' => $case->id, 'amount' => 120, 'description' => 'دعم', 'expense_date' => '2026-05-01']);

        $rows = $this->actingAs($this->manager)->getJson('/api/v1/social-cases?' . http_build_query(['filter' => ['governorate' => 'القاهرة']]))->assertOk()->json('data');
        $this->assertSame([$case->id], array_column($rows, 'id'));
        $this->assertSame(120.0, (float) $rows[0]['total_spent']);
        $this->assertSame([$case->id], array_column($this->getJson('/api/v1/social-cases/options?status=approved')->assertOk()->json('data'), 'id'));
    }

    // ── HR ────────────────────────────────────────────────────────────────────

    public function test_salary_figures_follow_the_month_and_an_edit_is_answered_as_saved(): void
    {
        $employee = Employee::create(['user_id' => $this->other->id, 'department' => 'الإدارة', 'job_title' => 'موظف', 'hire_date' => '2025-01-01', 'salary' => 3000, 'status' => 'active']);
        $row = fn (int $month) => SalaryCalculation::create([
            'employee_id' => $employee->id, 'year' => 2026, 'month' => $month, 'base_salary' => 3000, 'total_working_days' => 30,
            'attendance_days' => 30, 'calculated_salary' => 3000, 'final_salary' => 3000, 'calculation_method' => 'daily_rate', 'status' => 'calculated',
        ]);
        $may = $row(5);
        $row(6);

        $this->actingAs($this->accountant)->getJson('/api/v1/hr/salaries?year=2026&month=5')->assertOk()
            ->assertJsonPath('meta.summary.total_final', '3000.00')->assertJsonPath('meta.summary.count', 1);
        $this->getJson('/api/v1/hr/dashboard')->assertOk()
            ->assertJsonPath('data.total_salaries', '3000.00')->assertJsonPath('data.pending_salaries', 2);

        $this->postJson("/api/v1/hr/salaries/{$may->id}/update", [
            'base_salary' => 3000, 'attendance_days' => 15, 'absence_days' => 15, 'late_days' => 0, 'leave_days' => 0, 'calculation_method' => 'daily_rate',
        ])->assertOk();
        $this->assertSame(1500.0, (float) $may->fresh()->final_salary);
    }

    // ── custodies and transfers ───────────────────────────────────────────────

    public function test_all_transfers_are_for_management_and_not_for_every_agent(): void
    {
        $custody = $this->custody();
        $transfer = CustodyTransfer::create(['custody_id' => $custody->id, 'from_agent_id' => $this->agent->id, 'to_agent_id' => $this->other->id, 'amount' => 100, 'status' => 'pending']);
        $third = $this->userWithRole('مندوب');

        $this->actingAs($third)->getJson('/api/v1/custody-transfers?scope=all')->assertForbidden();
        $this->getJson("/api/v1/custody-transfers/{$transfer->id}")->assertForbidden();
        foreach ([$this->manager, $this->accountant, $this->supervisor] as $user) {
            $this->actingAs($user)->getJson('/api/v1/custody-transfers?scope=all')->assertOk()->assertJsonCount(1, 'data');
        }
    }

    public function test_the_receiver_accepts_without_naming_the_senders_custody(): void
    {
        $custody = $this->custody();
        $target = $this->custody(['agent_id' => $this->other->id, 'amount' => 200]);
        $transfer = CustodyTransfer::create(['custody_id' => $custody->id, 'from_agent_id' => $this->agent->id, 'to_agent_id' => $this->other->id, 'amount' => 100, 'status' => 'pending']);

        $this->actingAs($this->other)->postJson("/api/v1/custody-transfers/{$transfer->id}/approve", [])->assertOk();
        $this->getJson("/api/v1/custody-transfers/{$transfer->id}")->assertOk()->assertJsonPath('data.received_custody_id', $target->id);
        $this->assertSame(100.0, (float) $target->fresh()->transferred_in);
    }

    public function test_a_return_request_tells_its_owner_that_the_answer_is_theirs(): void
    {
        $custody = $this->custody(['initiated_by' => 'agent']);
        CustodyReturnRequest::create(['custody_id' => $custody->id, 'requested_by' => $this->accountant->id, 'amount' => 60, 'reason' => 'رد', 'status' => 'pending']);

        $mine = $this->actingAs($this->agent)->getJson('/api/v1/custodies/return-requests')->assertOk();
        $this->assertTrue($mine->json('data.0.is_owner'));
        $this->assertSame('60.00', $mine->json('meta.summary.total_pending_amount'));
        $this->actingAs($this->accountant)->getJson('/api/v1/custodies/return-requests')->assertOk()->assertJsonPath('data.0.is_owner', false);
    }

    public function test_the_movements_name_both_sides_and_their_figures_follow_the_filters(): void
    {
        $custody = $this->custody();
        foreach (['custody_out' => '2026-05-01', 'custody_return' => '2026-06-01'] as $type => $date) {
            TreasuryTransaction::create(['treasury_id' => $this->treasury->id, 'type' => $type, 'amount' => 100, 'description' => 'حركة', 'user_id' => $this->accountant->id, 'custody_id' => $custody->id, 'transaction_date' => $date]);
        }
        $page = $this->actingAs($this->supervisor)->getJson('/api/v1/custodies/movements?' . http_build_query(['filter' => ['date' => ['to' => '2026-05-15']]]))->assertOk();

        $this->assertSame([$this->treasury->name, $this->agent->name], [$page->json('data.0.from_party'), $page->json('data.0.to_party')]);
        $this->assertSame(['100.00', '0.00'], [$page->json('meta.summary.received'), $page->json('meta.summary.returned')]);
    }

    // ── purchasing, users, lists ──────────────────────────────────────────────

    public function test_requests_suppliers_and_messages_are_read_by_the_roles_of_the_blade_pages(): void
    {
        foreach ([$this->agent, $this->other] as $user) {
            PurchaseRequest::create(['title' => 'طلب ' . $user->id, 'category' => 'other', 'priority' => 'low', 'status' => 'pending', 'requested_by' => $user->id]);
        }
        Supplier::create(['name' => 'مورد', 'phone' => '0100', 'is_active' => true]);
        Broadcast::create(['title' => 'تنبيه', 'message' => 'نص', 'level' => 'info', 'is_active' => true, 'target_type' => 'all', 'created_by' => $this->manager->id]);

        $this->actingAs($this->agent)->getJson('/api/v1/purchase-requests')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('meta.summary.pending', 1);
        $this->assertArrayNotHasKey('phone', $this->getJson('/api/v1/suppliers')->assertOk()->json('data.0'));
        $this->getJson('/api/v1/broadcasts')->assertForbidden();
        $this->postJson('/api/v1/broadcasts/active')->assertOk()->assertJsonPath('data.sender', $this->manager->name);

        $this->actingAs($this->supervisor)->getJson('/api/v1/purchase-requests')->assertOk()->assertJsonCount(2, 'data');
        $this->actingAs($this->manager)->getJson('/api/v1/suppliers')->assertOk()->assertJsonPath('data.0.phone', '0100');
        $this->getJson('/api/v1/broadcasts')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_anyone_asks_for_a_purchase_and_the_office_decides_on_it(): void
    {
        $category = $this->category('إدارية');
        $form = ['title' => 'أوراق', 'category' => 'other', 'priority' => 'low', 'estimated_cost' => 100];
        foreach (['approve', 'reject'] as $decision) {
            $this->actingAs($this->agent)->postJson('/api/v1/purchase-requests', $form)->assertOk();
            $request = PurchaseRequest::latest('id')->firstOrFail();
            $body = $decision === 'approve'
                ? ['treasury_id' => $this->treasury->id, 'expense_category_id' => $category->id, 'treasury_amounts' => [$this->treasury->id => 100]]
                : ['rejection_reason' => 'غير مطلوب'];

            foreach ([$this->agent, $this->supervisor] as $user) {
                $this->actingAs($user)->postJson("/api/v1/purchase-requests/{$request->id}/{$decision}", $body)->assertForbidden();
            }
            $this->actingAs($this->accountant)->postJson("/api/v1/purchase-requests/{$request->id}/{$decision}", $body)->assertOk();
        }

        // the approved one was paid for: its requester can no longer delete it, the office marks it bought
        $approved = PurchaseRequest::where('status', 'approved')->firstOrFail();
        $this->assertSame(9900.0, (float) $this->treasury->fresh()->balance);
        $this->actingAs($this->agent)->getJson("/api/v1/purchase-requests/{$approved->id}")->assertJsonPath('data.can_delete', false);
        $this->postJson("/api/v1/purchase-requests/{$approved->id}/delete")->assertForbidden();
        $this->postJson("/api/v1/purchase-requests/{$approved->id}/purchased", [])->assertForbidden();
        $this->actingAs($this->accountant)->postJson("/api/v1/purchase-requests/{$approved->id}/purchased", ['actual_cost' => 90])->assertOk();

        // a request nobody decided on is taken back by the one who asked, and by no other agent
        $this->actingAs($this->agent)->postJson('/api/v1/purchase-requests', $form)->assertOk();
        $pending = PurchaseRequest::latest('id')->firstOrFail();
        $this->actingAs($this->other)->postJson("/api/v1/purchase-requests/{$pending->id}/delete")->assertForbidden();
        $this->actingAs($this->agent)->postJson("/api/v1/purchase-requests/{$pending->id}/delete")->assertOk();
    }

    public function test_tasks_and_repairs_are_handled_by_who_was_given_them(): void
    {
        $task = ['title' => 'زيارة', 'assigned_to' => $this->agent->id, 'priority' => 'medium'];
        $this->actingAs($this->agent)->postJson('/api/v1/tasks', $task)->assertForbidden();
        $this->actingAs($this->accountant)->postJson('/api/v1/tasks', $task)->assertOk();
        $this->actingAs($this->supervisor)->postJson('/api/v1/tasks', $task)->assertOk();
        $id = \App\Models\Task::firstOrFail()->id;

        $this->actingAs($this->other)->postJson("/api/v1/tasks/{$id}/delegate", ['assigned_to' => $this->researcher->id])->assertForbidden();
        $this->actingAs($this->agent)->postJson("/api/v1/tasks/{$id}/delegate", ['assigned_to' => $this->researcher->id])->assertOk();
        $this->postJson("/api/v1/tasks/{$id}/delete")->assertForbidden();
        $this->actingAs($this->accountant)->postJson("/api/v1/tasks/{$id}/delete")->assertOk();

        $repair = \App\Models\MaintenanceRequest::create(['title' => 'باب', 'priority' => 'low', 'status' => 'in_progress', 'reported_by' => $this->agent->id, 'assigned_to' => $this->other->id]);
        $this->actingAs($this->agent)->postJson("/api/v1/maintenance-requests/{$repair->id}/resolve", [])->assertForbidden();
        $this->actingAs($this->other)->getJson("/api/v1/maintenance-requests/{$repair->id}")->assertOk()->assertJsonPath('data.can_resolve', true);
        $this->postJson("/api/v1/maintenance-requests/{$repair->id}/resolve", [])->assertOk();
    }

    public function test_hidden_users_stay_out_of_the_list_and_roles_filter_it(): void
    {
        $hidden = User::factory()->create();
        $hidden->forceFill(['is_hidden' => true])->save();
        $this->actingAs($this->manager);

        $this->assertNotContains($hidden->id, array_column($this->getJson('/api/v1/users')->assertOk()->json('data'), 'id'));
        $agents = $this->getJson('/api/v1/users?' . http_build_query(['filter' => ['role' => 'مندوب']]))->assertOk()->json('data');
        $this->assertEqualsCanonicalizing([$this->agent->id, $this->other->id], array_column($agents, 'id'));
    }

    public function test_lists_open_newest_first_and_a_chosen_sort_replaces_that(): void
    {
        foreach (['ب' => 2, 'أ' => 1] as $name => $days) {
            $treasury = Treasury::create(['name' => $name, 'balance' => $days]);
            $case = SocialCase::create(['researcher_id' => $this->researcher->id, 'name' => $name, 'status' => 'pending']);
            $case->forceFill(['created_at' => now()->subDays($days)])->save();
        }
        $this->actingAs($this->manager);

        $this->assertSame(['أ', 'ب'], array_column($this->getJson('/api/v1/social-cases')->json('data'), 'name'));
        $this->assertSame(['ب', 'أ'], array_column($this->getJson('/api/v1/social-cases?sort=created_at')->json('data'), 'name'));
        $this->assertSame('خزينة', $this->getJson('/api/v1/treasury?sort=-balance')->assertOk()->json('data.0.name'));
    }

    public function test_notifications_open_pages_that_exist(): void
    {
        $this->assertSame('/social-cases/3', NotificationLink::spa('social_case', 3));
        $this->assertSame('/procurement/purchase/3', NotificationLink::spa('purchase_request', 3));
        $this->assertSame('/procurement/maintenance/3', NotificationLink::spa('maintenance_request', 3));
    }
}
