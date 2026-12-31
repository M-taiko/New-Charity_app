<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\TreasuryController;
use App\Http\Controllers\CustodyController;
use App\Http\Controllers\CustodyTransferController;
use App\Http\Controllers\CustodyMovementController;
use App\Http\Controllers\CustodyReturnRequestController;
use App\Http\Controllers\ExpenseController;
use App\Http\Controllers\ExpenseItemController;
use App\Http\Controllers\SocialCaseController;
use App\Http\Controllers\UserController;
use App\Http\Controllers\SettingsController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\ExpenseEditRequestController;
use App\Http\Controllers\TaskController;
use App\Http\Controllers\ActivityLogController;
use App\Http\Controllers\BroadcastController;
use App\Http\Controllers\ChatController;
use App\Http\Controllers\ChatPollController;
use App\Http\Controllers\HrController;
use App\Http\Controllers\PurchaseRequestController;
use App\Http\Controllers\MaintenanceRequestController;
use App\Http\Controllers\SupplierController;
use App\Http\Controllers\SalaryController;
use App\Http\Controllers\WebManifestController;

// The installable app's manifest: public, and outside the session (the browser fetches it on its own)
Route::get('/manifest.webmanifest', WebManifestController::class)->withoutMiddleware('web')->name('manifest');

Route::get('/', function () {
    if (auth()->check()) {
        return redirect('/dashboard');
    }
    return view('welcome');
});

    Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('/dashboard', [DashboardController::class, 'index'])->name('dashboard');

    // T33: أرقام التوجيه المشتركة (لوحة المعلومات + التقارير)
    Route::get('/api/directional-stats', [DashboardController::class, 'directionalStats'])->name('api.directional-stats');

    // Treasury management (multiple treasuries)
    Route::resource('treasury', TreasuryController::class); // Full CRUD
    Route::post('/treasury/{treasury}/add-donation', [TreasuryController::class, 'addDonation'])->name('treasury.add-donation');
    Route::get('/treasury/transfer/form', [TreasuryController::class, 'transfer'])->name('treasury.transfer');
    Route::post('/treasury/perform-transfer', [TreasuryController::class, 'performTransfer'])->name('treasury.perform-transfer');
    Route::resource('custodies', CustodyController::class);
    Route::post('/custodies/{custody}/accept', [CustodyController::class, 'accept'])->name('custodies.accept');
    Route::post('/custodies/{custody}/receive', [CustodyController::class, 'receive'])->name('custodies.receive');
    Route::post('/custodies/{custody}/reject', [CustodyController::class, 'reject'])->name('custodies.reject');
    Route::post('/custodies/{custody}/return', [CustodyController::class, 'return'])->name('custodies.return');
    Route::post('/custodies/{custody}/approve-return', [CustodyController::class, 'approveReturn'])->name('custodies.approveReturn');
    Route::post('/custodies/{custody}/direct-return', [CustodyController::class, 'directReturn'])->name('custodies.directReturn');
    Route::post('/custodies/request-return', [CustodyController::class, 'requestReturnTreasury'])->name('custodies.requestReturn');
    Route::post('/custody-return-requests/{returnRequest}/approve-with-treasury', [CustodyController::class, 'approveReturnRequestWithTreasury'])->name('custodies.approveReturnWithTreasury');
    Route::post('/custodies/add-recovery', [CustodyController::class, 'addRecovery'])->name('custodies.addRecovery');
    Route::post('/custodies/{custody}/external-donation', [CustodyController::class, 'addExternalDonation'])->name('custodies.external-donation');
    Route::post('/custodies/{custody}/agent-accept', [CustodyController::class, 'agentAccept'])->name('custodies.agent-accept');
    Route::post('/custodies/{custody}/agent-reject', [CustodyController::class, 'agentReject'])->name('custodies.agent-reject');
    Route::post('/custodies/{custody}/cancel', [CustodyController::class, 'cancel'])->name('custodies.cancel');
    Route::get('/agent/transactions', [CustodyController::class, 'agentTransactions'])->name('agent.transactions');
    Route::get('/api/agent/transactions', [CustodyController::class, 'agentTransactionsData'])->name('api.agent.transactions');
    Route::get('/api/agent/returned', [CustodyController::class, 'agentReturnedData'])->name('api.agent.returned');
    Route::post('/custody-return-requests/{returnRequest}/approve', [CustodyController::class, 'approveReturnRequest'])->name('custody-return-requests.approve');
    Route::post('/custody-return-requests/{returnRequest}/reject', [CustodyController::class, 'rejectReturnRequest'])->name('custody-return-requests.reject');
    Route::get('/custody-return-requests', [CustodyReturnRequestController::class, 'index'])->name('custody-return-requests.index');
    Route::post('/custody-transfers/{custodyTransfer}/approve', [CustodyTransferController::class, 'approve'])->name('custody-transfers.approve');
    Route::post('/custody-transfers/{custodyTransfer}/reject', [CustodyTransferController::class, 'reject'])->name('custody-transfers.reject');
    Route::post('/custody-transfers/{custodyTransfer}/cancel', [CustodyTransferController::class, 'cancel'])->name('custody-transfers.cancel');
    Route::get('/agent/my-custodies', [CustodyController::class, 'myCustodies'])->name('agent.my-custodies');
    // T28: استلام خارجي ذاتي متاح لكل مستخدم مسجل أياً كان دوره (المتحكم لا يفرض دوراً)
    Route::post('/my-external-receipt', [CustodyController::class, 'storeExternalReceipt'])->name('external-receipt.store');
    Route::get('/accountant/all-custodies', [CustodyController::class, 'allCustodies'])->name('accountant.all-custodies');

    Route::resource('expenses', ExpenseController::class);
    Route::get('/my-expenses', [ExpenseController::class, 'agentExpenses'])->name('expenses.agent');
    Route::get('/api/agent-expenses', [ExpenseController::class, 'agentExpensesData'])->name('api.agent-expenses.data');
    Route::post('/expenses/quick-store', [ExpenseController::class, 'quickStore'])->name('expenses.quick-store');
    Route::get('/expenses/{expense}/download-attachment', [ExpenseController::class, 'downloadAttachment'])->name('expenses.download-attachment');
    Route::post('/expenses/{expense}/mark-reviewed', [ExpenseController::class, 'markReviewed'])->name('expenses.mark-reviewed');
    Route::post('/expenses/{expense}/unreview', [ExpenseController::class, 'unreview'])->name('expenses.unreview');

    // طلبات تعديل المصروفات
    Route::get('/expenses/{expense}/edit-request', [ExpenseEditRequestController::class, 'create'])->name('expense-edit-requests.create');
    Route::post('/expenses/{expense}/edit-request', [ExpenseEditRequestController::class, 'store'])->name('expense-edit-requests.store');
    Route::get('/expense-edit-requests', [ExpenseEditRequestController::class, 'index'])->name('expense-edit-requests.index');
    Route::get('/api/expense-edit-requests', [ExpenseEditRequestController::class, 'index'])->name('api.expense-edit-requests.data');
    Route::get('/expense-edit-requests/{editRequest}', [ExpenseEditRequestController::class, 'show'])->name('expense-edit-requests.show');
    Route::post('/expense-edit-requests/{editRequest}/approve', [ExpenseEditRequestController::class, 'approve'])->name('expense-edit-requests.approve');
    Route::post('/expense-edit-requests/{editRequest}/reject', [ExpenseEditRequestController::class, 'reject'])->name('expense-edit-requests.reject');

    // Expense Items Management
    Route::resource('expense-items', ExpenseItemController::class);
    Route::get('/api/expense-items', [ExpenseItemController::class, 'data'])->name('expense-items.data');
    Route::post('/expense-items/{expenseItem}/toggle-status', [ExpenseItemController::class, 'toggleStatus'])->name('expense-items.toggle-status');

    // Custody Transfers
    Route::resource('custody-transfers', CustodyTransferController::class)->only(['index', 'create', 'store', 'show']);
    Route::post('/custody-transfers/{custodyTransfer}/approve', [CustodyTransferController::class, 'approve'])->name('custody-transfers.approve');
    Route::post('/custody-transfers/{custodyTransfer}/reject', [CustodyTransferController::class, 'reject'])->name('custody-transfers.reject');
    Route::post('/custody-transfers/{custodyTransfer}/cancel', [CustodyTransferController::class, 'cancel'])->name('custody-transfers.cancel');
    Route::get('/api/custody-transfers/sent', [CustodyTransferController::class, 'sentTransfersData'])->name('api.custody-transfers.sent');
    Route::get('/api/custody-transfers/received', [CustodyTransferController::class, 'receivedTransfersData'])->name('api.custody-transfers.received');
    Route::get('/api/custody-transfers/all', [CustodyTransferController::class, 'allTransfersData'])->name('api.custody-transfers.all');
    Route::get('/api/agent/transfers', [CustodyTransferController::class, 'agentTransfersData'])->name('api.agent.transfers');

    // Custody Movements Ledger (read-only)
    Route::get('/custody-movements', [CustodyMovementController::class, 'index'])->name('custody-movements.index');
    Route::get('/api/custody-movements', [CustodyMovementController::class, 'data'])->name('api.custody-movements.data');

    Route::resource('social-cases', SocialCaseController::class)->names('social_cases');
    Route::post('/social-cases/{socialCase}/approve', [SocialCaseController::class, 'approve'])->name('social_cases.approve');
    Route::post('/social-cases/{socialCase}/reject', [SocialCaseController::class, 'reject'])->name('social_cases.reject');
    Route::post('/social-cases/{socialCase}/toggle-active', [SocialCaseController::class, 'toggleActive'])->name('social_cases.toggleActive');
    Route::get('/my-cases', [SocialCaseController::class, 'researcherCases'])->name('social_cases.researcher');
    Route::get('/api/social-cases/{socialCase}/family-members', [SocialCaseController::class, 'getFamilyMembers'])->name('api.social-cases.family-members');

    Route::resource('users', UserController::class);
    Route::post('/users/{user}/assign-roles', [UserController::class, 'assignRoles'])->name('users.assignRoles');

    Route::get('/settings', [SettingsController::class, 'index'])->name('settings.index');
    Route::post('/settings', [SettingsController::class, 'update'])->name('settings.update');

    Route::get('/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::post('/profile/name', [ProfileController::class, 'updateName'])->name('profile.update-name');
    Route::post('/profile/password', [ProfileController::class, 'updatePassword'])->name('profile.update-password');
    Route::post('/profile/picture', [ProfileController::class, 'updateProfilePicture'])->name('profile.update-picture');

    Route::get('/reports', [ReportController::class, 'dashboard'])->name('reports.dashboard');
    Route::get('/reports/governorates', [ReportController::class, 'governoratesReport'])->name('reports.governorates');
    Route::get('/analytics/researchers', [ReportController::class, 'researcherStats'])->name('analytics.researcher');
    Route::get('/reports/social-case-expenses', [ReportController::class, 'socialCaseExpensesReport'])->name('reports.social-case-expenses');
    Route::get('/reports/agents-balance', [ReportController::class, 'agentsBalanceReport'])->name('reports.agents-balance');
    Route::get('/reports/expense-items', [ReportController::class, 'expenseItemsReport'])->name('reports.expense-items');
    Route::get('/reports/categories-analytics', [ReportController::class, 'expenseCategoriesAnalytics'])->name('reports.categories-analytics');
    Route::get('/reports/reconciliation', [ReportController::class, 'reconciliation'])->name('reports.reconciliation');

    // Expense Category Hierarchy API
    Route::get('/api/expense-categories/roots', [ExpenseItemController::class, 'categoryRoots'])->name('api.expense-categories.roots');
    Route::get('/api/expense-categories/{category}/children', [ExpenseItemController::class, 'categoryChildren'])->name('api.expense-categories.children');
    Route::get('/api/expense-categories/{category}/items', [ExpenseItemController::class, 'categoryItems'])->name('api.expense-categories.items');
    Route::get('/api/expense-categories/{category}/ancestors', [ExpenseItemController::class, 'categoryAncestors'])->name('api.expense-categories.ancestors');
    Route::post('/expense-categories', [ExpenseItemController::class, 'storeCategory'])->name('expense-categories.store');
    Route::delete('/expense-categories/{expenseCategory}', [ExpenseItemController::class, 'destroyCategory'])->name('expense-categories.destroy');

    // DataTables APIs
    Route::get('/api/treasury/{treasury}/transactions', [TreasuryController::class, 'transactionsData'])->name('api.treasury.transactions');
    Route::get('/api/custodies/data', [CustodyController::class, 'tableData'])->name('api.custodies.data');
    Route::get('/api/user-custodies', [CustodyController::class, 'userCustodiesApi'])->name('api.user-custodies');
    Route::get('/api/expenses', [ExpenseController::class, 'tableData'])->name('api.expenses.data');
    Route::get('/api/category-item-expenses', [ReportController::class, 'categoryItemExpenses'])->name('api.category-item-expenses');
    Route::get('/api/social-cases', [SocialCaseController::class, 'tableData'])->name('api.social_cases.data');
    Route::get('/api/users', [UserController::class, 'tableData'])->name('api.users.data');

    // Tasks
    Route::resource('tasks', TaskController::class)->only(['index', 'create', 'store', 'show', 'destroy']);
    Route::post('/tasks/{task}/comment', [TaskController::class, 'addComment'])->name('tasks.comment');
    Route::post('/tasks/{task}/status', [TaskController::class, 'updateStatus'])->name('tasks.status');
    Route::post('/tasks/{task}/delegate', [TaskController::class, 'delegate'])->name('tasks.delegate');

    // ── Procurement ──────────────────────────────────────────────────────────
    Route::resource('purchase-requests', PurchaseRequestController::class)->except(['edit', 'update']);
    Route::post('/purchase-requests/{purchaseRequest}/approve',  [PurchaseRequestController::class, 'approve'])->name('purchase-requests.approve');
    Route::post('/purchase-requests/{purchaseRequest}/reject',   [PurchaseRequestController::class, 'reject'])->name('purchase-requests.reject');
    Route::post('/purchase-requests/{purchaseRequest}/purchased',[PurchaseRequestController::class, 'markPurchased'])->name('purchase-requests.purchased');
    Route::get('/api/purchase-requests', [PurchaseRequestController::class, 'tableData'])->name('api.purchase-requests.data');

    Route::resource('maintenance-requests', MaintenanceRequestController::class)->except(['edit', 'update']);
    Route::post('/maintenance-requests/{maintenanceRequest}/assign',  [MaintenanceRequestController::class, 'assign'])->name('maintenance-requests.assign');
    Route::post('/maintenance-requests/{maintenanceRequest}/resolve', [MaintenanceRequestController::class, 'resolve'])->name('maintenance-requests.resolve');
    Route::post('/maintenance-requests/{maintenanceRequest}/reject',  [MaintenanceRequestController::class, 'reject'])->name('maintenance-requests.reject');

    Route::resource('suppliers', SupplierController::class)->only(['index', 'store', 'update', 'destroy']);
    // ─────────────────────────────────────────────────────────────────────────

    // Group Chat
    Route::get('/chat', [ChatController::class, 'index'])->name('chat.index');
    Route::post('/chat', [ChatController::class, 'store'])->name('chat.store');
    Route::get('/api/chat/poll', [ChatController::class, 'poll'])->name('api.chat.poll');
    Route::delete('/chat/{chatMessage}', [ChatController::class, 'destroy'])->name('chat.destroy');

    // Chat Polls
    Route::post('/api/chat-polls', [ChatPollController::class, 'store'])->name('api.chat-polls.store');
    Route::post('/api/chat-polls/{poll}/vote', [ChatPollController::class, 'vote'])->name('api.chat-polls.vote');
    Route::get('/api/chat-polls/{poll}', [ChatPollController::class, 'show'])->name('api.chat-polls.show');
    Route::post('/api/chat-polls/{poll}/close', [ChatPollController::class, 'close'])->name('api.chat-polls.close');

    // Activity Log
    Route::get('/activity-logs', [ActivityLogController::class, 'index'])->name('activity-logs.index');
    Route::get('/my-activity', [ActivityLogController::class, 'myActivity'])->name('my-activity.index');

    // HR Module
    Route::prefix('/hr')->name('hr.')->group(function () {
        Route::get('/dashboard', [HrController::class, 'dashboard'])->name('dashboard');

        // Employees
        Route::resource('/employees', HrController::class)->only(['index', 'create', 'store', 'edit', 'update']);

        // Attendance
        Route::get('/attendance', [HrController::class, 'attendanceIndex'])->name('attendance.index');
        Route::post('/attendance', [HrController::class, 'attendanceStore'])->name('attendance.store');

        // KPI
        Route::get('/kpi', [HrController::class, 'kpiIndex'])->name('kpi.index');
        Route::post('/kpi', [HrController::class, 'kpiStore'])->name('kpi.store');

        // Salaries
        Route::get('/salaries', [SalaryController::class, 'index'])->name('salaries.index');
        Route::post('/salaries/calculate', [SalaryController::class, 'calculate'])->name('salaries.calculate');
        Route::get('/salaries/{salary}', [SalaryController::class, 'show'])->name('salaries.show');
        Route::get('/salaries/{salary}/edit', [SalaryController::class, 'edit'])->name('salaries.edit');
        Route::put('/salaries/{salary}', [SalaryController::class, 'update'])->name('salaries.update');
        Route::post('/salaries/{salary}/allowance', [SalaryController::class, 'addAllowance'])->name('salaries.allowance');
        Route::post('/salaries/{salary}/approve', [SalaryController::class, 'approve'])->name('salaries.approve');
        Route::post('/salaries/{salary}/record-expense', [SalaryController::class, 'recordExpense'])->name('salaries.record-expense');
        Route::get('/employees/{employee}/salary-history', [SalaryController::class, 'employeeHistory'])->name('salaries.history');
        Route::get('/salaries-report/export', [SalaryController::class, 'exportReport'])->name('salaries.export');
        Route::get('/api/salaries', [SalaryController::class, 'tableData'])->name('salaries.data');
    });

    // Broadcasts (urgent messages)
    Route::get('/broadcasts', [BroadcastController::class, 'index'])->name('broadcasts.index');
    Route::post('/broadcasts', [BroadcastController::class, 'store'])->name('broadcasts.store');
    Route::post('/broadcasts/{broadcast}/deactivate', [BroadcastController::class, 'deactivate'])->name('broadcasts.deactivate');
    Route::post('/broadcasts/{broadcast}/reactivate', [BroadcastController::class, 'reactivate'])->name('broadcasts.reactivate');
    Route::post('/broadcasts/dismiss', [BroadcastController::class, 'dismiss'])->name('broadcasts.dismiss');

    // Notification Routes
    Route::get('/notifications', [NotificationController::class, 'index'])->name('notifications.index');
    Route::get('/api/notifications/poll', [NotificationController::class, 'poll'])->name('api.notifications.poll');
    Route::post('/notifications/mark-all-read', [NotificationController::class, 'markAllRead'])->name('notifications.mark-all-read');
    Route::match(['get', 'post'], '/notifications/{notification}/read', [NotificationController::class, 'markAsRead'])->name('notifications.read');
});

require __DIR__.'/auth.php';

// ── The new SPA (plan section 8): served as static files from public/app ──
// Blade stays the default during migration; /app hosts the new interface.
// Guarded: `php artisan test` includes this file twice in one process.
if (!function_exists('spa_file')) {
    function spa_file(string $file): \Symfony\Component\HttpFoundation\Response
    {
        $file = ltrim($file, '/');
        $root = realpath(public_path('app'));
        abort_if($root === false, 404);
        $full = realpath(public_path('app/' . $file));
        // unknown deep links fall back to the SPA router (index.html); a real
        // path that resolves outside the app root is a traversal attempt -> 404
        if ($full !== false && !str_starts_with($full, $root)) {
            abort(404);
        }
        if ($full === false || !is_file($full)) {
            $full = $root . DIRECTORY_SEPARATOR . 'index.html';
        }
        $mime = match (strtolower(pathinfo($full, PATHINFO_EXTENSION))) {
            'js' => 'text/javascript',
            'css' => 'text/css',
            'woff2' => 'font/woff2',
            'svg' => 'image/svg+xml',
            'json' => 'application/json',
            'webmanifest' => 'application/manifest+json',
            'html' => 'text/html',
            default => null,
        };
        // the entry page, the service worker and the manifest keep their names between releases
        $keepsName = str_ends_with($full, '.html') || in_array(basename($full), ['sw.js', 'manifest.webmanifest'], true);
        $headers = ['Cache-Control' => $keepsName
            ? 'no-cache, no-store, must-revalidate'
            : 'public, max-age=31536000, immutable'];
        if ($mime !== null) {
            $headers['Content-Type'] = $mime . '; charset=utf-8';
        }
        return response()->file($full, $headers);
    }
}

Route::get('/app', fn () => spa_file('index.html'))->name('spa');
Route::get('/app/{any}', fn (string $any) => spa_file($any))->where('any', '.*')->name('spa.deep');
