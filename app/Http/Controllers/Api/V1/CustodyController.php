<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Custody;
use App\Models\CustodyReturnRequest;
use App\Models\TreasuryTransaction;
use App\Models\User;
use App\Services\TreasuryService;
use App\Support\Api\ApiList;
use App\Support\Api\ListExport;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Illuminate\Http\Request;

final class CustodyController extends Controller
{
    public function __construct(private TreasuryService $service) {}

    /**
     * T6-30 / W3 (round 6): what the list accepts — declared ONCE, the export replays exactly this.
     * Before, the export read the flat `status=` / `agent_id=` keys while the SPA sends `filter[…]`,
     * so a filtered list and its file could differ.
     *
     * @return array<string, array{type: string, column?: string, options?: callable, apply?: callable}>
     */
    private function listFilters(): array
    {
        return [
            'status' => [
                'type' => 'select', 'column' => 'status', 'options' => fn () => [
                    ['value' => 'pending', 'label' => 'قيد الانتظار'],
                    ['value' => 'accepted', 'label' => 'مقبولة'],
                    ['value' => 'active', 'label' => 'نشطة'],
                    ['value' => 'partially_returned', 'label' => 'مردودة جزئياً'],
                    ['value' => 'closed', 'label' => 'مغلقة'],
                    ['value' => 'cancelled', 'label' => 'ملغاة'],
                    ['value' => 'rejected', 'label' => 'مرفوضة'],
                    ['value' => 'closed,cancelled', 'label' => 'مغلقة / ملغاة'],
                ],
                // a chip can stand for two statuses (the SPA's «المغلقة / الملغاة» counts both, and its
                // "accepted" count is accepted + active): a comma list brings every status it names
                'apply' => fn ($q, $v) => $q->whereIn('status', array_values(array_filter(
                    array_map('trim', explode(',', (string) $v)),
                    static fn (string $status): bool => $status !== '',
                ))),
            ],
            'agent_id' => ['type' => 'lookup', 'column' => 'agent_id'],
        ];
    }

    /** @return array<string, string> */
    private function listSortable(): array
    {
        return ['amount' => 'amount', 'created_at' => 'created_at', 'date' => 'created_at', 'agent' => 'agent_id', 'transferred_in' => 'transferred_in', 'spent' => 'spent', 'status' => 'status', 'remaining' => 'raw:(amount + transferred_in - spent - returned - pending_return)', 'spent_percent' => 'raw:ROUND(((spent + returned) / NULLIF(amount + transferred_in, 0)) * 100, 1)'];
    }

    /** the search of the list and of its export: the agent's name or the notes */
    private function listSearch(): callable
    {
        return fn ($q, string $term) => $q->whereHas('agent', fn ($a) => $a->where('name', 'like', "%{$term}%"))
            ->orWhere('notes', 'like', "%{$term}%");
    }

    /** GET /api/v1/custodies — management list (T9 cards add up to the total) */
    public function index(Request $request): JsonResponse
    {
        $this->authorize('manage_treasury');

        $paginator = ApiList::paginate(
            Custody::with(['agent', 'accountant', 'treasury']),
            $request,
            sortable: $this->listSortable(),
            search: $this->listSearch(),
            // T6-30: the declared allowlist — meta.filters drives the table UI
            filterable: $this->listFilters(),
        );

        // list contract: agent/accountant/treasury are NAME strings, not the
        // nested models raw serialization would emit ([object Object] in the SPA)
        $paginator->getCollection()->transform(function (Custody $c) {
            $row = $c->toArray();
            $row['agent'] = $c->agent?->name;
            $row['accountant'] = $c->accountant?->name;
            $row['treasury'] = $c->treasury?->name;
            return $row;
        });

        return response()->json(ApiList::envelope($paginator, fn () => [
            'accepted' => Custody::whereIn('status', ['accepted', 'active'])->count(),
            'active' => Custody::where('status', 'active')->count(),
            'pending' => Custody::where('status', 'pending')->count(),
            'rejected' => Custody::where('status', 'rejected')->count(),
            'closed_or_cancelled' => Custody::whereIn('status', ['closed', 'cancelled'])->count(),
            'total' => Custody::count(),
        ]));
    }

    /** GET /api/v1/custodies/{id} — full detail payload for the custody page */
    public function show(Request $request, Custody $custody): JsonResponse
    {
        // IDOR: custody details only for record viewers/treasury managers or its agent
        $u = $request->user();
        abort_unless(
            $u->can('view_all_records') || $u->can('manage_treasury') || $custody->agent_id === $u->id,
            403,
            'غير مصرح لك بعرض هذه العهدة'
        );

        $custody->load(['agent', 'accountant', 'treasury', 'expenses' => fn ($q) => $q->latest(), 'expenses.category', 'expenses.item']);

        // `approver` is the transfer's "who decided" — approved_by holds the approver or the rejecter.
        // (This read a relationship that never existed, `decidedBy`: a custody with no transfer
        // never noticed — there was nothing to load it for — and every custody WITH a transfer
        // failed to open.)
        $transfers = \App\Models\CustodyTransfer::where('custody_id', $custody->id)
            ->with(['fromAgent', 'toAgent', 'approver'])
            ->latest()
            ->get();

        $returnRequests = CustodyReturnRequest::where('custody_id', $custody->id)
            ->with(['requester', 'approver'])
            ->latest()
            ->get();

        return response()->json([
            'data' => $this->detail($custody) + [
                'expenses' => $custody->expenses->map(fn ($e) => [
                    'id' => $e->id,
                    'amount' => number_format((float) $e->amount, 2, '.', ''),
                    'type' => $e->type,
                    'description' => $e->description,
                    'date' => $e->expense_date?->toIso8601ZuluString(),
                    'is_quick' => (bool) $e->is_quick_expense,
                    'reviewed' => $e->reviewed_at !== null,
                    'direction' => $e->accounting_path,
                    'split' => $e->custodies->map(fn ($c) => [
                        'id' => $c->id,
                        'amount' => number_format((float) $c->pivot->amount, 2, '.', ''),
                    ]),
                ]),
                'transfers' => $transfers->map(fn ($t) => [
                    'id' => $t->id,
                    'sender' => $t->fromAgent?->name,
                    'receiver' => $t->toAgent?->name,
                    'amount' => number_format((float) $t->amount, 2, '.', ''),
                    'status' => $t->status,
                    'requested_at' => $t->created_at?->toIso8601ZuluString(),
                    'decided_at' => $t->decision_date?->toIso8601ZuluString() ?? $t->updated_at?->toIso8601ZuluString(),
                    'decided_by' => $t->approver?->name,
                    'rejection_reason' => $t->rejection_reason,
                ]),
                'return_requests' => $returnRequests->map(fn ($r) => [
                    'id' => $r->id,
                    'amount' => number_format((float) $r->amount, 2, '.', ''),
                    'reason' => $r->reason,
                    'status' => $r->status,
                    'requested_by' => $r->requester?->name,
                    'requested_at' => $r->created_at?->toIso8601ZuluString(),
                    'approved_by' => $r->approver?->name,
                    'approved_at' => $r->approved_at?->toIso8601ZuluString(),
                    'rejection_reason' => $r->status === 'rejected' ? $r->approval_notes : null,
                ]),
                'transactions' => $custody->transactions()
                    ->with('user')->latest('transaction_date')->limit(100)->get()
                    ->map(fn ($t) => $this->transactionRow($t)),
            ],
        ]);
    }

    /** GET /api/v1/custodies/mine — my custodies page (open to every user, round 3) */
    /**
     * GET /api/v1/custodies/export?format=xlsx|pdf|csv (T6-71) — same query
     * and authorization as index().
     */
    public function export(Request $request): StreamedResponse
    {
        // same guard as index() — 'may_manage_treasury' is a FRONTEND ability
        // name, never a Laravel permission, so this always answered 403
        $this->authorize('manage_treasury');

        // W3 (round 6): the list's own query — filter[…] allowlist, search and sort — so the file is the table
        $rows = ListExport::rows(
            $request,
            Custody::with(['agent', 'treasury']),
            $this->listSortable(),
            $this->listFilters(),
            [],
            $this->listSearch(),
            fn (Custody $c) => [
                'id' => $c->id,
                'agent' => $c->agent?->name,
                'treasury' => $c->treasury?->name,
                'amount' => (float) $c->amount,
                'spent' => (float) $c->spent,
                'returned' => (float) $c->returned,
                'remaining' => (float) $c->getRemainingBalance(),
                'status' => $c->status,
                'created_at' => optional($c->created_at)->format('Y-m-d'),
            ],
        );

        return ListExport::stream($request, $rows, [
            ['key' => 'id', 'label' => '#'],
            ['key' => 'agent', 'label' => 'المندوب'],
            ['key' => 'treasury', 'label' => 'الخزينة'],
            ['key' => 'amount', 'label' => 'المبلغ', 'numeric' => true, 'total' => true],
            ['key' => 'spent', 'label' => 'المصروف', 'numeric' => true, 'total' => true],
            ['key' => 'returned', 'label' => 'المردود', 'numeric' => true, 'total' => true],
            ['key' => 'remaining', 'label' => 'المتبقي', 'numeric' => true, 'total' => true],
            ['key' => 'status', 'label' => 'الحالة'],
            ['key' => 'created_at', 'label' => 'التاريخ'],
        ], 'custodies');
    }

    public function mine(Request $request): JsonResponse
    {
        $user = $request->user();
        $myCustodies = Custody::where('agent_id', $user->id)
            ->with(['treasury', 'accountant'])
            ->orderByDesc('created_at')
            ->get();

        $accepted = $myCustodies->whereIn('status', ['accepted', 'active', 'partially_returned', 'closed']);

        $sentTransfers = \App\Models\CustodyTransfer::where('from_agent_id', $user->id)
            ->with(['toAgent', 'custody'])
            ->whereIn('status', ['pending', 'approved'])->latest()->get();
        $receivedTransfers = \App\Models\CustodyTransfer::where('to_agent_id', $user->id)
            ->with(['fromAgent', 'custody'])
            ->whereIn('status', ['pending', 'approved'])->latest()->get();

        return response()->json([
            'data' => [
                'stats' => [
                    'total_custodies' => $myCustodies->count(),
                    'active_custodies' => $myCustodies->whereIn('status', ['accepted', 'active'])->count(),
                    'pending_custodies' => $myCustodies->where('status', 'pending')->count(),
                    'total_amount' => number_format((float) $accepted->sum('amount'), 2, '.', ''),
                    'total_spent' => number_format((float) $accepted->sum('spent'), 2, '.', ''),
                    'total_returned' => number_format((float) $accepted->sum('returned'), 2, '.', ''),
                    'total_transferred_in' => number_format((float) $accepted->sum('transferred_in'), 2, '.', ''),
                    'total_transferred_out' => number_format((float) $accepted->sum('transferred_out'), 2, '.', ''),
                    // T26: المجمّد يظهر فقط عندما يكون أكبر من صفر
                    'frozen' => number_format((float) $accepted->sum('pending_transfer_out'), 2, '.', ''),
                    'total_remaining' => number_format((float) $accepted->sum(fn ($c) => $c->getRemainingBalance()), 2, '.', ''),
                ],
                'custodies' => $myCustodies->map(fn ($c) => $this->row($c)),
                'sent_transfers' => $sentTransfers->map(fn ($t) => $this->transferRow($t)),
                'received_transfers' => $receivedTransfers->map(fn ($t) => $this->transferRow($t)),
            ],
        ]);
    }

    /** GET /api/v1/custodies/tracking — all custodies grouped by agent (supervisor read-only too) */
    public function tracking(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->can('approve_custody') || $user->can('view_all_records'), 403);

        $custodies = Custody::with(['agent', 'treasury'])->orderByDesc('created_at')->get();
        $accepted = $custodies->whereIn('status', ['accepted', 'active', 'partially_returned', 'closed']);
        $active = $custodies->whereIn('status', ['accepted', 'active']);

        $agentsSummary = $active->filter(fn ($c) => $c->agent !== null)
            ->groupBy('agent_id')
            ->map(function ($rows) {
                $agent = $rows->first()->agent;

                return [
                    'agent' => ['id' => $agent->id, 'name' => $agent->name],
                    'count' => $rows->count(),
                    'total_amount' => number_format((float) $rows->sum('amount'), 2, '.', ''),
                    'transferred_in' => number_format((float) $rows->sum('transferred_in'), 2, '.', ''),
                    'transferred_out' => number_format((float) $rows->sum('transferred_out'), 2, '.', ''),
                    'spent' => number_format((float) $rows->sum('spent'), 2, '.', ''),
                    'returned' => number_format((float) $rows->sum('returned'), 2, '.', ''),
                    'remaining' => number_format((float) $rows->sum(fn ($c) => $c->getRemainingBalance()), 2, '.', ''),
                ];
            })->values();

        return response()->json([
            'data' => [
                'stats' => [
                    'total_custodies' => $custodies->count(),
                    'active' => $active->count(),
                    'pending' => $custodies->where('status', 'pending')->count(),
                    'rejected' => $custodies->where('status', 'rejected')->count(),
                    'closed' => $custodies->where('status', 'closed')->count(),
                    'total_amount' => number_format((float) $accepted->sum('amount'), 2, '.', ''),
                    'total_spent' => number_format((float) $accepted->sum('spent'), 2, '.', ''),
                    'total_returned' => number_format((float) $accepted->sum('returned'), 2, '.', ''),
                    'total_remaining' => number_format((float) $accepted->sum(fn ($c) => $c->getRemainingBalance()), 2, '.', ''),
                    'pending_returns' => number_format((float) $accepted->sum('pending_return'), 2, '.', ''),
                ],
                'agents_summary' => $agentsSummary,
                'custodies' => $custodies->map(fn ($c) => $this->row($c)),
            ],
        ]);
    }

    /** GET /api/v1/custodies/movements — the custody movements ledger (filters + summary) */
    public function movements(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->can('approve_custody') || $user->can('view_all_records'), 403);

        // the figures above the ledger follow every filter on it, the declared ones included
        $summaryQuery = $this->movementsQuery($request);
        ApiList::applyDeclaredFilters($summaryQuery, $request, $this->movementsFilterable());
        $paginator = ApiList::paginate(
            $this->movementsQuery($request)->orderByDesc('transaction_date')->orderByDesc('id'),
            $request,
            sortable: $this->movementsSortable(),
            // T7-07: the movements allowlist — the filters the Blade ledger had
            filterable: $this->movementsFilterable(),
        );
        $paginator->getCollection()->transform(fn ($t) => $this->movementRow($t));

        return response()->json(ApiList::envelope($paginator, fn () => [
            'received' => number_format((float) (clone $summaryQuery)->where('type', 'custody_out')->sum('amount'), 2, '.', ''),
            'returned' => number_format((float) (clone $summaryQuery)->where('type', 'custody_return')->sum('amount'), 2, '.', ''),
            'transferred' => number_format((float) (clone $summaryQuery)->where('type', 'custody_transfer_out')->sum('amount'), 2, '.', ''),
            'spent' => number_format((float) (clone $summaryQuery)->where('type', 'expense')->sum('amount'), 2, '.', ''),
        ]));
    }

    /** the movements list query — shared by the list and its export (T7-06) */
    private function movementsQuery(Request $request): \Illuminate\Database\Eloquent\Builder
    {
        $query = TreasuryTransaction::with([
            'custody.agent', 'custody.treasury', 'custodyTransfer.fromAgent',
            'custodyTransfer.toAgent', 'user', 'expense',
        ])
            ->where(fn ($q) => $q->whereNotNull('custody_id')->orWhereNotNull('custody_transfer_id'))
            ->where('type', '!=', 'custody_transfer_in');

        $closures = $request->boolean('show_closures')
            || $request->input('filter.closures') === 'yes'
            || $request->input('filter.type') === 'custody_close';
        if (! $closures) {
            $query->where(fn ($q) => $q->where('type', '!=', 'custody_close')->orWhere('amount', '>', 0));
        }
        if ($request->filled('date_from')) {
            $query->whereDate('transaction_date', '>=', $request->date_from);
        }
        if ($request->filled('date_to')) {
            $query->whereDate('transaction_date', '<=', $request->date_to);
        }
        if ($request->filled('type')) {
            $query->where('type', $request->type);
        }
        if ($request->filled('custody_id')) {
            $query->where('custody_id', $request->custody_id);
        }
        if ($request->filled('agent_id')) {
            $agentId = (int) $request->agent_id;
            $query->where(function ($q) use ($agentId) {
                $q->whereHas('custody', fn ($c) => $c->where('agent_id', $agentId))
                    ->orWhereHas('custodyTransfer', fn ($t) => $t->where('from_agent_id', $agentId)->orWhere('to_agent_id', $agentId));
            });
        }

        return $query;
    }

    /** @return array<string, string> */
    private function movementsSortable(): array
    {
        return ['date' => 'transaction_date', 'amount' => 'amount', 'type' => 'type', 'description' => 'description', 'user' => 'user_id', 'custody_id' => 'custody_id'];
    }

    /** @return array<string, array{type:string, column?:string, options?:callable, apply?:callable}> */
    private function movementsFilterable(): array
    {
        return [
            'date' => ['type' => 'date-range', 'column' => 'transaction_date'],
            'amount' => ['type' => 'number-range', 'column' => 'amount'],
            'type' => ['type' => 'select', 'column' => 'type', 'options' => fn () => [
                ['value' => 'custody_out', 'label' => 'صرف عهدة'],
                ['value' => 'custody_return', 'label' => 'رد عهدة'],
                ['value' => 'custody_transfer_out', 'label' => 'تحويل عهدة'],
                ['value' => 'expense', 'label' => 'مصروف'],
                ['value' => 'recovery', 'label' => 'استرداد'],
                ['value' => 'custody_close', 'label' => 'إغلاق عهدة'],
            ]],
            'agent' => ['type' => 'lookup', 'options' => fn () => User::role('مندوب')->orderBy('name')->get(['id', 'name'])->map(fn ($u) => ['value' => $u->id, 'label' => $u->name])->values()->all(), 'apply' => function ($q, $v): void {
                $agentId = (int) $v;
                $q->where(function ($q) use ($agentId): void {
                    $q->whereHas('custody', fn ($c) => $c->where('agent_id', $agentId))
                        ->orWhereHas('custodyTransfer', fn ($t) => $t->where('from_agent_id', $agentId)->orWhere('to_agent_id', $agentId));
                });
            }],
            'custody' => ['type' => 'text', 'column' => 'custody_id'],
            // read by movementsQuery(): closing an empty custody is a line of zero, hidden until asked for
            'closures' => ['type' => 'select', 'apply' => fn ($q, $v) => null, 'options' => fn () => [
                ['value' => 'yes', 'label' => 'إظهار إغلاق العهد'],
            ]],
        ];
    }

    /**
     * GET /api/v1/custodies/movements/export?format=xlsx|pdf|csv (T7-06) —
     * the SAME query/filters/sort as movements(), same authorization.
     */
    public function movementsExport(Request $request): StreamedResponse
    {
        $user = $request->user();
        abort_unless($user->can('approve_custody') || $user->can('view_all_records'), 403);

        $rows = ListExport::rows(
            $request,
            $this->movementsQuery($request)->orderByDesc('transaction_date')->orderByDesc('id'),
            $this->movementsSortable(),
            $this->movementsFilterable(),
            row: fn ($t) => $this->movementRow($t),
        )->map(fn (array $t) => [
            'date' => ($t['date'] ?? '') !== '' ? substr((string) $t['date'], 0, 10) : '',
            'type' => $this->transactionTypeLabel((string) $t['type']),
            'from_party' => $t['from_party'],
            'to_party' => $t['to_party'],
            'custody_id' => $t['custody_id'] !== null ? '#' . $t['custody_id'] : '',
            'description' => $t['description'],
            'user' => $t['user'],
            'amount' => (float) $t['amount'],
        ]);

        return ListExport::stream($request, $rows, [
            ['key' => 'date', 'label' => 'التاريخ'],
            ['key' => 'type', 'label' => 'النوع'],
            ['key' => 'from_party', 'label' => 'من'],
            ['key' => 'to_party', 'label' => 'إلى'],
            ['key' => 'custody_id', 'label' => 'العهدة'],
            ['key' => 'description', 'label' => 'البيان'],
            ['key' => 'user', 'label' => 'سجّلها'],
            ['key' => 'amount', 'label' => 'المبلغ', 'numeric' => true, 'total' => true],
        ], 'custody-movements');
    }

    /** Arabic label for a treasury transaction type (export rows) */
    private function transactionTypeLabel(string $type): string
    {
        return match ($type) {
            'custody_out' => 'صرف عهدة',
            'custody_return' => 'رد عهدة',
            'custody_transfer_out' => 'تحويل عهدة',
            'custody_transfer_in' => 'استلام تحويل',
            'expense' => 'مصروف',
            'recovery' => 'استرداد',
            'custody_close' => 'إغلاق عهدة',
            default => $type,
        };
    }

    /** the one the server lets answer a return request without a treasury: the custody's owner */
    private function ownsReturnDecision(?Custody $custody, int $userId): bool
    {
        if ($custody === null) {
            return false;
        }

        return (int) ($custody->initiated_by === 'agent' ? $custody->agent_id : $custody->accountant_id) === $userId;
    }

    /** viewers of all records see every request; everyone else those they sent or that touch their custody */
    private function visibleReturnRequests(Request $request): \Illuminate\Database\Eloquent\Builder
    {
        $user = $request->user();

        return CustodyReturnRequest::query()->when(! $user->can('view_all_records'), fn ($q) => $q
            ->where(fn ($own) => $own->where('requested_by', $user->id)
                ->orWhereHas('custody', fn ($c) => $c->where('agent_id', $user->id))));
    }

    /** GET /api/v1/custody-return-requests */
    public function returnRequests(Request $request): JsonResponse
    {
        $paginator = ApiList::paginate(
            $this->visibleReturnRequests($request)->with(['custody.agent', 'requester', 'approver']),
            $request,
            sortable: ['date' => 'created_at', 'created_at' => 'created_at', 'amount' => 'amount', 'custody_id' => 'custody_id', 'agent' => 'custody_id', 'requested_by' => 'requested_by', 'reason' => 'reason', 'status' => 'status', 'approved_by' => 'approved_by', 'approved_at' => 'approved_at'],
            search: fn ($q, $term) => $q->where(fn ($w) => $w
                ->where('reason', 'like', "%{$term}%")
                ->orWhereHas('custody.agent', fn ($a) => $a->where('name', 'like', "%{$term}%"))),
            filters: ['status' => fn ($q, $v) => $q->where('status', $v)],
            // T7-07: declared allowlist — meta.filters drives the table UI
            filterable: [
                'status' => ['type' => 'select', 'column' => 'status', 'options' => fn () => [
                    ['value' => 'pending', 'label' => 'قيد الانتظار'],
                    ['value' => 'approved', 'label' => 'مقبول'],
                    ['value' => 'rejected', 'label' => 'مرفوض'],
                ]],
                'date' => ['type' => 'date-range', 'column' => 'created_at'],
                'amount' => ['type' => 'number-range', 'column' => 'amount'],
            ],
        );

        $paginator->getCollection()->transform(fn ($r) => [
            'id' => $r->id,
            'custody_id' => $r->custody_id,
            // the custody's owner decides (CustodyController::approveReturnRequest / rejectReturnRequest)
            'is_owner' => $this->ownsReturnDecision($r->custody, $request->user()->id),
            'agent' => $r->custody?->agent?->name,
            'requested_by' => $r->requester?->name,
            'amount' => number_format((float) $r->amount, 2, '.', ''),
            'reason' => $r->reason,
            'status' => $r->status,
            'created_at' => $r->created_at?->toIso8601ZuluString(),
            'approved_by' => $r->approver?->name,
            'approved_at' => $r->approved_at?->toIso8601ZuluString(),
            'rejection_reason' => $r->status === 'rejected' ? $r->approval_notes : null,
        ]);

        return response()->json(ApiList::envelope($paginator, fn () => [
            'pending_count' => $this->visibleReturnRequests($request)->where('status', 'pending')->count(),
            'approved_count' => $this->visibleReturnRequests($request)->where('status', 'approved')->count(),
            'rejected_count' => $this->visibleReturnRequests($request)->where('status', 'rejected')->count(),
            'total_pending_amount' => number_format((float) $this->visibleReturnRequests($request)->where('status', 'pending')->sum('amount'), 2, '.', ''),
        ]));
    }

    /**
     * GET /api/v1/custodies/return-requests/export?format=xlsx|pdf|csv (T7-06)
     * — the SAME query/filters as returnRequests(), open to the same roles.
     */
    public function returnRequestsExport(Request $request): StreamedResponse
    {
        $rows = ListExport::rows(
            $request,
            $this->visibleReturnRequests($request)->with(['custody.agent', 'requester', 'approver']),
            ['date' => 'created_at', 'amount' => 'amount'],
            [
                'status' => ['type' => 'select', 'column' => 'status', 'options' => fn () => [
                    ['value' => 'pending', 'label' => 'قيد الانتظار'],
                    ['value' => 'approved', 'label' => 'مقبول'],
                    ['value' => 'rejected', 'label' => 'مرفوض'],
                ]],
                'date' => ['type' => 'date-range', 'column' => 'created_at'],
                'amount' => ['type' => 'number-range', 'column' => 'amount'],
            ],
            row: fn ($r) => [
                'id' => $r->id,
                'custody_id' => '#' . $r->custody_id,
                'agent' => $r->custody?->agent?->name,
                'requested_by' => $r->requester?->name,
                'amount' => (float) $r->amount,
                'reason' => $r->reason,
                'status' => $r->status === 'approved' ? 'مقبول' : ($r->status === 'rejected' ? 'مرفوض' : 'قيد الانتظار'),
                'created_at' => optional($r->created_at)->format('Y-m-d'),
            ],
        );

        return ListExport::stream($request, $rows, [
            ['key' => 'id', 'label' => '#'],
            ['key' => 'custody_id', 'label' => 'العهدة'],
            ['key' => 'agent', 'label' => 'المندوب'],
            ['key' => 'requested_by', 'label' => 'مقدم الطلب'],
            ['key' => 'amount', 'label' => 'المبلغ', 'numeric' => true, 'total' => true],
            ['key' => 'reason', 'label' => 'السبب'],
            ['key' => 'status', 'label' => 'الحالة'],
            ['key' => 'created_at', 'label' => 'التاريخ'],
        ], 'custody-return-requests');
    }

    /** GET /api/v1/agent/transactions — my treasury movements (agent + custody owners) */
    public function agentTransactions(Request $request): JsonResponse
    {
        $user = $request->user();
        $custodies = Custody::where('agent_id', $user->id)->get();
        $active = $custodies->whereIn('status', ['active', 'accepted', 'partially_returned', 'closed']);

        $ids = $custodies->pluck('id');
        $paginator = ApiList::paginate(
            TreasuryTransaction::whereIn('custody_id', $ids),
            $request,
            sortable: ['date' => 'transaction_date', 'amount' => 'amount', 'type' => 'type', 'description' => 'description', 'user' => 'user_id', 'custody_id' => 'custody_id'],
            filters: ['type' => fn ($q, $v) => $q->where('type', $v)],
            // T7-07: declared allowlist — meta.filters drives the table UI
            filterable: [
                'type' => ['type' => 'select', 'column' => 'type', 'options' => fn () => [
                    ['value' => 'custody_out', 'label' => 'صرف عهدة'],
                    ['value' => 'custody_return', 'label' => 'رد عهدة'],
                    ['value' => 'custody_transfer_out', 'label' => 'تحويل عهدة'],
                    ['value' => 'expense', 'label' => 'مصروف'],
                    ['value' => 'recovery', 'label' => 'استرداد'],
                ]],
                'date' => ['type' => 'date-range', 'column' => 'transaction_date'],
                'amount' => ['type' => 'number-range', 'column' => 'amount'],
                'custody' => ['type' => 'text', 'column' => 'custody_id'],
            ],
        );
        $paginator->getCollection()->transform(fn ($t) => $this->transactionRow($t));

        return response()->json(ApiList::envelope($paginator, fn () => [
            'custodies_count' => $custodies->count(),
            'total_received' => number_format((float) ($active->sum('amount') + $active->sum('transferred_in')), 2, '.', ''),
            'total_spent' => number_format((float) $active->sum('spent'), 2, '.', ''),
            'total_returned' => number_format((float) $active->sum('returned'), 2, '.', ''),
            'transferred_in' => number_format((float) $active->sum('transferred_in'), 2, '.', ''),
            'transferred_out' => number_format((float) $active->sum('transferred_out'), 2, '.', ''),
            'remaining' => number_format((float) $active->sum(fn ($c) => $c->getRemainingBalance()), 2, '.', ''),
        ]));
    }

    /**
     * GET /api/v1/agent/transactions/export?format=xlsx|pdf|csv (T7-06) —
     * the SAME query/filters as agentTransactions(), own rows only.
     */
    public function agentTransactionsExport(Request $request): StreamedResponse
    {
        $user = $request->user();
        $ids = Custody::where('agent_id', $user->id)->pluck('id');

        $rows = ListExport::rows(
            $request,
            TreasuryTransaction::whereIn('custody_id', $ids)->orderByDesc('transaction_date')->orderByDesc('id'),
            ['date' => 'transaction_date', 'amount' => 'amount', 'type' => 'type', 'description' => 'description', 'user' => 'user_id', 'custody_id' => 'custody_id'],
            [
                'type' => ['type' => 'select', 'column' => 'type', 'options' => fn () => [
                    ['value' => 'custody_out', 'label' => 'صرف عهدة'],
                    ['value' => 'custody_return', 'label' => 'رد عهدة'],
                    ['value' => 'custody_transfer_out', 'label' => 'تحويل عهدة'],
                    ['value' => 'expense', 'label' => 'مصروف'],
                    ['value' => 'recovery', 'label' => 'استرداد'],
                ]],
                'date' => ['type' => 'date-range', 'column' => 'transaction_date'],
                'amount' => ['type' => 'number-range', 'column' => 'amount'],
                'custody' => ['type' => 'text', 'column' => 'custody_id'],
            ],
            filters: ['type' => fn ($q, $v) => $q->where('type', $v)],
            row: fn ($t) => $this->transactionRow($t),
        )->map(fn (array $t) => [
            'date' => ($t['date'] ?? '') !== '' ? substr((string) $t['date'], 0, 10) : '',
            'type' => $this->transactionTypeLabel((string) $t['type']),
            'custody_id' => $t['custody_id'] !== null ? '#' . $t['custody_id'] : '',
            'description' => $t['description'],
            'user' => $t['user'],
            'amount' => (float) $t['amount'],
        ]);

        return ListExport::stream($request, $rows, [
            ['key' => 'date', 'label' => 'التاريخ'],
            ['key' => 'type', 'label' => 'النوع'],
            ['key' => 'custody_id', 'label' => 'العهدة'],
            ['key' => 'description', 'label' => 'البيان'],
            ['key' => 'user', 'label' => 'بواسطة'],
            ['key' => 'amount', 'label' => 'المبلغ', 'numeric' => true, 'total' => true],
        ], 'my-movements');
    }

    /** GET /api/v1/user-custodies — custodies with balance for the expense form (T27) */
    public function userCustodies(Request $request): JsonResponse
    {
        $user = $request->user();

        // scope=filter: every custody by number and agent, for the expenses list's filter
        if ($request->query('scope') === 'filter') {
            $this->authorize('view_all_expenses');

            return response()->json(['data' => Custody::with('agent:id,name')->orderBy('id')->get(['id', 'agent_id'])
                ->map(fn (Custody $c) => ['id' => $c->id, 'agent' => $c->agent?->name])]);
        }

        // scope=spend: what the expense form offers (ExpenseController::create) — a manager or an
        // accountant spends from any custody, everyone else from their own
        $everyCustody = $request->query('scope') === 'spend'
            && ! $user->hasRole('مندوب')
            && $user->can('spend_money');

        $custodies = Custody::query()
            ->when(! $everyCustody, fn ($q) => $q->where('agent_id', $user->id))
            ->when($everyCustody, fn ($q) => $q->with('agent:id,name')->orderBy('id'))
            ->whereIn('status', ['accepted', 'active', 'partially_returned', 'closed'])
            ->get()
            ->map(function ($custody) use ($everyCustody) {
                $remaining = (float) $custody->getRemainingBalance();

                return $remaining > 0 ? [
                    'id' => $custody->id,
                    'reason' => $custody->notes ?: 'عهدة #' . $custody->id,
                    'agent' => $everyCustody ? $custody->agent?->name : null,
                    'amount' => number_format((float) $custody->amount, 2, '.', ''),
                    'remaining' => number_format($remaining, 2, '.', ''),
                    // T27: إجمالي المتاح لو اختار المستخدم هذه العهدة (هي أولاً ثم بقية عهداته)
                    'total_available' => number_format($this->service->totalAvailableForCustody($custody->id), 2, '.', ''),
                ] : null;
            })->filter()->values();

        return response()->json(['data' => $custodies]);
    }

    // ── row mappers ──────────────────────────────────────────────

    private function row(Custody $c): array
    {
        return [
            'id' => $c->id,
            'agent' => $c->agent?->name,
            'treasury' => $c->treasury?->name,
            'treasury_id' => $c->treasury_id,
            'amount' => number_format((float) $c->amount, 2, '.', ''),
            'transferred_in' => number_format((float) $c->transferred_in, 2, '.', ''),
            'transferred_out' => number_format((float) $c->transferred_out, 2, '.', ''),
            'spent' => number_format((float) $c->spent, 2, '.', ''),
            'returned' => number_format((float) $c->returned, 2, '.', ''),
            'pending_return' => number_format((float) $c->pending_return, 2, '.', ''),
            'frozen' => number_format((float) $c->pending_transfer_out, 2, '.', ''),
            'remaining' => number_format((float) $c->getRemainingBalance(), 2, '.', ''),
            'spent_percent' => ((float) $c->amount + (float) $c->transferred_in) > 0
                ? (int) round(((float) $c->spent / ((float) $c->amount + (float) $c->transferred_in)) * 100)
                : 0,
            'status' => $c->status,
            'status_detail' => $c->status_detail,
            'initiated_by' => $c->initiated_by,
            'notes' => $c->notes,
            'created_at' => $c->created_at?->toIso8601ZuluString(),
        ];
    }

    private function detail(Custody $c): array
    {
        return $this->row($c) + [
            // the page shows the agent's own actions (accept, receive, transfer, return) to this user
            'agent_id' => (int) $c->agent_id,
            'owns_return_decision' => $this->ownsReturnDecision($c, (int) auth()->id()),
            'accountant' => $c->accountant?->name,
            'accepted_at' => $c->accepted_at?->toIso8601ZuluString(),
            'received_at' => $c->received_at?->toIso8601ZuluString(),
            'returned_at' => $c->returned_at?->toIso8601ZuluString(),
        ];
    }

    private function transferRow(\App\Models\CustodyTransfer $t): array
    {
        return [
            'id' => $t->id,
            'custody_id' => $t->custody_id,
            'treasury_id' => $t->custody?->treasury_id,
            'sender' => $t->fromAgent?->name,
            'receiver' => $t->toAgent?->name,
            'amount' => number_format((float) $t->amount, 2, '.', ''),
            'status' => $t->status,
            'notes' => $t->notes,
            'created_at' => $t->created_at?->toIso8601ZuluString(),
            // T6-80: المرسل (أو المدير) يمكنه إلغاء تحويله المعلق
            'can_cancel' => $t->status === 'pending'
                && ((int) $t->from_agent_id === (int) auth()->id() || auth()->user()?->hasRole('مدير')),
        ];
    }

    /** a ledger line with who gave and who received, as on the Blade ledger */
    private function movementRow(TreasuryTransaction $t): array
    {
        $agent = $t->custody?->agent?->name;
        $treasury = $t->custody?->treasury?->name;
        [$from, $to] = match ($t->type) {
            'custody_out' => [$treasury, $agent],
            'custody_return', 'recovery' => [$agent, $treasury],
            'custody_transfer_out' => [$t->custodyTransfer?->fromAgent?->name, $t->custodyTransfer?->toAgent?->name],
            'expense', 'custody_close' => [$agent, null],
            default => [null, null],
        };

        return $this->transactionRow($t) + [
            'from_party' => $from,
            'to_party' => $to,
            'expense_id' => $t->type === 'expense' ? $t->expense_id : null,
        ];
    }

    private function transactionRow(TreasuryTransaction $t): array
    {
        return [
            'id' => $t->id,
            'type' => $t->type,
            'amount' => number_format((float) $t->amount, 2, '.', ''),
            'description' => $t->description,
            'user' => $t->user?->name,
            'date' => $t->transaction_date?->toIso8601ZuluString(),
            'custody_id' => $t->custody_id,
        ];
    }
}
