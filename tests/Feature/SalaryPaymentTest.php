<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Employee;
use App\Models\Expense;
use App\Models\SalaryCalculation;
use App\Models\Treasury;
use App\Models\User;
use App\Services\SalaryCalculationService;
use App\Services\TreasuryService;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/** An approved salary is paid from a treasury, once, and shows up everywhere it should. */
final class SalaryPaymentTest extends TestCase
{
    use RefreshDatabase;

    private User $manager;

    private Treasury $treasury;

    private SalaryCalculation $salary;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleAndPermissionSeeder::class);
        $this->manager = User::factory()->create();
        $this->manager->assignRole('مدير');
        $this->be($this->manager);
        $this->treasury = $this->treasury('الرئيسية', 10000);
        $employee = Employee::create([
            'user_id' => User::factory()->create()->id, 'department' => 'الإدارة', 'job_title' => 'موظف',
            'hire_date' => '2025-01-01', 'salary' => 3000, 'status' => 'active',
        ]);
        $this->salary = SalaryCalculation::create([
            'employee_id' => $employee->id, 'year' => 2026, 'month' => 12, 'base_salary' => 3000, 'final_salary' => 3000, 'status' => 'approved',
        ])->fresh();
    }

    private function treasury(string $name, float $balance): Treasury
    {
        $treasury = Treasury::create(['name' => $name, 'balance' => 0]);
        app(TreasuryService::class)->addDonation($treasury->id, $balance, 'company', 'رصيد', $this->manager->id);

        return $treasury;
    }

    /** @param array<string, mixed> $body */
    private function pay(array $body = []): TestResponse
    {
        return $this->postJson("/api/v1/hr/salaries/{$this->salary->id}/record-expense", $body);
    }

    public function test_with_one_treasury_the_salary_is_paid_from_it_directly_and_once(): void
    {
        $this->pay()->assertOk();

        $this->salary->refresh();
        $this->assertSame('paid', $this->salary->status);
        $this->assertSame('7000.00', (string) $this->treasury->fresh()->balance);
        $expense = Expense::findOrFail($this->salary->expense_id);
        $this->assertSame(['treasury', '3000.00', $this->treasury->id], [$expense->source, (string) $expense->amount, (int) $expense->treasury_id]);

        $this->pay()->assertStatus(422);
        $this->postJson("/api/v1/hr/salaries/{$this->salary->id}/approve")->assertStatus(422);
        $this->postJson("/api/v1/hr/salaries/{$this->salary->id}/allowance", ['type' => 'bonus', 'name' => 'مكافأة', 'amount' => 5])->assertStatus(422);
        $this->assertSame('7000.00', (string) $this->treasury->fresh()->balance);

        $this->getJson('/api/v1/reports/reconciliation')->assertOk()->assertJsonPath('data.totals.is_reconciled', true);
        $this->getJson('/api/v1/expenses')->assertOk()
            ->assertJsonPath('meta.summary.salaries_total', '3000.00')
            ->assertJsonPath('meta.summary.grand_total', '3000.00');
    }

    public function test_with_several_treasuries_one_must_be_chosen(): void
    {
        $second = $this->treasury('الثانية', 5000);

        $this->pay()->assertStatus(422)->assertJsonValidationErrors('treasury_id');
        $this->pay(['treasury_id' => 999999])->assertStatus(422)->assertJsonValidationErrors('treasury_id');
        $this->pay(['treasury_id' => $second->id])->assertOk();

        $this->assertSame('2000.00', (string) $second->fresh()->balance);
        $this->assertSame('10000.00', (string) $this->treasury->fresh()->balance);
    }

    public function test_a_treasury_that_cannot_cover_it_pays_nothing(): void
    {
        $this->salary->update(['final_salary' => 20000]);

        $this->pay()->assertStatus(422);

        $this->assertSame('approved', $this->salary->fresh()->status);
        $this->assertSame('10000.00', (string) $this->treasury->fresh()->balance);
        $this->assertSame(0, Expense::count());
    }

    public function test_deleting_the_expense_lets_the_salary_be_paid_again(): void
    {
        $this->pay()->assertOk();
        app(TreasuryService::class)->deleteExpense(Expense::sole(), $this->manager->id);

        $this->assertSame('approved', $this->salary->fresh()->status);
        $this->assertSame('10000.00', (string) $this->treasury->fresh()->balance);
        $this->pay()->assertOk();
        $this->assertSame('7000.00', (string) $this->treasury->fresh()->balance);
    }

    public function test_recalculating_the_month_leaves_a_paid_salary_as_it_was_paid(): void
    {
        $this->pay()->assertOk();

        app(SalaryCalculationService::class)->calculateMonthSalaries(2026, 12);

        $this->assertSame('3000.00', (string) $this->salary->fresh()->final_salary);
    }
}
