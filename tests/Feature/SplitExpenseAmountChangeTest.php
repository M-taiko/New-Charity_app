<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\Custody;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\Treasury;
use App\Models\TreasuryTransaction;
use App\Models\User;
use App\Services\ExpenseEditRequestService;
use App\Services\TreasuryService;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * T27 — changing the amount of an expense spread over several custodies. It used
 * to be refused outright; now the current shares are released and the new amount
 * is dealt out again by the creation rule: the selected custody first, then the
 * owner's other custodies oldest-first.
 */
final class SplitExpenseAmountChangeTest extends TestCase
{
    use RefreshDatabase;

    private User $accountant;

    private User $agent;

    /** the agent's custodies, oldest first — the fixture expense is recorded on the first */
    private Custody $first;

    private Custody $second;

    private Custody $third;

    private ExpenseCategory $category;

    /** 1000 = 600 from the first (drained) + 400 from the second */
    private Expense $expense;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleAndPermissionSeeder::class);

        User::factory()->create(['name' => 'المدير'])->assignRole('مدير');
        $this->accountant = User::factory()->create(['name' => 'المحاسب']);
        $this->accountant->assignRole('محاسب');
        $this->agent = User::factory()->create(['name' => 'المندوب']);

        $treasury = Treasury::create(['name' => 'خزينة الاختبار', 'balance' => 100000]);

        // a leaf category without items — a complete direction on its own
        $this->category = ExpenseCategory::create(['name' => 'فئة للاختبار', 'code' => 'T27', 'level' => 1]);

        $this->first = $this->makeCustody($treasury, 600);
        $this->second = $this->makeCustody($treasury, 1000);
        $this->third = $this->makeCustody($treasury, 500);

        $this->expense = $this->record(1000, $this->first);
    }

    // ── the shared rule still deals out on recording ─────────────────────────

    public function test_recording_still_takes_the_selected_custody_first_then_the_owners_oldest(): void
    {
        $this->assertSame([$this->first->id => 600.0, $this->second->id => 400.0], $this->shares(), 'the fixture is itself a split expense');
        $this->assertCustody($this->first, 600, 0, 'closed', 'the selected custody is drained and closed');
        $this->assertCustody($this->second, 400, 600, 'active', 'the next oldest covers the rest');

        // recorded on the second (600 left): it pays first, the third pays what is left
        $later = $this->record(900, $this->second, 'مصروف آخر');

        $this->assertSame([$this->second->id => 600.0, $this->third->id => 300.0], $this->shares($later));
    }

    public function test_recording_is_still_refused_when_the_owners_custodies_cannot_cover_the_amount(): void
    {
        // the second has 600 and the third 500
        try {
            $this->record(2000, $this->second);
            $this->fail('the recording should have been refused');
        } catch (\Exception $e) {
            $this->assertStringContainsString('يتجاوز إجمالي الرصيد المتاح في عهدات المندوب', $e->getMessage());
        }

        $this->assertCustody($this->third, 0, 500, 'active', 'a refused recording changes nothing');
    }

    // ── redistributing the amount ────────────────────────────────────────────

    public function test_a_smaller_amount_comes_off_the_later_custody(): void
    {
        $this->redistribute(800);

        $this->assertSame([$this->first->id => 600.0, $this->second->id => 200.0], $this->shares());
        $this->assertCustody($this->first, 600, 0, 'closed', 'the drained custody keeps its whole share');
        $this->assertCustody($this->second, 200, 800, 'active', 'the later custody gives back the difference');
        $this->assertSame([$this->first->id => 600.0, $this->second->id => 200.0], $this->expenseTransactions(), 'one ledger transaction per custody, each with its new share');
    }

    public function test_a_drained_custody_that_gets_money_back_is_reopened(): void
    {
        $this->assertSame('closed', $this->first->fresh()->status);

        $result = $this->redistribute(500);

        $this->assertSame([$this->first->id => 600.0, $this->second->id => 400.0], $result['before']);
        $this->assertSame([$this->first->id => 500.0], $result['after']);

        $this->assertSame([$this->first->id => 500.0], $this->shares(), 'the second custody no longer funds the expense');
        $this->assertCustody($this->first, 500, 100, 'active', 'the drained custody is open again with what is left');
        $this->assertCustody($this->second, 0, 1000, 'active', 'the later custody got its whole share back');
        $this->assertSame([$this->first->id => 500.0], $this->expenseTransactions(), 'the transaction of the custody that left is gone');

        $this->assertSame(1, $this->ledgerEntries($this->first, 'custody_reopen'), 'the reopen is on the custody ledger');
    }

    public function test_an_increase_the_released_custodies_can_cover_pulls_in_nobody_else(): void
    {
        // the second got its 400 back, so it has its whole 1000 to give again
        $this->redistribute(1500);

        $this->assertSame([$this->first->id => 600.0, $this->second->id => 900.0], $this->shares());
        $this->assertCustody($this->second, 900, 100, 'active', 'the increase fits in a custody already funding the expense');
        $this->assertCustody($this->third, 0, 500, 'active', 'a custody that is not needed stays out');
    }

    public function test_a_bigger_amount_spills_into_the_owners_next_custody(): void
    {
        $otherCategory = ExpenseCategory::create(['name' => 'فئة أخرى', 'code' => 'T27-B', 'level' => 1]);
        // another expense holds 400 more of the second custody: only 600 of it is free
        $this->record(400, $this->second, 'مصروف آخر');

        // 1500 = the first's 600, the second's free 600, and 300 from the third
        $this->redistribute(1500, $otherCategory->id);

        $this->assertSame([$this->first->id => 600.0, $this->second->id => 600.0, $this->third->id => 300.0], $this->shares());
        $this->assertCustody($this->first, 600, 0, 'closed', 'the drained custody takes its share back');
        $this->assertCustody($this->second, 1000, 0, 'closed', 'a custody drained by the change is closed');
        $this->assertCustody($this->third, 300, 200, 'active', 'the next custody covers what is left');

        $this->assertSame([$this->first->id => 600.0, $this->second->id => 600.0, $this->third->id => 300.0], $this->expenseTransactions());
        $this->assertSame(1, $this->ledgerEntries($this->second, 'custody_close'), 'the close is on the custody ledger');

        $created = TreasuryTransaction::where('expense_id', $this->expense->id)->where('custody_id', $this->third->id)->first();
        $this->assertSame($otherCategory->id, (int) $created->expense_category_id, 'the transaction of a newly pulled-in custody carries the new direction');
        $this->assertSame($this->agent->id, (int) $created->user_id);
        $this->assertStringContainsString('(من عهدة #' . $this->third->id . ')', $created->description);
    }

    public function test_an_amount_beyond_what_the_owners_custodies_hold_is_refused_and_nothing_moves(): void
    {
        // once released the custodies hold 600 + 1000 + 500
        try {
            $this->redistribute(2500);
            $this->fail('the change should have been refused');
        } catch (\Exception $e) {
            $this->assertStringContainsString('يتجاوز إجمالي الرصيد المتاح في عهدات المندوب', $e->getMessage());
        }

        $this->assertSame([$this->first->id => 600.0, $this->second->id => 400.0], $this->shares(), 'the distribution is exactly as it was');
        $this->assertCustody($this->first, 600, 0, 'closed', 'the released share is back in place');
        $this->assertCustody($this->second, 400, 600, 'active', 'the released share is back in place');
        $this->assertCustody($this->third, 0, 500, 'active', 'an untouched custody stays untouched');
    }

    public function test_a_custody_closed_after_a_cash_return_comes_back_as_partially_returned(): void
    {
        // the second custody handed back everything it had left after the expense
        $this->second->update(['returned' => 600, 'status' => 'closed']);

        $this->redistribute(800);

        $this->assertSame([$this->first->id => 600.0, $this->second->id => 200.0], $this->shares());
        $this->assertCustody($this->second, 200, 200, 'partially_returned', 'money the agent still holds is not stranded in a closed custody');
    }

    // ── the direct edit form ─────────────────────────────────────────────────

    public function test_the_accountant_can_save_a_new_amount_for_a_split_expense(): void
    {
        $this->be($this->accountant);

        $this->put("/expenses/{$this->expense->id}", $this->form(800))
            ->assertRedirect(route('expenses.show', $this->expense))
            ->assertSessionHas('success');

        $this->assertSame('800.00', $this->expense->fresh()->amount);
        $this->assertSame([$this->first->id => 600.0, $this->second->id => 200.0], $this->shares());
        $this->assertCustody($this->second, 200, 800, 'active', 'the later custody gives back the difference');
        $this->assertSame([$this->first->id => 600.0, $this->second->id => 200.0], $this->expenseTransactions());

        $log = ActivityLog::where('subject_type', Expense::class)->where('subject_id', $this->expense->id)->where('event', 'updated')->firstOrFail();
        $this->assertSame([$this->first->id => 600.0, $this->second->id => 400.0], $this->floats($log->properties['custody_redistribution']['before']), 'the edit keeps a trace of the shares before');
        $this->assertSame([$this->first->id => 600.0, $this->second->id => 200.0], $this->floats($log->properties['custody_redistribution']['after']), 'and after');
    }

    public function test_saving_without_a_new_amount_leaves_the_distribution_as_it_is(): void
    {
        $this->be($this->accountant);

        $this->put("/expenses/{$this->expense->id}", $this->form(1000, 'وصف جديد'))
            ->assertRedirect(route('expenses.show', $this->expense));

        $this->assertSame('وصف جديد', $this->expense->fresh()->description);
        $this->assertSame([$this->first->id => 600.0, $this->second->id => 400.0], $this->shares());
        $this->assertCustody($this->first, 600, 0, 'closed', 'an untouched drained custody stays closed');
        $this->assertCustody($this->second, 400, 600, 'active', 'an untouched custody keeps its balance');
    }

    public function test_an_amount_the_custodies_cannot_cover_is_refused_by_the_form_and_nothing_moves(): void
    {
        $this->be($this->accountant);

        $this->put("/expenses/{$this->expense->id}", $this->form(2500, 'وصف لن يُحفظ'))
            ->assertRedirect()
            ->assertSessionHas('error', fn ($message) => str_contains($message, 'يتجاوز إجمالي الرصيد المتاح في عهدات المندوب'));

        $this->assertSame('1000.00', $this->expense->fresh()->amount, 'the expense is as it was');
        $this->assertSame('مصروف موزَّع', $this->expense->fresh()->description, 'the whole edit is rolled back, not only the amount');
        $this->assertSame([$this->first->id => 600.0, $this->second->id => 400.0], $this->shares());
        $this->assertCustody($this->first, 600, 0, 'closed', 'the released share is back in place');
        $this->assertCustody($this->second, 400, 600, 'active', 'the released share is back in place');
    }

    public function test_a_one_custody_expense_still_cannot_grow_past_its_own_custody(): void
    {
        // 400 of the third custody's 500 — one custody funds it, so nothing spills on edit
        $single = $this->record(400, $this->third, 'مصروف من عهدة واحدة');

        $this->be($this->accountant);
        $this->put("/expenses/{$single->id}", $this->form(700, 'مصروف من عهدة واحدة'))->assertSessionHas('error');

        $this->assertSame('400.00', $single->fresh()->amount);
        $this->assertCustody($this->third, 400, 100, 'active', 'the custody keeps exactly what it paid');
        $this->assertSame([$this->third->id => 400.0], $this->shares($single));
    }

    // ── the agent's edit request ─────────────────────────────────────────────

    public function test_approving_an_edit_request_with_a_new_amount_redistributes_the_expense(): void
    {
        // a reviewed expense: the request waits for the accountant
        $this->expense->update(['reviewed_at' => now(), 'reviewed_by' => $this->accountant->id]);

        $request = app(ExpenseEditRequestService::class)->requestEdit($this->expense, ['amount' => 800], $this->agent);
        $this->assertSame('pending', $request->status);
        $this->assertSame([$this->first->id => 600.0, $this->second->id => 400.0], $this->shares(), 'nothing moves before the approval');

        app(ExpenseEditRequestService::class)->approveEdit($request, $this->accountant);

        $this->assertSame('800.00', $this->expense->fresh()->amount);
        $this->assertSame([$this->first->id => 600.0, $this->second->id => 200.0], $this->shares());
        $this->assertCustody($this->second, 200, 800, 'active', 'the later custody gives back the difference');
        $this->assertSame([$this->first->id => 600.0, $this->second->id => 200.0], $this->expenseTransactions());
    }

    public function test_an_edit_request_on_an_unreviewed_expense_applies_the_new_amount_at_once(): void
    {
        // only 600 of the second custody is free, so the third has to help
        $this->record(400, $this->second, 'مصروف آخر');

        $request = app(ExpenseEditRequestService::class)->requestEdit($this->expense, ['amount' => 1500], $this->agent);

        $this->assertSame('approved', $request->status);
        $this->assertSame('1500.00', $this->expense->fresh()->amount);
        $this->assertSame([$this->first->id => 600.0, $this->second->id => 600.0, $this->third->id => 300.0], $this->shares());
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private function makeCustody(Treasury $treasury, float $amount): Custody
    {
        return Custody::create([
            'treasury_id' => $treasury->id,
            'agent_id' => $this->agent->id,
            'accountant_id' => $this->accountant->id,
            'amount' => $amount,
            'spent' => 0,
            'returned' => 0,
            'status' => 'active',
            'received_at' => now(),
        ]);
    }

    private function record(float $amount, Custody $custody, string $description = 'مصروف موزَّع'): Expense
    {
        return app(TreasuryService::class)
            ->recordExpenseWithItems($custody->id, $this->agent->id, $amount, $this->category->id, null, $description, null);
    }

    /** the caller's part of the contract: the service runs inside a transaction */
    private function redistribute(float $amount, ?int $categoryId = null): array
    {
        return DB::transaction(
            fn () => app(TreasuryService::class)
                ->redistributeExpenseAmount($this->expense, $amount, $this->accountant->id, $categoryId)
        );
    }

    /** [custody_id => share] as stored in expense_custody */
    private function shares(?Expense $expense = null): array
    {
        return DB::table('expense_custody')
            ->where('expense_id', ($expense ?? $this->expense)->id)
            ->orderBy('custody_id')
            ->pluck('amount', 'custody_id')
            ->mapWithKeys(fn ($amount, $custodyId) => [(int) $custodyId => (float) $amount])
            ->all();
    }

    /** [custody_id => amount] of the expense's own transactions on the treasury ledger */
    private function expenseTransactions(): array
    {
        return TreasuryTransaction::where('expense_id', $this->expense->id)
            ->where('type', 'expense')
            ->orderBy('custody_id')
            ->pluck('amount', 'custody_id')
            ->mapWithKeys(fn ($amount, $custodyId) => [(int) $custodyId => (float) $amount])
            ->all();
    }

    private function ledgerEntries(Custody $custody, string $type): int
    {
        return TreasuryTransaction::where('custody_id', $custody->id)->where('type', $type)->count();
    }

    private function floats(array $shares): array
    {
        return array_map(fn ($share) => (float) $share, $shares);
    }

    private function form(float $amount, string $description = 'مصروف موزَّع'): array
    {
        return [
            'expense_category_id' => $this->category->id,
            'expense_type' => 'general',
            'amount' => number_format($amount, 2, '.', ''),
            'description' => $description,
            'expense_date' => '2026-11-29',
        ];
    }

    private function assertCustody(Custody $custody, float $spent, float $remaining, string $status, string $message): void
    {
        $custody->refresh();
        $this->assertSame(number_format($spent, 2, '.', ''), number_format((float) $custody->spent, 2, '.', ''), "$message — spent");
        $this->assertSame(number_format($remaining, 2, '.', ''), number_format((float) $custody->getRemainingBalance(), 2, '.', ''), "$message — remaining");
        $this->assertSame($status, $custody->status, "$message — status");
    }
}
