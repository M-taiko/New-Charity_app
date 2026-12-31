<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\Broadcast;
use App\Models\Custody;
use App\Models\CustodyReturnRequest;
use App\Models\Employee;
use App\Models\Expense;
use App\Models\ExpenseEditRequest;
use App\Models\Notification;
use App\Models\SalaryCalculation;
use App\Models\SocialCase;
use App\Models\Supplier;
use App\Models\Task;
use App\Models\Treasury;
use App\Models\User;
use App\Support\AttachmentFileCleanup;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Backend review: what the API answers — files, errors, filters, and who may
 * read what. The access rules are the ones the older pages already apply.
 */
final class BackendReviewApiTest extends TestCase
{
    use RefreshDatabase;

    private User $manager;

    private User $agent;

    private User $other;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleAndPermissionSeeder::class);
        $this->manager = $this->userWithRole('مدير');
        $this->agent = $this->userWithRole('مندوب');
        $this->other = $this->userWithRole('مندوب');
    }

    private function userWithRole(string $role): User
    {
        $user = User::factory()->create();
        $user->assignRole($role);

        return $user;
    }

    /** @param array<string, mixed> $attributes */
    private function expense(array $attributes = []): Expense
    {
        return Expense::create($attributes + [
            'user_id' => $this->agent->id,
            'type' => 'general',
            'amount' => 100,
            'description' => 'مصروف',
        ]);
    }

    private function employee(): Employee
    {
        return Employee::create([
            'user_id' => $this->other->id, 'department' => 'الإدارة', 'job_title' => 'موظف',
            'hire_date' => '2025-01-01', 'salary' => 5000, 'status' => 'active',
        ]);
    }

    // ── files ─────────────────────────────────────────────────────────────────

    public function test_an_uploaded_attachment_can_be_downloaded(): void
    {
        $this->be($this->agent);
        foreach (['local', 'public'] as $disk) {
            $path = UploadedFile::fake()->create('receipt.pdf', 5)->store('expense_attachments', $disk);
            $expense = $this->expense(['attachment' => $path]);

            try {
                $this->get("/api/v1/expenses/{$expense->id}/download-attachment")->assertOk()->assertDownload();
                AttachmentFileCleanup::deleteIfUnreferenced($path, $expense->id);
                $this->assertFalse(Storage::disk($disk)->exists($path), "the {$disk} file is cleaned up");
            } finally {
                Storage::disk($disk)->delete($path);
            }
        }
    }

    public function test_a_case_document_cannot_be_a_script(): void
    {
        Storage::fake('public');
        $case = SocialCase::create(['researcher_id' => $this->manager->id, 'name' => 'حالة', 'status' => 'pending']);
        $this->be($this->manager);
        $post = fn (array $documents) => $this->postJson("/api/v1/social-cases/{$case->id}/update", [
            'name' => 'حالة', 'phone' => '01000000000', 'affiliated_to' => 'جهة', 'case_intake_status' => 'needs_research',
            'researcher_id' => $this->manager->id, 'documents' => json_encode($documents),
        ]);
        $file = 'data:application/pdf;base64,' . base64_encode('%PDF-1.4 test');

        $post([['name' => 'بحث حالة.pdf', 'type' => 'national_id', 'file' => $file]])->assertOk();
        $this->assertCount(1, Storage::disk('public')->allFiles());

        // the content is a document: kept, but never under the name's own extension
        $post([['name' => 'shell.php', 'type' => 'other', 'file' => $file]])->assertOk();
        $post([['name' => 'shell.php.pdf', 'type' => 'other', 'file' => $file]])->assertOk();
        $files = Storage::disk('public')->allFiles();
        $this->assertCount(3, $files);
        foreach ($files as $path) {
            $this->assertMatchesRegularExpression('/^[^.]+\.pdf$/', $path);
        }

        $script = 'data:application/pdf;base64,' . base64_encode('<?php echo 1;');
        $post([['name' => 'shell.php', 'type' => 'other', 'file' => $script]])->assertStatus(422)->assertJsonValidationErrors('documents');
        $this->assertCount(3, Storage::disk('public')->allFiles());
    }

    // ── errors ────────────────────────────────────────────────────────────────

    public function test_errors_of_the_api_are_json_with_a_message(): void
    {
        $this->be($this->agent);

        $missing = $this->getJson('/api/v1/custodies/999999')->assertNotFound();
        $this->assertStringContainsString('application/json', (string) $missing->headers->get('Content-Type'));
        $this->assertNotSame('', (string) $missing->json('message'));
        $this->assertStringNotContainsString('App\\Models', (string) $missing->json('message'));

        $forbidden = $this->getJson('/api/v1/treasury')->assertForbidden();
        $this->assertStringContainsString('application/json', (string) $forbidden->headers->get('Content-Type'));

        $expense = $this->expense(['user_id' => $this->other->id]);
        $this->getJson("/api/v1/expenses/{$expense->id}")->assertForbidden()
            ->assertJson(['message' => 'غير مصرح لك بعرض هذا المصروف']);
    }

    public function test_a_database_failure_never_shows_its_sql(): void
    {
        config(['app.debug' => true]);
        $this->be($this->manager);
        \Illuminate\Support\Facades\DB::listen(function ($query): void {
            if (str_contains($query->sql, 'from `expenses`')) {
                throw new \PDOException('SQLSTATE[42S22]: Unknown column');
            }
        });

        $response = $this->getJson('/api/v1/expenses')->assertStatus(500);

        $this->assertStringNotContainsString('SQLSTATE', $response->getContent());
        $this->assertStringContainsString('حدث خطأ غير متوقع', (string) $response->json('message'));
    }

    public function test_the_older_pages_keep_their_error_page(): void
    {
        $this->be($this->agent);
        $response = $this->get('/custodies/999999')->assertNotFound();
        $this->assertStringContainsString('text/html', (string) $response->headers->get('Content-Type'));
    }

    public function test_hr_and_broadcast_forms_answer_field_errors(): void
    {
        $this->be($this->manager);

        $this->postJson('/api/v1/hr/employees', [])->assertStatus(422)->assertJsonValidationErrors(['user_id', 'salary']);
        $this->postJson('/api/v1/hr/attendance', [])->assertStatus(422)->assertJsonValidationErrors(['employee_id']);
        $this->postJson('/api/v1/hr/kpi', [])->assertStatus(422)->assertJsonValidationErrors(['metric_name']);
        $this->postJson('/api/v1/broadcasts', [])->assertStatus(422)->assertJsonValidationErrors(['title']);
    }

    // ── writes that silently did nothing ──────────────────────────────────────

    public function test_an_employee_update_is_saved(): void
    {
        $employee = $this->employee();
        $this->be($this->manager);

        $this->postJson("/api/v1/hr/employees/{$employee->id}/update", [
            'department' => 'المالية', 'job_title' => 'محاسب', 'hire_date' => '2025-01-01', 'salary' => 6000, 'status' => 'active',
        ])->assertOk();

        $this->assertSame('المالية', $employee->fresh()->department);
        $this->assertSame(1, Employee::count());
    }

    public function test_a_supplier_is_deactivated(): void
    {
        $supplier = Supplier::create(['name' => 'مورد']);
        $this->be($this->manager);

        $this->postJson("/api/v1/suppliers/{$supplier->id}/delete")->assertOk();

        $this->assertFalse((bool) $supplier->fresh()->is_active);
    }

    public function test_a_targeted_broadcast_can_be_dismissed_by_its_reader(): void
    {
        Broadcast::create([
            'created_by' => $this->manager->id, 'title' => 'تنبيه', 'message' => 'نص', 'level' => 'info',
            'is_active' => true, 'target_type' => 'user', 'target_user_id' => $this->agent->id,
        ]);
        $this->be($this->agent);

        $this->postJson('/api/v1/broadcasts/active')->assertOk()->assertJsonPath('data.title', 'تنبيه');
        $this->postJson('/api/v1/broadcasts/dismiss')->assertOk();
        $this->postJson('/api/v1/broadcasts/active')->assertOk()->assertJsonPath('data', null);
    }

    public function test_a_task_comment_names_who_wrote_it(): void
    {
        $supervisor = $this->userWithRole('مشرف');
        $task = $this->task($this->agent, 'مهمة');
        $this->be($supervisor);

        $this->postJson("/api/v1/tasks/{$task->id}/comment", ['body' => 'تعليق'])->assertOk();

        $message = (string) Notification::where('user_id', $this->agent->id)->latest('id')->value('message');
        $this->assertStringStartsWith($supervisor->name, $message);
    }

    // ── lists and filters ─────────────────────────────────────────────────────

    public function test_every_declared_sort_and_filter_of_the_lists_runs(): void
    {
        $this->be($this->manager);
        foreach (['expenses', 'expenses/edit-requests', 'users', 'tasks', 'custodies', 'custodies/return-requests', 'hr/employees', 'hr/attendance', 'hr/kpi', 'hr/salaries', 'purchase-requests', 'maintenance-requests', 'suppliers', 'treasury', 'custody-transfers', 'broadcasts', 'activity-logs', 'notifications', 'my-expenses', 'my-cases'] as $list) {
            $meta = $this->getJson("/api/v1/{$list}")->assertOk()->json('meta');
            foreach ($meta['sortable'] ?? [] as $key) {
                $this->assertSame(200, $this->getJson("/api/v1/{$list}?sort=-{$key}")->status(), "{$list} sort={$key}");
            }
            foreach ($meta['filters'] ?? [] as $filter) {
                $value = match ($filter['type']) {
                    'date-range' => "filter[{$filter['key']}][to]=2026-12-30",
                    'number-range' => "filter[{$filter['key']}][max]=500",
                    default => "filter[{$filter['key']}]=1",
                };
                $this->assertSame(200, $this->getJson("/api/v1/{$list}?{$value}")->status(), "{$list} {$value}");
            }
        }
    }

    public function test_a_date_filter_includes_its_last_day_and_a_maximum_includes_zero(): void
    {
        $custody = Custody::create([
            'treasury_id' => null, 'agent_id' => $this->agent->id, 'accountant_id' => $this->manager->id,
            'initiated_by' => 'agent', 'amount' => 0, 'status' => 'rejected',
        ]);
        $custody->forceFill(['created_at' => '2026-12-10 15:00:00'])->save();
        CustodyReturnRequest::create(['custody_id' => $custody->id, 'requested_by' => $this->agent->id, 'amount' => 0, 'status' => 'pending'])
            ->forceFill(['created_at' => '2026-12-10 15:00:00'])->save();
        $this->be($this->manager);
        $total = fn (string $query) => $this->getJson("/api/v1/custodies/return-requests?{$query}")->assertOk()->json('meta.total');

        $this->assertSame(1, $total('filter[date][from]=2026-12-10&filter[date][to]=2026-12-10'));
        $this->assertSame(1, $total('filter[date][to]=2026-12-10'));
        $this->assertSame(0, $total('filter[date][to]=2026-12-09'));
        $this->assertSame(1, $total('filter[amount][max]=500'));
    }

    public function test_the_expenses_export_names_the_real_type(): void
    {
        $this->expense(['type' => 'general']);
        $this->expense(['type' => 'social_case']);
        $this->be($this->manager);

        $csv = $this->get('/api/v1/expenses/export?format=csv')->assertOk()->streamedContent();

        $this->assertStringNotContainsString('تحويل', $csv);
        $this->assertStringContainsString('حالة اجتماعية', $csv);
    }

    public function test_the_previous_period_is_the_one_before(): void
    {
        $this->expense(['amount' => 70, 'expense_date' => now()->subDays(10)]);
        $this->be($this->manager);

        $this->getJson('/api/v1/dashboard/performance?range=7d')->assertOk()
            ->assertJsonPath('data.kpis.expenses.value', '0.00')
            ->assertJsonPath('data.kpis.expenses.prev', '70.00');
    }

    public function test_the_money_flow_has_six_different_months_on_the_last_day_of_a_month(): void
    {
        $this->travelTo('2026-12-31 12:00:00');
        $this->be($this->manager);

        $months = array_column($this->getJson('/api/v1/dashboard/money-flow')->assertOk()->json('data.income_vs_expenses'), 'month');

        $this->assertSame(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'], $months);
    }

    // ── who may read what ─────────────────────────────────────────────────────

    private function task(User $assignee, string $title): Task
    {
        return Task::create(['title' => $title, 'created_by' => $this->manager->id, 'assigned_to' => $assignee->id, 'priority' => 'low', 'status' => 'pending']);
    }

    public function test_salaries_are_for_the_people_of_hr(): void
    {
        $employee = $this->employee();
        $salary = SalaryCalculation::create(['employee_id' => $employee->id, 'year' => 2026, 'month' => 12, 'base_salary' => 5000]);
        $paths = ['hr/employees', "hr/employees/{$employee->id}", 'hr/attendance', 'hr/kpi', 'hr/salaries', "hr/salaries/{$salary->id}", "hr/employees/{$employee->id}/salary-history", 'hr/salaries/export', 'hr/employees/export'];

        $this->be($this->manager);
        foreach ($paths as $path) {
            $this->assertSame(200, $this->get("/api/v1/{$path}")->getStatusCode(), $path);
        }
        $this->be($this->agent);
        foreach ($paths as $path) {
            $this->assertSame(403, $this->getJson("/api/v1/{$path}")->getStatusCode(), $path);
        }
    }

    public function test_an_agent_sees_only_their_own_tasks(): void
    {
        $mine = $this->task($this->agent, 'مهمتي');
        $theirs = $this->task($this->other, 'مهمة غيري');

        $this->be($this->agent);
        $list = $this->getJson('/api/v1/tasks')->assertOk();
        $this->assertSame([$mine->id], array_column($list->json('data'), 'id'));
        $this->assertSame(1, $list->json('meta.summary.pending'));
        $this->getJson("/api/v1/tasks/{$mine->id}")->assertOk();
        $this->getJson("/api/v1/tasks/{$theirs->id}")->assertForbidden();
        $this->assertStringNotContainsString('مهمة غيري', $this->get('/api/v1/tasks/export?format=csv')->assertOk()->streamedContent());

        foreach (['مدير', 'محاسب', 'مشرف'] as $role) {
            $this->be($this->userWithRole($role));
            $this->assertSame(2, $this->getJson('/api/v1/tasks')->assertOk()->json('meta.total'));
        }
    }

    public function test_my_activity_is_mine_and_the_full_log_is_for_viewers(): void
    {
        ActivityLog::query()->delete();
        foreach ([$this->agent, $this->manager] as $user) {
            ActivityLog::create(['user_id' => $user->id, 'event' => 'created', 'subject_type' => 'System', 'description' => "سجل {$user->id}"]);
        }

        foreach ([$this->agent, $this->manager] as $user) {
            $this->be($user);
            $this->assertSame(["سجل {$user->id}"], array_column($this->getJson('/api/v1/my-activity')->assertOk()->json('data'), 'description'));
        }
        $this->assertSame(2, $this->getJson('/api/v1/activity-logs')->assertOk()->json('meta.total'));
        $csv = $this->get('/api/v1/my-activity/export?format=csv')->assertOk()->streamedContent();
        $this->assertStringNotContainsString("سجل {$this->agent->id}", $csv);

        $this->be($this->agent);
        $this->getJson('/api/v1/activity-logs')->assertForbidden();
        $this->getJson('/api/v1/activity-logs/export')->assertForbidden();
    }

    public function test_edit_and_return_requests_of_others_stay_with_the_viewers(): void
    {
        $treasury = Treasury::create(['name' => 'خزينة', 'balance' => 100]);
        $edits = $returns = [];
        foreach ([$this->agent, $this->other] as $user) {
            $edits[] = ExpenseEditRequest::create([
                'expense_id' => $this->expense(['user_id' => $user->id])->id, 'requested_by' => $user->id,
                'original_data' => ['amount' => '1'], 'requested_changes' => ['amount' => 2], 'status' => 'pending',
            ])->id;
            $custody = Custody::create([
                'treasury_id' => $treasury->id, 'agent_id' => $user->id, 'accountant_id' => $this->manager->id,
                'initiated_by' => 'agent', 'amount' => 10, 'status' => 'active',
            ]);
            $returns[] = CustodyReturnRequest::create(['custody_id' => $custody->id, 'requested_by' => $this->manager->id, 'amount' => 5, 'status' => 'pending'])->id;
        }
        $ids = fn (string $path) => array_column($this->getJson("/api/v1/{$path}?sort=status")->assertOk()->json('data'), 'id');

        $this->be($this->agent);
        $this->assertSame([$edits[0]], $ids('expenses/edit-requests'));
        $this->assertSame([$returns[0]], $ids('custodies/return-requests'));
        $this->getJson("/api/v1/expenses/edit-requests/{$edits[0]}")->assertOk();
        $this->getJson("/api/v1/expenses/edit-requests/{$edits[1]}")->assertForbidden();

        $this->be($this->userWithRole('مشرف'));
        $this->assertCount(2, $ids('expenses/edit-requests'));
        $this->assertCount(2, $ids('custodies/return-requests'));
    }
}
