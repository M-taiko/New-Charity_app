<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Custody;
use App\Models\CustodyReturnRequest;
use App\Models\CustodyTransfer;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\ExpenseEditRequest;
use App\Models\Notification;
use App\Models\PurchaseRequest;
use App\Models\Treasury;
use App\Models\TreasuryTransaction;
use App\Models\User;
use App\Services\CustodyTransferService;
use App\Services\ExpenseEditRequestService;
use App\Services\TreasuryService;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Backend review: a money action answers once. The second click, the second
 * reviewer or a stale page must be refused — never move the money again.
 */
final class BackendReviewMoneyTest extends TestCase
{
    use RefreshDatabase;

    private User $manager;

    private User $accountant;

    private User $agent;

    private User $receiver;

    private Treasury $treasury;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleAndPermissionSeeder::class);
        $this->manager = $this->userWithRole('مدير');
        $this->accountant = $this->userWithRole('محاسب');
        $this->agent = $this->userWithRole('مندوب');
        $this->receiver = $this->userWithRole('مندوب');
        $this->treasury = Treasury::create(['name' => 'خزينة الاختبار', 'balance' => 10000]);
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
            'treasury_id' => $this->treasury->id,
            'agent_id' => $this->agent->id,
            'accountant_id' => $this->accountant->id,
            'initiated_by' => 'agent',
            'amount' => 1000,
            'status' => 'active',
        ])->fresh();
    }

    private function assertBalance(string $expected): void
    {
        $this->assertSame($expected, (string) $this->treasury->fresh()->balance);
    }

    private function assertRefused(callable $action): void
    {
        try {
            $action();
        } catch (\Exception) {
            $this->addToAssertionCount(1);

            return;
        }
        $this->fail('The second action must be refused.');
    }

    // ── approving and rejecting a custody request ─────────────────────────────

    public function test_a_custody_request_is_paid_out_once(): void
    {
        $custody = $this->custody(['treasury_id' => null, 'status' => 'pending']);
        $this->be($this->manager);
        $url = "/api/v1/custodies/{$custody->id}/accept";

        $this->postJson($url, ['treasury_id' => $this->treasury->id])->assertOk();
        $this->assertBalance('9000.00');

        // the second approval names the money split, as the page of an already linked custody does
        $this->postJson($url, ['treasury_amounts' => [$this->treasury->id => 1000]])->assertStatus(422);
        $this->assertBalance('9000.00');
        $this->assertSame('active', $custody->fresh()->status);
    }

    public function test_two_approvals_at_the_same_time_pay_out_once(): void
    {
        $custody = $this->custody(['treasury_id' => null, 'status' => 'pending']);
        $stale = Custody::find($custody->id);
        $this->be($this->manager);
        $service = app(TreasuryService::class);

        $service->acceptPersonalCustodyFromTreasury($custody, $this->treasury->fresh());
        $this->assertRefused(fn () => $service->acceptPersonalCustodyFromTreasury($stale, $this->treasury->fresh()));

        $this->assertBalance('9000.00');
        $this->assertSame(1, TreasuryTransaction::where('custody_id', $custody->id)->count());
    }

    public function test_an_active_custody_cannot_be_rejected(): void
    {
        $custody = $this->custody(['spent' => 200]);
        $this->be($this->manager);

        $this->postJson("/api/v1/custodies/{$custody->id}/reject", ['reason' => 'متأخر'])->assertStatus(422);

        $custody->refresh();
        $this->assertSame('active', $custody->status);
        $this->assertSame('1000.00', (string) $custody->amount);
    }

    public function test_a_pending_custody_is_still_rejected_as_before(): void
    {
        $custody = $this->custody(['treasury_id' => null, 'status' => 'pending']);
        $this->be($this->manager);

        $this->postJson("/api/v1/custodies/{$custody->id}/reject", ['reason' => 'لا يلزم'])->assertOk();
        $this->assertSame('rejected', $custody->fresh()->status);
    }

    public function test_a_custody_split_over_treasuries_is_not_deducted_again_on_receipt(): void
    {
        $second = Treasury::create(['name' => 'الثانية', 'balance' => 5000]);
        $custody = $this->custody(['status' => 'pending']);
        $this->be($this->manager);
        $this->postJson("/api/v1/custodies/{$custody->id}/accept", [
            'treasury_amounts' => [$this->treasury->id => 600, $second->id => 400],
        ])->assertOk();
        $this->assertBalance('9400.00');

        $this->be($this->agent);
        $this->postJson("/api/v1/custodies/{$custody->id}/receive")->assertOk();

        $this->assertSame('active', $custody->fresh()->status);
        $this->assertBalance('9400.00');
        $this->assertSame('4600.00', (string) $second->fresh()->balance);
        $this->assertEquals(1000, TreasuryTransaction::where('custody_id', $custody->id)->where('type', 'custody_out')->sum('amount'));
    }

    public function test_an_accepted_custody_not_paid_yet_is_deducted_on_receipt(): void
    {
        $custody = $this->custody(['status' => 'accepted']);
        $stale = Custody::find($custody->id);
        $service = app(TreasuryService::class);
        $this->be($this->agent);

        $service->receiveCustody($custody);
        $this->assertBalance('9000.00');
        $this->assertRefused(fn () => $service->receiveCustody($stale));
        $this->assertBalance('9000.00');
    }

    public function test_the_agent_cannot_reject_a_custody_already_accepted_in_another_tab(): void
    {
        $custody = $this->custody(['status' => 'pending', 'initiated_by' => 'accountant']);
        $stale = Custody::find($custody->id);
        $this->be($this->agent);
        $service = app(TreasuryService::class);

        $service->agentAcceptCustodyFromTreasury($custody, $this->treasury->fresh());
        $this->assertRefused(fn () => $service->agentRejectCustody($stale));

        $this->assertSame('active', $custody->fresh()->status);
        $this->assertSame('1000.00', (string) $custody->fresh()->amount);
    }

    // ── cancelling ────────────────────────────────────────────────────────────

    public function test_a_pending_custody_can_be_cancelled_and_its_notice_goes(): void
    {
        $this->be($this->accountant);
        $custody = app(TreasuryService::class)->createCustody($this->treasury->id, $this->agent->id, $this->accountant->id, 500);
        $kept = Notification::create(['user_id' => $this->agent->id, 'title' => 'آخر', 'message' => 'آخر', 'type' => 'info', 'related_id' => $custody->id + 1, 'related_type' => 'custody']);
        $this->assertSame(2, Notification::where('user_id', $this->agent->id)->count());

        $this->postJson("/api/v1/custodies/{$custody->id}/cancel", ['cancel_reason' => 'خطأ في الإدخال'])->assertOk();

        $this->assertSame('cancelled', $custody->fresh()->status);
        $this->assertSame([$kept->id], Notification::where('user_id', $this->agent->id)->pluck('id')->all());
        $this->assertBalance('10000.00');
    }

    // ── returns ───────────────────────────────────────────────────────────────

    private function returnRequest(Custody $custody, float $amount): CustodyReturnRequest
    {
        return CustodyReturnRequest::create([
            'custody_id' => $custody->id,
            'requested_by' => $this->agent->id,
            'amount' => $amount,
            'reason' => 'رد',
            'status' => 'pending',
        ]);
    }

    public function test_a_return_request_never_returns_more_than_the_custody_holds(): void
    {
        $custody = $this->custody(['initiated_by' => 'accountant']);
        $first = $this->returnRequest($custody, 800);
        $second = $this->returnRequest($custody, 800);
        $this->be($this->accountant);
        $approve = fn (CustodyReturnRequest $r) => $this->postJson(
            "/api/v1/custody-return-requests/{$r->id}/approve-with-treasury",
            ['treasury_id' => $this->treasury->id],
        );

        $approve($first)->assertOk();
        $this->assertBalance('10800.00');
        $approve($second)->assertStatus(422);

        $this->assertBalance('10800.00');
        $this->assertSame('800.00', (string) $custody->fresh()->returned);
        $this->assertSame('pending', $second->fresh()->status);
    }

    public function test_the_owner_approves_a_return_request_and_the_requester_gets_a_link(): void
    {
        $custody = $this->custody();
        $request = $this->returnRequest($custody, 300);
        $request->update(['requested_by' => $this->accountant->id]);
        $this->be($this->agent);

        $this->postJson("/api/v1/custody-return-requests/{$request->id}/approve")->assertOk();

        $this->assertBalance('10300.00');
        $notice = Notification::where('user_id', $this->accountant->id)->where('title', 'موافقة على طلب الرد')->firstOrFail();
        $this->assertSame('custody', $notice->related_type);
        $this->assertSame($custody->id, (int) $notice->related_id);
    }

    public function test_the_same_pending_return_is_banked_once(): void
    {
        $custody = $this->custody(['pending_return' => 400]);
        $this->be($this->accountant);
        $service = app(TreasuryService::class);

        $service->approveCustodyReturn($custody, $this->treasury->id);
        $this->assertBalance('10400.00');
        $count = TreasuryTransaction::count();
        $this->assertRefused(fn () => $service->approveCustodyReturn($custody, $this->treasury->id));

        $this->assertSame($count, TreasuryTransaction::count());
        $this->assertBalance('10400.00');
    }

    public function test_two_return_requests_at_once_do_not_exceed_the_remaining_balance(): void
    {
        $custody = $this->custody();
        $stale = Custody::find($custody->id);
        $service = app(TreasuryService::class);

        $service->requestReturnCustody($custody, 700);
        $this->assertRefused(fn () => $service->requestReturnCustody($stale, 700));

        $this->assertSame('700.00', (string) $custody->fresh()->pending_return);
    }

    // ── transfers ─────────────────────────────────────────────────────────────

    public function test_a_transfer_is_decided_once(): void
    {
        $custody = $this->custody();
        $service = app(CustodyTransferService::class);
        $this->be($this->agent);
        $transfer = $service->createTransferRequest($this->agent->id, $this->receiver->id, $custody->id, 300);
        $stale = CustodyTransfer::find($transfer->id);

        $service->approveTransfer(CustodyTransfer::find($transfer->id), $this->receiver->id);
        $this->assertRefused(fn () => $service->approveTransfer($stale, $this->receiver->id));
        $this->assertRefused(fn () => $service->rejectTransfer($stale, $this->receiver->id, 'متأخر'));

        $this->assertSame('approved', $transfer->fresh()->status);
        $this->assertSame('300.00', (string) $custody->fresh()->transferred_out);
        $this->assertEquals(300, Custody::where('agent_id', $this->receiver->id)->sum('amount'));
    }

    // ── recovery ──────────────────────────────────────────────────────────────

    public function test_a_recovery_without_a_custody_opens_a_new_one(): void
    {
        $this->be($this->agent);

        $this->postJson('/api/v1/custodies/add-recovery', ['amount' => 250, 'description' => 'مرتجع مشتريات'])->assertOk();

        $custody = Custody::where('agent_id', $this->agent->id)->sole();
        $this->assertSame('active', $custody->status);
        $this->assertSame('250.00', (string) $custody->amount);
        $this->assertStringContainsString('مرتجع مشتريات', (string) $custody->notes);
        $this->assertBalance('10000.00');
    }

    // ── purchase requests ─────────────────────────────────────────────────────

    private function purchase(): PurchaseRequest
    {
        return PurchaseRequest::create([
            'requested_by' => $this->accountant->id,
            'title' => 'أدوات مكتبية',
            'estimated_cost' => 500,
            'status' => 'pending',
        ]);
    }

    /** @return array<string, mixed> */
    private function approvalOf(PurchaseRequest $purchase): array
    {
        $category = ExpenseCategory::create(['name' => 'توجيه', 'code' => 'T-' . $purchase->id, 'is_active' => true]);

        return [
            'treasury_id' => $this->treasury->id,
            'expense_category_id' => $category->id,
            'treasury_amounts' => [$this->treasury->id => 500],
        ];
    }

    public function test_a_purchase_request_is_paid_once_and_then_only_purchased(): void
    {
        $purchase = $this->purchase();
        $body = $this->approvalOf($purchase);
        $url = "/api/v1/purchase-requests/{$purchase->id}";
        $this->be($this->manager);

        $this->postJson("{$url}/purchased")->assertStatus(422); // not approved yet
        $this->postJson("{$url}/approve", $body)->assertOk();
        $this->assertBalance('9500.00');

        $this->postJson("{$url}/approve", $body)->assertStatus(422);
        $this->postJson("{$url}/reject", ['rejection_reason' => 'متأخر'])->assertStatus(422);
        $this->assertBalance('9500.00');
        $this->assertSame('approved', $purchase->fresh()->status);

        $this->postJson("{$url}/purchased", ['actual_cost' => 480])->assertOk();
        $this->assertSame('purchased', $purchase->fresh()->status);
    }

    // ── expenses ──────────────────────────────────────────────────────────────

    private function expense(Custody $custody, float $amount): Expense
    {
        return app(TreasuryService::class)->recordExpenseWithItems($custody->id, $this->agent->id, $amount, null, null, 'مصروف', null);
    }

    public function test_a_deleted_expense_gives_its_money_back_once(): void
    {
        $custody = $this->custody();
        $expense = $this->expense($custody, 300);
        $this->expense($custody, 200);
        $stale = Expense::find($expense->id);
        $service = app(TreasuryService::class);

        $service->deleteExpense($expense, $this->manager->id);
        $this->assertSame('200.00', (string) $custody->fresh()->spent);
        $this->assertRefused(fn () => $service->deleteExpense($stale, $this->manager->id));

        $this->assertSame('200.00', (string) $custody->fresh()->spent);
    }

    public function test_an_edit_request_is_decided_once(): void
    {
        $custody = $this->custody();
        $expense = $this->expense($custody, 300);
        $edit = ExpenseEditRequest::create([
            'expense_id' => $expense->id,
            'requested_by' => $this->agent->id,
            'original_data' => ['amount' => '300.00'],
            'requested_changes' => ['amount' => 350],
            'status' => 'pending',
        ]);
        $stale = ExpenseEditRequest::with('expense')->find($edit->id);
        $service = app(ExpenseEditRequestService::class);

        $service->approveEdit(ExpenseEditRequest::find($edit->id), $this->manager);
        $this->assertSame('350.00', (string) $custody->fresh()->spent);
        $this->assertRefused(fn () => $service->approveEdit($stale, $this->accountant));
        $this->assertRefused(fn () => $service->rejectEdit($stale, $this->accountant, 'متأخر'));

        $this->assertSame('350.00', (string) $custody->fresh()->spent);
        $this->assertSame('approved', $edit->fresh()->status);
    }

    public function test_a_quick_expense_answers_field_errors_and_needs_no_items(): void
    {
        $custody = $this->custody();
        $this->be($this->agent);
        $body = ['custody_id' => $custody->id, 'expense_date' => '2026-12-01', 'amount' => 50, 'description' => 'سريع', 'is_quick_expense' => true];

        $this->postJson('/api/v1/expenses/quick-store', ['amount' => 0] + $body)
            ->assertStatus(422)->assertJsonValidationErrors('amount');
        $this->postJson('/api/v1/expenses/quick-store', $body)->assertOk();
        $this->postJson('/api/v1/expenses/quick-store', ['line_items' => 'ورق وأقلام'] + $body)->assertOk();

        $this->assertSame(['raw_text' => 'ورق وأقلام'], Expense::latest('id')->first()->line_items);
        $this->assertSame('100.00', (string) $custody->fresh()->spent);
    }

    // ── amount edits move the treasury ────────────────────────────────────────

    private function assertReconciled(): void
    {
        $this->be($this->manager);
        $this->getJson('/api/v1/reports/reconciliation')->assertOk()->assertJsonPath('data.totals.is_reconciled', true);
    }

    /** the setUp balance, as a donation the reconciliation can count */
    private function bankOpeningBalance(): void
    {
        $this->treasury->update(['balance' => 0]);
        app(TreasuryService::class)->addDonation($this->treasury->id, 10000, 'company', 'رصيد', $this->manager->id);
    }

    public function test_editing_a_paid_custody_moves_the_difference_in_its_treasury(): void
    {
        $this->bankOpeningBalance();
        $custody = $this->custody(['treasury_id' => null, 'status' => 'pending']);
        $this->be($this->manager);
        app(TreasuryService::class)->acceptPersonalCustodyFromTreasury($custody, $this->treasury->fresh());
        $edit = fn (float $amount) => $this->postJson("/api/v1/custodies/{$custody->id}/update", ['amount' => $amount, 'notes' => 'تعديل']);

        $edit(1500)->assertOk();
        $this->assertBalance('8500.00');
        $edit(700)->assertOk();
        $this->assertBalance('9300.00');
        $edit(700)->assertOk(); // notes only
        $this->assertBalance('9300.00');
        $edit(50000)->assertStatus(422); // more than the treasury holds
        $this->expense($custody, 600);
        $edit(500)->assertStatus(422); // less than already spent
        $this->assertSame('700.00', (string) $custody->fresh()->amount);
        $this->assertBalance('9300.00');

        $edit(600)->assertOk();
        $this->assertSame('closed', $custody->fresh()->status);
        $edit(800)->assertOk();
        $this->assertSame('active', $custody->fresh()->status);
        $this->assertBalance('9200.00');
        $this->assertReconciled();
    }

    public function test_a_cut_goes_back_to_the_treasuries_that_paid(): void
    {
        $this->bankOpeningBalance();
        $second = Treasury::create(['name' => 'الثانية', 'balance' => 0]);
        app(TreasuryService::class)->addDonation($second->id, 5000, 'company', 'رصيد', $this->manager->id);
        $custody = $this->custody(['status' => 'pending']);
        $this->be($this->manager);
        $this->postJson("/api/v1/custodies/{$custody->id}/accept", ['treasury_amounts' => [$this->treasury->id => 600, $second->id => 400]])->assertOk();

        $this->postJson("/api/v1/custodies/{$custody->id}/update", ['amount' => 300])->assertOk();

        $this->assertBalance('9700.00');
        $this->assertSame('5000.00', (string) $second->fresh()->balance);
        $this->assertReconciled();
    }

    public function test_editing_a_pending_custody_moves_no_money(): void
    {
        $custody = $this->custody(['status' => 'pending', 'initiated_by' => 'accountant']);
        $this->be($this->manager);

        $this->postJson("/api/v1/custodies/{$custody->id}/update", ['amount' => 400])->assertOk();

        $this->assertSame('400.00', (string) $custody->fresh()->amount);
        $this->assertBalance('10000.00');
    }

    public function test_editing_a_treasury_expense_moves_the_difference_in_the_treasury(): void
    {
        $this->bankOpeningBalance();
        $service = app(TreasuryService::class);
        $category = ExpenseCategory::create(['name' => 'توجيه', 'code' => 'T-E', 'is_active' => true]);
        $expense = $service->recordDirectExpenseFromTreasury($this->treasury->id, $this->accountant->id, 100, $category->id, null, 'مباشر', null);
        $this->assertBalance('9900.00');
        $this->be($this->manager);
        $edit = fn (float $amount) => $this->postJson("/api/v1/expenses/{$expense->id}/update", [
            'expense_category_id' => $category->id, 'expense_type' => 'general', 'amount' => $amount, 'description' => 'مباشر', 'expense_date' => '2026-12-01',
        ]);

        $edit(250)->assertOk();
        $this->assertBalance('9750.00');
        $edit(90000)->assertStatus(422);
        $this->assertBalance('9750.00');

        // the same rule through an approved edit request
        $request = ExpenseEditRequest::create([
            'expense_id' => $expense->id, 'requested_by' => $this->accountant->id,
            'original_data' => ['amount' => '250.00'], 'requested_changes' => ['amount' => 80], 'status' => 'pending',
        ]);
        app(ExpenseEditRequestService::class)->approveEdit($request, $this->manager);
        $this->assertBalance('9920.00');
        $this->assertReconciled();

        $service->deleteExpense($expense->fresh(), $this->manager->id);
        $this->assertBalance('10000.00');
    }

    public function test_dashboard_income_is_donations_not_transfers(): void
    {
        foreach (['donation' => 500, 'custody_transfer_in' => 70, 'transfer_in' => 30] as $type => $amount) {
            TreasuryTransaction::create(['treasury_id' => $this->treasury->id, 'type' => $type, 'amount' => $amount, 'description' => $type, 'user_id' => $this->manager->id, 'transaction_date' => now()]);
        }
        $this->be($this->manager);

        $this->getJson('/api/v1/dashboard/performance')->assertOk()->assertJsonPath('data.kpis.income.value', '500.00');
        $this->assertSame('500.00', $this->getJson('/api/v1/dashboard/money-flow')->json('data.income_vs_expenses.5.income'));
    }

    public function test_a_transfer_between_treasuries_reads_the_live_balance(): void
    {
        $second = Treasury::create(['name' => 'الثانية', 'balance' => 0]);
        $service = app(TreasuryService::class);

        $service->transferBetweenTreasuries($this->treasury->id, $second->id, 7000, 'نقل', $this->manager->id);
        $this->assertRefused(fn () => $service->transferBetweenTreasuries($this->treasury->id, $second->id, 7000, 'نقل', $this->manager->id));

        $this->assertBalance('3000.00');
        $this->assertSame('7000.00', (string) $second->fresh()->balance);
    }
}
