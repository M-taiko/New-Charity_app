<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Custody;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\ExpenseEditRequest;
use App\Models\ExpenseItem;
use App\Models\SocialCase;
use App\Services\ExportService;
use App\Support\Api\ApiList;
use App\Support\Api\ListExport;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class ExpenseController extends Controller
{
    /** the values of expenses.type, as enums.expense_type in ar.json names them */
    private const TYPE_LABELS = ['general' => 'مصروف عام', 'social_case' => 'حالة اجتماعية'];

    public function __construct(private readonly ExportService $exports) {}

    /**
     * GET /api/v1/expenses — all expenses with the full T31 filter set
     * (direction cascade, no-direction, custody incl. split rows, amount range)
     * and a filtered total in the summary.
     */
    public function index(Request $request): JsonResponse
    {
        $this->authorize('view_all_expenses');

        $query = Expense::with(['user', 'custody', 'socialCase', 'reviewer', 'category.parent.parent', 'item.category.parent.parent']);
        $this->applyListFilters($query, $request);

        // T31: العهدة — مباشرة أو عبر توزيع expense_custody (T27)
        if ($request->filled('custody_id')) {
            $custodyId = (int) $request->custody_id;
            $query->where(function ($q) use ($custodyId) {
                $q->where('custody_id', $custodyId)
                    ->orWhereHas('custodies', fn ($qc) => $qc->where('custodies.id', $custodyId));
            });
        }
        if ($request->filled('amount_from')) {
            $query->where('amount', '>=', round((float) $request->amount_from, 2));
        }
        if ($request->filled('amount_to')) {
            $query->where('amount', '<=', round((float) $request->amount_to, 2));
        }

        $filteredQuery = clone $query;

        $paginator = ApiList::paginate($query, $request, sortable: [
            'date' => 'expense_date', 'expense_date' => 'expense_date', 'created_at' => 'created_at', 'amount' => 'amount', 'user' => 'user_id', 'type' => 'type',
            'direction' => 'expense_category_id', 'reviewed' => 'reviewed_at',
        ], filterable: [
            // T6-30: the declared allowlist — meta.filters drives the table UI
            'type' => ['type' => 'select', 'column' => 'type', 'options' => fn () => [
                ['value' => 'general', 'label' => self::TYPE_LABELS['general']],
                ['value' => 'social_case', 'label' => self::TYPE_LABELS['social_case']],
            ]],
            'reviewed' => ['type' => 'select', 'column' => 'reviewed_at', 'apply' => fn ($q, $v) => $v === '1' ? $q->whereNotNull('reviewed_at') : $q->whereNull('reviewed_at'), 'options' => fn () => [
                ['value' => '1', 'label' => 'تمت المراجعة'],
                ['value' => '0', 'label' => 'لم تتم المراجعة'],
            ]],
            'user' => ['type' => 'lookup', 'column' => 'user_id'],
            'custody' => ['type' => 'lookup', 'column' => 'custody_id'],
            'amount' => ['type' => 'number-range', 'column' => 'amount'],
            'date' => ['type' => 'date-range', 'column' => 'expense_date'],
            'direction' => ['type' => 'select', 'column' => 'expense_category_id'],
            'no_direction' => ['type' => 'boolean', 'column' => 'expense_category_id', 'apply' => fn ($q, $v) => filter_var($v, FILTER_VALIDATE_BOOLEAN) ? $q->whereNull('expense_category_id') : $q->whereNotNull('expense_category_id')],
        ]);

        $user = $request->user();
        $isManager = $user->hasRole('مدير');
        $isAccountant = $user->hasRole('محاسب');
        $pendingEditIds = ExpenseEditRequest::where('status', 'pending')->distinct()->pluck('expense_id')->flip();

        $paginator->getCollection()->transform(fn (Expense $e) => $this->listRow($e, $isManager, $isAccountant, $pendingEditIds));

        // T6-01: the Blade expenses header combines expenses + purchased
        // requests' actual cost + paid salaries — the tiles must match
        $expensesTotal = (float) $filteredQuery->sum('amount');
        $purchasesTotal = (float) \App\Models\PurchaseRequest::where('status', 'purchased')->sum('actual_cost');
        $paidSalaries = \App\Models\SalaryCalculation::where('status', 'paid');
        $salariesTotal = (float) (clone $paidSalaries)->sum('final_salary');
        // a salary paid from a treasury is already one of the expenses above
        $salariesOutsideExpenses = (float) (clone $paidSalaries)->whereNull('expense_id')->sum('final_salary');

        return response()->json(ApiList::envelope($paginator, fn () => [
            'filtered_total' => number_format($expensesTotal, 2, '.', ''),
            'count' => $filteredQuery->count(),
            'purchases_total' => number_format($purchasesTotal, 2, '.', ''),
            'salaries_total' => number_format($salariesTotal, 2, '.', ''),
            'grand_total' => number_format($expensesTotal + $purchasesTotal + $salariesOutsideExpenses, 2, '.', ''),
        ]));
    }

    /**
     * GET /api/v1/expenses/export?format=xlsx|pdf|csv (T6-71)
     * The SAME query as index() — same filters, sort, search and authorization.
     */
    public function export(Request $request): StreamedResponse
    {
        $this->authorize('view_all_expenses');

        $query = Expense::with(['user', 'custody', 'socialCase', 'reviewer', 'category.parent.parent', 'item.category.parent.parent'])
            ->orderBy('expense_date', 'desc');
        $this->applyListFilters($query, $request);

        $rows = $query->limit(ExportService::MAX_ROWS + 1)->get()
            ->map(fn (Expense $e) => [
                'user' => $e->user?->name,
                'type' => self::TYPE_LABELS[$e->type] ?? $e->type,
                'direction' => $e->accounting_path,
                'amount' => (float) $e->amount,
                'date' => optional($e->expense_date)->format('Y-m-d'),
                'reviewed' => $e->reviewed_at !== null ? 'تمت المراجعة' : 'لم تتم المراجعة',
            ]);

        return $this->exports->export($request, $rows, [
            ['key' => 'user', 'label' => 'المستخدم'],
            ['key' => 'type', 'label' => 'النوع'],
            ['key' => 'direction', 'label' => 'التوجيه'],
            ['key' => 'amount', 'label' => 'المبلغ', 'numeric' => true, 'total' => true],
            ['key' => 'date', 'label' => 'التاريخ'],
            ['key' => 'reviewed', 'label' => 'المراجعة'],
        ], 'expenses');
    }

    /** what a person sees under "my expenses": what they recorded, and what was spent from their custodies */
    private function ownExpenses(Request $request): \Illuminate\Database\Eloquent\Builder
    {
        $userId = $request->user()->id;

        return Expense::query()->where(fn ($q) => $q
            ->where('user_id', $userId)
            ->orWhereIn('custody_id', Custody::where('agent_id', $userId)->select('id')));
    }

    /** GET /api/v1/my-expenses */
    public function mine(Request $request): JsonResponse
    {
        $paginator = ApiList::paginate(
            $this->ownExpenses($request)->with(['user', 'socialCase', 'category.parent.parent', 'item.category.parent.parent']),
            $request,
            sortable: ['date' => 'expense_date', 'expense_date' => 'expense_date', 'created_at' => 'created_at', 'amount' => 'amount', 'type' => 'type', 'description' => 'description'],
            search: fn ($q, $term) => $q->where('description', 'like', "%{$term}%"),
            filters: ['type' => fn ($q, $v) => $q->where('type', $v)],
            // T7-07: declared allowlist — meta.filters drives the table UI
            filterable: [
                'type' => ['type' => 'select', 'column' => 'type', 'options' => fn () => [
                    ['value' => 'general', 'label' => self::TYPE_LABELS['general']],
                    ['value' => 'social_case', 'label' => self::TYPE_LABELS['social_case']],
                ]],
                'date' => ['type' => 'date-range', 'column' => 'expense_date'],
                'amount' => ['type' => 'number-range', 'column' => 'amount'],
            ],
        );
        $paginator->getCollection()->transform(fn (Expense $e) => $this->listRow($e, false, false, null));

        $all = $this->ownExpenses($request);
        return response()->json(ApiList::envelope($paginator, fn () => [
            'total_amount' => number_format((float) (clone $all)->sum('amount'), 2, '.', ''),
            'count' => (clone $all)->count(),
            'general_count' => (clone $all)->where('type', 'general')->count(),
            'social_count' => (clone $all)->where('type', 'social_case')->count(),
        ]));
    }

    /**
     * GET /api/v1/my-expenses/export?format=xlsx|pdf|csv (T7-06) —
     * the SAME query/filters as mine(), own rows only.
     */
    public function mineExport(Request $request): StreamedResponse
    {
        $rows = ListExport::rows(
            $request,
            // same rows as mine(); user/reviewer eager-loaded because listRow()
            // touches them and an export maps up to MAX_ROWS rows, not a page
            $this->ownExpenses($request)->with(['user', 'reviewer', 'socialCase', 'category.parent.parent', 'item.category.parent.parent']),
            ['date' => 'expense_date', 'expense_date' => 'expense_date', 'created_at' => 'created_at', 'amount' => 'amount', 'type' => 'type', 'description' => 'description'],
            [
                'type' => ['type' => 'select', 'column' => 'type', 'options' => fn () => [
                    ['value' => 'general', 'label' => self::TYPE_LABELS['general']],
                    ['value' => 'social_case', 'label' => self::TYPE_LABELS['social_case']],
                ]],
                'date' => ['type' => 'date-range', 'column' => 'expense_date'],
                'amount' => ['type' => 'number-range', 'column' => 'amount'],
            ],
            filters: ['type' => fn ($q, $v) => $q->where('type', $v)],
            search: fn ($q, $term) => $q->where('description', 'like', "%{$term}%"),
            row: fn (Expense $e) => $this->listRow($e, false, false, null),
        )->map(fn (array $r) => [
            'user' => $r['user'],
            'type' => self::TYPE_LABELS[$r['type']] ?? $r['type'],
            'direction' => $r['direction'],
            'amount' => (float) $r['amount'],
            'date' => ($r['expense_date'] ?? '') !== '' ? substr((string) $r['expense_date'], 0, 10) : '',
            'reviewed' => $r['reviewed'] ? 'تمت المراجعة' : 'لم تتم المراجعة',
        ]);

        return ListExport::stream($request, $rows, [
            ['key' => 'user', 'label' => 'المستخدم'],
            ['key' => 'type', 'label' => 'النوع'],
            ['key' => 'direction', 'label' => 'التوجيه'],
            ['key' => 'amount', 'label' => 'المبلغ', 'numeric' => true, 'total' => true],
            ['key' => 'date', 'label' => 'التاريخ'],
            ['key' => 'reviewed', 'label' => 'المراجعة'],
        ], 'my-expenses');
    }

    /** GET /api/v1/expenses/{id} */
    public function show(Request $request, Expense $expense): JsonResponse
    {
        // IDOR: expense details only for viewers-of-all or the owner
        abort_unless(
            $request->user()->can('view_all_expenses')
                || $expense->user_id === $request->user()->id
                || $expense->custody?->agent_id === $request->user()->id,
            403,
            'غير مصرح لك بعرض هذا المصروف'
        );

        $expense->load(['user', 'custody', 'treasury', 'socialCase', 'reviewer', 'category.parent.parent', 'item.category.parent.parent', 'custodies', 'editRequests.requester', 'editRequests.reviewer']);

        $user = $request->user();
        $isManager = $user->hasRole('مدير');
        $isAccountant = $user->hasRole('محاسب');
        $pendingEditIds = ExpenseEditRequest::where('status', 'pending')->distinct()->pluck('expense_id')->flip();

        return response()->json([
            'data' => $this->listRow($expense, $isManager, $isAccountant, $pendingEditIds) + [
                'treasury' => $expense->treasury?->name,
                'location' => $expense->location,
                'notes' => $expense->notes,
                'source' => $expense->source,
                'line_items' => $expense->line_items,
                'attachment' => $expense->attachment,
                'expense_date' => $expense->expense_date?->toIso8601ZuluString(),
                'is_quick_expense' => (bool) $expense->is_quick_expense,
                'case_id' => $expense->social_case_id,
                'approval_status' => $expense->approval_status,
                // the same rule as the Blade page: the agent who recorded it, until it is approved
                'can_request_edit' => $user->hasRole('مندوب')
                    && $expense->user_id === $user->id
                    && ! $expense->isApproved()
                    && ! $pendingEditIds->has($expense->id),
                'direction_ids' => [
                    'category_id' => $expense->expense_category_id,
                    'item_id' => $expense->expense_item_id,
                ],
                // T27: توزيع الصرف على العهدات
                'custody_split' => $expense->custodies->map(fn ($c) => [
                    'id' => $c->id,
                    'amount' => number_format((float) $c->pivot->amount, 2, '.', ''),
                ]),
                'edit_requests' => $expense->editRequests->map(fn ($r) => [
                    'id' => $r->id,
                    'status' => $r->status,
                    'requested_by' => $r->requester?->name,
                    'requested_at' => $r->requested_at?->toIso8601ZuluString(),
                    'is_direct' => $this->isDirectEdit($r),
                    'reviewed_by' => $r->reviewer?->name,
                    'reviewed_at' => $r->reviewed_at?->toIso8601ZuluString(),
                    'rejection_reason' => $r->rejection_reason,
                    'original_data' => $r->original_data,
                    'requested_changes' => $this->withNames($r->requested_changes),
                ])->values(),
            ],
        ]);
    }

    /** the amounts live inside the request's JSON — an unchanged amount is the original one, as in the row */
    private const ORIGINAL_AMOUNT = "CAST(JSON_UNQUOTE(JSON_EXTRACT(original_data, '$.amount')) AS DECIMAL(15,2))";

    private const REQUESTED_AMOUNT = "CAST(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(requested_changes, '$.amount')), JSON_UNQUOTE(JSON_EXTRACT(original_data, '$.amount'))) AS DECIMAL(15,2))";

    /** @return array<string, string> */
    private function editRequestsSortable(): array
    {
        return [
            'date' => 'requested_at', 'requested_at' => 'requested_at', 'requested_by' => 'requested_by',
            'status' => 'status', 'expense_id' => 'expense_id',
            'original_amount' => 'raw:' . self::ORIGINAL_AMOUNT,
            'requested_amount' => 'raw:' . self::REQUESTED_AMOUNT,
            'amount' => 'raw:' . self::REQUESTED_AMOUNT,
        ];
    }

    /** those who may view every expense see every request; everyone else their own */
    private function visibleEditRequests(Request $request): \Illuminate\Database\Eloquent\Builder
    {
        $user = $request->user();

        return ExpenseEditRequest::query()
            ->when(! $user->can('view_all_expenses'), fn ($q) => $q->where('requested_by', $user->id));
    }

    /** GET /api/v1/expense-edit-requests */
    public function editRequests(Request $request): JsonResponse
    {
        $paginator = ApiList::paginate(
            $this->visibleEditRequests($request)->with(['expense', 'requester', 'reviewer']),
            $request,
            sortable: $this->editRequestsSortable(),
            filters: ['status' => fn ($q, $v) => $q->where('status', $v)],
            // T7-07: declared allowlist — meta.filters drives the table UI
            filterable: [
                'status' => ['type' => 'select', 'column' => 'status', 'options' => fn () => [
                    ['value' => 'pending', 'label' => 'قيد الانتظار'],
                    ['value' => 'approved', 'label' => 'مقبول'],
                    ['value' => 'rejected', 'label' => 'مرفوض'],
                ]],
                'date' => ['type' => 'date-range', 'column' => 'requested_at'],
                'amount' => ['type' => 'number-range', 'column' => DB::raw(self::REQUESTED_AMOUNT)],
            ],
        );
        $paginator->getCollection()->transform(fn ($r) => $this->editRequestRow($r));

        return response()->json(ApiList::envelope($paginator, fn () => [
            'pending' => $this->visibleEditRequests($request)->where('status', 'pending')->count(),
            'approved' => $this->visibleEditRequests($request)->where('status', 'approved')->count(),
            'rejected' => $this->visibleEditRequests($request)->where('status', 'rejected')->count(),
        ]));
    }

    /**
     * GET /api/v1/expenses/edit-requests/export?format=xlsx|pdf|csv (T7-06)
     * — the SAME query/filters as editRequests().
     */
    public function editRequestsExport(Request $request): StreamedResponse
    {
        $rows = ListExport::rows(
            $request,
            $this->visibleEditRequests($request)->with(['expense', 'requester', 'reviewer']),
            $this->editRequestsSortable(),
            [
                'status' => ['type' => 'select', 'column' => 'status', 'options' => fn () => [
                    ['value' => 'pending', 'label' => 'قيد الانتظار'],
                    ['value' => 'approved', 'label' => 'مقبول'],
                    ['value' => 'rejected', 'label' => 'مرفوض'],
                ]],
                'date' => ['type' => 'date-range', 'column' => 'requested_at'],
                'amount' => ['type' => 'number-range', 'column' => DB::raw(self::REQUESTED_AMOUNT)],
            ],
            filters: ['status' => fn ($q, $v) => $q->where('status', $v)],
            row: fn ($r) => $this->editRequestRow($r),
        )->map(fn (array $r) => [
            'id' => $r['id'],
            'expense_id' => '#' . $r['expense_id'],
            'requested_by' => $r['requested_by'],
            'amount' => (float) $r['requested_amount'],
            'status' => $r['status'] === 'approved' ? 'مقبول' : ($r['status'] === 'rejected' ? 'مرفوض' : 'قيد الانتظار'),
            'requested_at' => ($r['requested_at'] ?? '') !== '' ? substr((string) $r['requested_at'], 0, 10) : '',
        ]);

        return ListExport::stream($request, $rows, [
            ['key' => 'id', 'label' => '#'],
            ['key' => 'expense_id', 'label' => 'المصروف'],
            ['key' => 'requested_by', 'label' => 'مقدم الطلب'],
            ['key' => 'amount', 'label' => 'المبلغ المطلوب', 'numeric' => true, 'total' => true],
            ['key' => 'status', 'label' => 'الحالة'],
            ['key' => 'requested_at', 'label' => 'التاريخ'],
        ], 'expense-edit-requests');
    }

    /** GET /api/v1/expense-edit-requests/{id} — before/after comparison (T16, T24) */
    public function editRequestShow(Request $request, ExpenseEditRequest $editRequest): JsonResponse
    {
        abort_unless($this->visibleEditRequests($request)->whereKey($editRequest->id)->exists(), 403, 'غير مصرح لك بعرض هذا الطلب');

        $editRequest->load(['expense.user', 'requester', 'reviewer']);

        return response()->json(['data' => $this->editRequestRow($editRequest) + [
            'original_data' => $editRequest->original_data,
            'requested_changes' => $this->withNames($editRequest->requested_changes),
        ]]);
    }

    /** an edit its own requester applied (accountant, manager, or an expense not reviewed yet) */
    private function isDirectEdit(ExpenseEditRequest $r): bool
    {
        return $r->status === 'approved' && (int) $r->reviewed_by === (int) $r->requested_by;
    }

    /** the requested category, item and case come as ids: their names go with them */
    private function withNames(?array $changes): array
    {
        $changes ??= [];
        if (! empty($changes['expense_category_id'])) {
            $changes['expense_category_path'] = ExpenseCategory::with('parent.parent')->find($changes['expense_category_id'])?->full_path;
        }
        if (! empty($changes['expense_item_id'])) {
            $changes['expense_item_name'] = ExpenseItem::find($changes['expense_item_id'])?->name;
        }
        if (! empty($changes['social_case_id'])) {
            $changes['social_case_name'] = SocialCase::find($changes['social_case_id'])?->name;
        }

        return $changes;
    }

    private function editRequestRow(ExpenseEditRequest $r): array
    {
        return [
            'id' => $r->id,
            'expense_id' => $r->expense_id,
            'requested_by' => $r->requester?->name,
            'original_amount' => number_format((float) ($r->original_data['amount'] ?? 0), 2, '.', ''),
            'requested_amount' => number_format((float) ($r->requested_changes['amount'] ?? $r->original_data['amount'] ?? 0), 2, '.', ''),
            'status' => $r->status,
            'is_direct' => $this->isDirectEdit($r),
            'rejection_reason' => $r->rejection_reason,
            'requested_at' => $r->requested_at?->toIso8601ZuluString() ?? $r->created_at?->toIso8601ZuluString(),
            'reviewed_by' => $r->reviewer?->name,
            'reviewed_at' => $r->reviewed_at?->toIso8601ZuluString(),
        ];
    }

    /** the shared index/export filter chain — one implementation of "same query as the table" (T6-71) */
    private function applyListFilters($query, Request $request): void
    {
        if ($request->filled('date_from')) {
            $query->whereDate('expense_date', '>=', $request->date_from);
        }
        if ($request->filled('date_to')) {
            $query->whereDate('expense_date', '<=', $request->date_to);
        }
        if ($request->filled('type')) {
            $query->where('type', $request->type);
        }
        if ($request->filled('reviewed')) {
            $request->reviewed === 'reviewed'
                ? $query->whereNotNull('reviewed_at')
                : $query->whereNull('reviewed_at');
        }
        if ($request->filled('user_id')) {
            $query->where('user_id', (int) $request->user_id);
        }
        if ($request->filled('custody_id')) {
            $custodyId = (int) $request->custody_id;
            $query->where(function ($q) use ($custodyId) {
                $q->where('custody_id', $custodyId)
                    ->orWhereHas('custodies', fn ($qc) => $qc->where('custodies.id', $custodyId));
            });
        }
        if ($request->filled('q')) {
            $term = (string) $request->q;
            $query->where(fn ($w) => $w
                ->where('description', 'like', "%{$term}%")
                ->orWhereHas('user', fn ($u) => $u->where('name', 'like', "%{$term}%")));
        }
        if ($request->boolean('no_direction')) {
            $query->whereNull('expense_category_id')->whereNull('expense_item_id');
        } elseif ($request->filled('category_id') || $request->filled('item_id')) {
            $query->inDirection(
                $request->filled('category_id') ? (int) $request->category_id : null,
                $request->filled('item_id') ? (int) $request->item_id : null,
            );
        }
        if ($request->filled('amount_from')) {
            $query->where('amount', '>=', round((float) $request->amount_from, 2));
        }
        if ($request->filled('amount_to')) {
            $query->where('amount', '<=', round((float) $request->amount_to, 2));
        }
    }

    private function listRow(Expense $e, bool $isManager, bool $isAccountant, ?\Illuminate\Support\Collection $pendingEditIds): array
    {
        return [
            'id' => $e->id,
            'user' => $e->user?->name,
            'custody_id' => $e->custody_id,
            'case' => $e->socialCase?->name,
            'type' => $e->type,
            'amount' => number_format((float) $e->amount, 2, '.', ''),
            'description' => $e->description,
            'location' => $e->location,
            'created_at' => $e->created_at?->toIso8601ZuluString(),
            'expense_date' => $e->expense_date?->toIso8601ZuluString(),
            'direction' => $e->accounting_path,
            'has_direction' => $e->expense_category_id !== null || $e->expense_item_id !== null,
            'reviewed' => $e->reviewed_at !== null,
            'reviewed_by' => $e->reviewer?->name,
            'reviewed_at' => $e->reviewed_at?->toIso8601ZuluString(),
            'is_quick_expense' => (bool) $e->is_quick_expense,
            'first_item' => is_array($e->line_items) && ! isset($e->line_items['raw_text'])
                ? ($e->line_items[0]['description'] ?? null) : null,
            'items_count' => is_array($e->line_items) && ! isset($e->line_items['raw_text']) ? count($e->line_items) : 0,
            'has_attachment' => $e->attachment !== null && $e->attachment !== '',
            'can_review' => ($isAccountant || $isManager) && $e->reviewed_at === null,
            'can_unreview' => $isManager && $e->reviewed_at !== null,
            'can_edit' => ($isAccountant || ($isManager && $e->isApproved()))
                && ($pendingEditIds === null || ! $pendingEditIds->has($e->id)),
        ];
    }
}
