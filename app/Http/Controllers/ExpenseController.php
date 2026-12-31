<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Expense;
use App\Models\Custody;
use App\Models\SocialCase;
use App\Models\ExpenseCategory;
use App\Models\ExpenseItem;
use App\Models\Treasury;
use App\Models\TreasuryTransaction;
use App\Services\TreasuryService;
use App\Services\ExpenseEditRequestService;
use App\Support\LineItemsSanitizer;
use App\Support\ExpenseDirectionRule;
use App\Services\ActivityLogService;
use App\Services\NotificationService;
use Yajra\DataTables\DataTables;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class ExpenseController extends Controller
{
    public function __construct(private TreasuryService $service, private ExpenseEditRequestService $editRequestService) {}

    /**
     * T28 rev2: صرف من عهدة بلا صلاحية spend_money
     * مسموح أيضاً لمن يملك عهدة واحدة على الأقل بحالة قابلة للصرف (غير المشرف) —
     * مثل الباحث الذي استلم عهدة عبر الاستلام الخارجي؛ يصرف من عهدته ويردها كالمندوب
     */
    private function authorizeSpending(): void
    {
        $user = auth()->user();
        if ($user->can('spend_money')) {
            return;
        }

        $ownsSpendableCustody = !$user->hasRole('مشرف')
            && Custody::where('agent_id', $user->id)
                ->whereIn('status', ['accepted', 'active', 'partially_returned'])
                ->exists();

        if ($ownsSpendableCustody) {
            return;
        }

        $this->authorize('spend_money');
    }

    /**
     * T28 rev2: هل نطاق المستخدم مقتصر على عهداته فقط؟
     * (المندوب كالمعتاد، وأيضاً من لا يملك spend_money ودخل عبر امتلاكه عهدة)
     */
    private function restrictedToOwnCustodies($user): bool
    {
        return $user->hasRole('مندوب') || !$user->can('spend_money');
    }

    public function index()
    {
        $user = auth()->user();

        // المدير والمحاسب يرون كل المصروفات
        if ($user->can('view_all_expenses')) {
            // T31: عهد التصفية — كل العهد بلا استثناء (تصفية على التاريخ كله)
            $custodiesForFilter = Custody::with('agent:id,name')
                ->orderBy('id')
                ->get(['id', 'agent_id']);

            return view('expenses.modern', compact('custodiesForFilter'));
        }

        // المندوب يُوجَّه لصفحة مصروفاته الخاصة
        return redirect()->route('expenses.agent');
    }

    public function create()
    {
        $this->authorizeSpending();

        // Get custodies based on user role
        $user = auth()->user();
        if ($this->restrictedToOwnCustodies($user)) {
            // المندوب، ومالك العهدة عبر الاستلام الخارجي (T28 rev2): عهداته الخاصة فقط
            $custodies = Custody::where('agent_id', $user->id)
                ->whereIn('status', ['accepted', 'active', 'partially_returned', 'closed'])
                ->get();
        } else {
            // Managers and accountants see ALL custodies that are active
            $custodies = Custody::whereIn('status', ['accepted', 'active', 'partially_returned', 'closed'])
                ->get();
        }

        // إظهار العهد ذات رصيد متبقٍ فقط (رصيد صفر = مخفية من القائمة)
        $custodies = $custodies
            ->filter(fn($custody) => round((float) $custody->getRemainingBalance(), 2) > 0)
            ->values();

        // T27: إجمالي المتاح لكل عهدة (هي أولاً ثم بقية عهدات مالكها) لعرضه في النموذج
        $custodies->each(function ($c) {
            $c->total_available = $this->service->totalAvailableForCustody($c->id);
        });

        $cases = SocialCase::where('status', 'approved')->get();
        $categoryRoots = ExpenseCategory::roots()->active()->ordered()->get();

        // Check if current user is accountant (محاسب) - can spend from treasury
        $canSpendFromTreasury = $user->hasRole('محاسب') || $user->hasRole('مدير');

        // Get treasuries for display when spending from treasury
        $treasuries = [];
        if ($canSpendFromTreasury) {
            $treasuries = Treasury::all();
        }

        return view('expenses.modern-create', compact('custodies', 'cases', 'categoryRoots', 'canSpendFromTreasury', 'treasuries'));
    }

    public function store(Request $request)
    {
        $this->authorizeSpending();

        try {
            // Determine source (default to custody)
            $source = $request->input('source', 'custody');

            if ($source === 'treasury') {
                // Direct treasury spending (for accountants)
                $this->authorize('direct_spend_from_treasury');

                // Get selected treasury
                $treasuryId = $request->input('treasury_id');
                if (!$treasuryId) {
                    return back()->withInput()->with('error', 'يجب اختيار خزينة');
                }

                $treasury = Treasury::findOrFail($treasuryId);
                $treasuryBalance = $treasury->balance;

                $rules = [
                    'amount' => 'required|numeric|min:0.01|max:' . min($treasuryBalance, 1000000),
                    'expense_category_id' => 'required|exists:expense_categories,id',
                    'expense_type' => 'required|in:social_case,general',
                    'description' => 'required|string|max:500',
                    'location' => 'nullable|string',
                    'social_case_id' => 'nullable|exists:social_cases,id',
                    'expense_item_id' => 'nullable|exists:expense_items,id',
                    'expense_date' => 'required|date',
                    'attachment' => 'nullable|file|mimes:pdf,jpg,jpeg,png,doc,docx|max:2048',
                ];

                // If expense type is social_case, social_case_id is required
                if ($request->expense_type === 'social_case') {
                    $rules['social_case_id'] = 'required|exists:social_cases,id';
                }

                $request->validate($rules, [
                    'amount.max' => 'المبلغ المدخل يتجاوز رصيد الخزينة. الحد الأقصى: ' . number_format($treasuryBalance, 2) . ' ج.م',
                    'attachment.max' => 'حجم الملف يجب أن يكون أقل من 2 ميجابايت',
                    'attachment.mimes' => 'الملفات المسموحة فقط: PDF, JPG, PNG, DOC, DOCX',
                ]);

                // T30: التوجيه المحاسبي إلزامي حتى آخر مستوى
                ExpenseDirectionRule::assertComplete(
                    (int) $request->input('expense_category_id') ?: null,
                    $request->filled('expense_item_id') ? (int) $request->expense_item_id : null
                );

                // Handle file upload
                $attachmentPath = null;
                if ($request->hasFile('attachment')) {
                    $attachmentPath = $request->file('attachment')->store('expense_attachments');
                }

                $lineItems = LineItemsSanitizer::fromRequest($request);

            $expense = $this->service->recordDirectExpenseFromTreasury(
                $treasuryId,
                auth()->id(),
                $request->amount,
                $request->expense_category_id,
                $request->expense_item_id,
                $request->description,
                $request->location,
                $request->social_case_id,
                $attachmentPath,
                $request->expense_type,
                $lineItems,
                $request->expense_date
            );

            ActivityLogService::created($expense, 'تم تسجيل مصروف جديد بمبلغ ' . number_format($request->amount, 2) . ' ج.م');

            // Send notification to managers and accountants for review
            $user = auth()->user();
            $notificationMessage = "المستخدم: {$user->name} - سجل مصروفاً بمبلغ " . number_format($request->amount, 2) . " ج.م من الخزينة - الوصف: {$request->description}";
            NotificationService::notifyByRoles(['مدير', 'محاسب'], 'مصروف جديد للمراجعة', $notificationMessage, 'warning', $expense->id, 'expense');
            } else {
                // Custody spending - the custody must be selected explicitly

                $custody = Custody::findOrFail($request->input('custody_id'));

                // المندوب ومالك العهدة عبر الاستلام الخارجي (T28 rev2) يصرفان من عهداتهما فقط
                if ($this->restrictedToOwnCustodies(auth()->user()) && $custody->agent_id !== auth()->id()) {
                    return back()->withInput()->with('error', 'غير مصرح لك بالصرف من هذه العهدة');
                }
                // Managers and accountants can spend from any custody

                // T27: الحد الأقصى = إجمالي المتاح عبر عهدات المندوب (المختارة أولاً ثم بقية عهداته)
                $maxAmount = $this->service->totalAvailableForCustody($custody->id);

                $rules = [
                    'custody_id' => 'required|exists:custodies,id',
                    'amount' => 'required|numeric|min:0.01|max:' . $maxAmount,
                    'expense_category_id' => 'required|exists:expense_categories,id',
                    'expense_type' => 'required|in:social_case,general',
                    'description' => 'required|string|max:500',
                    'location' => 'nullable|string',
                    'social_case_id' => 'nullable|exists:social_cases,id',
                    'expense_item_id' => 'nullable|exists:expense_items,id',
                    'expense_date' => 'required|date',
                    'attachment' => 'nullable|file|mimes:pdf,jpg,jpeg,png,doc,docx|max:2048',
                ];

                // If expense type is social_case, social_case_id is required
                if ($request->expense_type === 'social_case') {
                    $rules['social_case_id'] = 'required|exists:social_cases,id';
                }

                $request->validate($rules, [
                    'amount.max' => 'المبلغ المدخل يتجاوز إجمالي الرصيد المتاح في عهداتك (قد يوزَّع المبلغ على أكثر من عهدة). الحد الأقصى: ' . number_format($maxAmount, 2) . ' ج.م',
                    'attachment.max' => 'حجم الملف يجب أن يكون أقل من 2 ميجابايت',
                    'attachment.mimes' => 'الملفات المسموحة فقط: PDF, JPG, PNG, DOC, DOCX',
                ]);

                // T30: التوجيه المحاسبي إلزامي حتى آخر مستوى
                ExpenseDirectionRule::assertComplete(
                    (int) $request->input('expense_category_id') ?: null,
                    $request->filled('expense_item_id') ? (int) $request->expense_item_id : null
                );

                // Handle file upload
                $attachmentPath = null;
                if ($request->hasFile('attachment')) {
                    $attachmentPath = $request->file('attachment')->store('expense_attachments');
                }

                $lineItems = LineItemsSanitizer::fromRequest($request);

                $expense = $this->service->recordExpenseWithItems(
                    $request->custody_id,
                    auth()->id(),
                    $request->amount,
                    $request->expense_category_id,
                    $request->expense_item_id,
                    $request->description,
                    $request->location,
                    $request->social_case_id,
                    $attachmentPath,
                    $request->expense_type,
                    $lineItems,
                    $request->expense_date
                );

                ActivityLogService::created($expense, 'تم تسجيل مصروف جديد بمبلغ ' . number_format($request->amount, 2) . ' ج.م');

                // Send notification to managers and accountants for review
                $user = auth()->user();
                $notificationMessage = "المستخدم: {$user->name} - سجل مصروفاً بمبلغ " . number_format($request->amount, 2) . " ج.م - الوصف: {$request->description}";
                NotificationService::notifyByRoles(['مدير', 'محاسب'], 'مصروف جديد للمراجعة', $notificationMessage, 'warning', $expense->id, 'Expense');
            }

            return redirect()->route('expenses.agent')->with('success', 'تم تسجيل المصروف');
        } catch (\Illuminate\Validation\ValidationException $e) {
            // أخطاء التحقيق تُترك للافتراضي في Laravel: رجوع مع old + أخطاء الحقول
            throw $e;
        } catch (\Exception $e) {
            return back()->withInput()->with('error', 'حدث خطأ أثناء تسجيل المصروف: ' . $e->getMessage());
        }
    }

    public function show(Expense $expense)
    {
        $expense->load(['user', 'custody', 'socialCase', 'category.parent.parent', 'item.category.parent.parent']);
        return view('expenses.modern-show', compact('expense'));
    }

    public function edit(Expense $expense)
    {
        $user = auth()->user();

        // فقط المحاسب والمدير يقدروا يعدلوا مباشرة
        if (!$user->hasRole('محاسب') && !$user->hasRole('مدير')) {
            abort(403, 'المندوبون يجب أن يستخدموا نظام طلبات التعديل');
        }

        // إذا كان المصروف معتمداً، فقط المدير يقدر يعدل
        if ($expense->isApproved() && !$user->hasRole('مدير')) {
            abort(403, 'المصروفات المعتمدة لا يمكن تعديلها إلا من قِبَل المدير');
        }

        $cases = SocialCase::where('status', 'approved')->get();
        $categoryRoots = ExpenseCategory::roots()->active()->ordered()->get();

        // T27: توزيع المصروف على العهدات — النموذج يعرضه ويوضح أن تغيير المبلغ يعيد التوزيع
        $custodySplit = $expense->custodies()->get();

        return view('expenses.modern-edit', compact('expense', 'cases', 'categoryRoots', 'custodySplit'));
    }

    public function update(Request $request, Expense $expense)
    {
        try {
            $user = auth()->user();

            // فقط المحاسب والمدير يقدروا يعدلوا مباشرة
            if (!$user->hasRole('محاسب') && !$user->hasRole('مدير')) {
                abort(403, 'غير مصرح لك بهذا الإجراء');
            }

            // إذا كان المصروف معتمداً، فقط المدير يقدر يعدل
            if ($expense->isApproved() && !$user->hasRole('مدير')) {
                abort(403, 'المصروفات المعتمدة لا يمكن تعديلها إلا من قِبَل المدير');
            }

            $rules = [
                'expense_category_id' => 'required|exists:expense_categories,id',
                'expense_type'        => 'required|in:social_case,general',
                'amount'              => 'required|numeric|min:0.01|max:1000000',
                'description'         => 'required|string|max:500',
                'location'            => 'nullable|string|max:255',
                'social_case_id'      => 'nullable|exists:social_cases,id',
                'expense_date'        => 'required|date',
                'attachment'          => 'nullable|file|mimes:pdf,jpg,jpeg,png,doc,docx|max:2048',
                'remove_attachment'   => 'nullable|boolean',
                'expense_item_id'     => 'nullable|exists:expense_items,id',
            ];

            if ($request->expense_type === 'social_case') {
                $rules['social_case_id'] = 'required|exists:social_cases,id';
            }

            $request->validate($rules, [
                'expense_category_id.required' => 'يجب اختيار فئة المصروف',
                'expense_category_id.exists' => 'الفئة المختارة غير موجودة',
                'attachment.max'   => 'حجم الملف يجب أن يكون أقل من 2 ميجابايت',
                'attachment.mimes' => 'الملفات المسموحة فقط: PDF, JPG, PNG, DOC, DOCX',
            ]);

            // T30: التوجيه المحاسبي إلزامي حتى آخر مستوى (يشمل قاعدة البند T2)
            ExpenseDirectionRule::assertComplete(
                (int) $request->input('expense_category_id') ?: null,
                $request->filled('expense_item_id') ? (int) $request->expense_item_id : null
            );

            // عند إرسال بند: التحقق أنه ينتمي للفئة المختارة
            $itemId = $request->filled('expense_item_id') ? (int) $request->expense_item_id : null;
            if ($itemId !== null) {
                $itemBelongsToCategory = \App\Models\ExpenseItem::where('id', $itemId)
                    ->where('expense_category_id', $request->expense_category_id)
                    ->exists();
                if (!$itemBelongsToCategory) {
                    throw \Illuminate\Validation\ValidationException::withMessages([
                        'expense_item_id' => 'البند المختار لا ينتمي إلى الفئة المختارة',
                    ]);
                }
            }

            // مقارنة المبالغ بعد التقريب لخانتين عشريتين (لا مقارنة floats مباشرة)
            $oldAmount = round((float) $expense->amount, 2);
            $newAmount = round((float) $request->amount, 2);
            $amountChanged = $oldAmount !== $newAmount;

            // عدد صفوف pivot للمصروف (التوزيع على العهد)
            $pivotCustodies = $expense->custodies()->get();
            // T27: موزَّع على أكثر من عهدة — تغيير مبلغه يُعيد توزيعه على العهدات (لا عهدة متأثرة وحيدة)
            $isDistributed = $pivotCustodies->count() > 1;

            // العهدة المتأثرة فعلياً: صف pivot واحد إن وُجد، وإلا custody_id (مصروفات سريعة وغيرها)
            $affectedCustodyId = $pivotCustodies->count() === 1
                ? $pivotCustodies->first()->id
                : ($isDistributed ? null : $expense->custody_id);

            // رفع المرفق الجديد إذا وُجد (خارج المعاملة)، أو حذف المرفق الحالي إذا طُلب ذلك ولم يُرفع بديل
            $oldAttachment = $expense->attachment;
            $attachmentPath = $expense->attachment;
            if ($request->hasFile('attachment')) {
                $attachmentPath = $request->file('attachment')->store('expense_attachments');
            } elseif ($request->boolean('remove_attachment') && $expense->attachment) {
                $attachmentPath = null;
            }

            // نصيب كل عهدة قبل التوزيع الجديد وبعده (يُملأ فقط لمصروف موزَّع تغيّر مبلغه)
            $redistribution = null;

            DB::transaction(function () use ($expense, $request, $itemId, $oldAmount, $newAmount, $amountChanged, $affectedCustodyId, $pivotCustodies, $attachmentPath, $isDistributed, &$redistribution) {
                // المبلغ المقروء قبل المعاملة هو أساس الفرق: إن غيّره تعديل آخر في نفس اللحظة لا يُطبق الفرق مرتين
                $liveAmount = Expense::where('id', $expense->id)->lockForUpdate()->value('amount');
                if ($liveAmount === null || round((float) $liveAmount, 2) !== $oldAmount) {
                    throw new \Exception('تم تعديل هذا المصروف للتو. يرجى تحديث الصفحة والمحاولة مرة أخرى');
                }

                if ($isDistributed && $amountChanged) {
                    // T27: تحرير الحصص وإعادة توزيع المبلغ الجديد بنفس قاعدة التسجيل
                    $redistribution = $this->service->redistributeExpenseAmount(
                        $expense,
                        $newAmount,
                        (int) auth()->id(),
                        (int) $request->expense_category_id,
                        $itemId
                    );
                }

                if ($amountChanged) {
                    // صرف مباشر من الخزينة: الفرق يُخصم من رصيدها أو يعود إليه
                    $this->service->changeTreasuryExpenseAmount($expense, $newAmount);
                }

                if ($affectedCustodyId && $amountChanged) {
                    $diff = round($newAmount - $oldAmount, 2);

                    // قفل العهدة المتأثرة داخل المعاملة
                    $custody = Custody::where('id', $affectedCustodyId)->lockForUpdate()->first();
                    if (!$custody) {
                        throw new \Exception('العهدة المرتبطة بالمصروف غير موجودة');
                    }

                    if ($diff > 0) {
                        // حارس صريح لحالة العهدة: لا زيادة على عهدة مرفوضة/ملغاة/معلقة
                        if (!in_array($custody->status, ['accepted', 'active', 'partially_returned'])) {
                            throw new \Exception('لا يمكن زيادة مبلغ مصروف مرتبط بعهدة في حالة "' . $custody->status . '" (عهدة #' . $custody->id . ')');
                        }

                        $remaining = round((float) $custody->getRemainingBalance(), 2);
                        if ($diff > $remaining) {
                            throw new \Exception('الزيادة المطلوبة في المبلغ (' . number_format($diff, 2) . ' ج.م) تتجاوز الرصيد المتبقي للعهدة #' . $custody->id . ' (' . number_format($remaining, 2) . ' ج.م)');
                        }
                    }

                    // تطبيق الفرق على spent
                    $custody->increment('spent', $diff);

                    // تحديث مبلغ صف pivot إن وُجد
                    if ($pivotCustodies->count() === 1) {
                        $expense->custodies()->updateExistingPivot($custody->id, ['amount' => $newAmount]);
                    }

                    // تحديث حركة الخزينة المرتبطة إن وُجدت (المصروفات الجديدة بعد T13)
                    $transaction = TreasuryTransaction::where('expense_id', $expense->id)->first();
                    if ($transaction) {
                        $transaction->update(['amount' => $newAmount]);
                    }

                    // إغلاق العهدة إذا وصل رصيدها للصفر (لا يتم فتح عهدة مغلقة تلقائياً)
                    if ($custody->fresh()->getRemainingBalance() <= 0 && (float) $custody->fresh()->pending_transfer_out <= 0 && $custody->status !== 'closed') {
                        $custody->update(['status' => 'closed']);
                        TreasuryTransaction::create([
                            'treasury_id' => $custody->treasury_id,
                            'type' => 'custody_close',
                            'amount' => 0,
                            'description' => "إقفال عهدة #$custody->id للمندوب {$custody->agent->name} (رصيد صفر)",
                            'user_id' => auth()->id(),
                            'custody_id' => $custody->id,
                            'transaction_date' => now(),
                        ]);
                    }
                }

                // لقطة البيانات الأصلية قبل التعديل + التغييرات الفعلية فقط (أثر تدقيق للتعديل المباشر)
                $originalData = [
                    'amount' => $expense->amount,
                    'description' => $expense->description,
                    'location' => $expense->location,
                    'expense_category_id' => $expense->expense_category_id,
                    'expense_category_name' => $expense->category?->name,
                    'expense_category_path' => $expense->category?->full_path,
                    'expense_item_id' => $expense->expense_item_id,
                    'expense_item_name' => $expense->item?->name,
                    'social_case_id' => $expense->social_case_id,
                    'social_case_name' => $expense->socialCase?->name,
                    'attachment' => $expense->attachment,
                    'expense_date' => $expense->expense_date?->toDateString(),
                    'line_items' => $expense->line_items,
                    'type' => $expense->type,
                ];

                $newLineItems = $request->has('line_items')
                    ? LineItemsSanitizer::fromRequest($request)
                    : $expense->line_items;
                $newSocialCaseId = $request->expense_type === 'social_case' ? $request->social_case_id : null;
                $newExpenseDate = Carbon::parse($request->expense_date)->toDateString();

                $requestedChanges = [];
                if ($amountChanged) {
                    $requestedChanges['amount'] = $newAmount;
                }
                if ($expense->description !== $request->description) {
                    $requestedChanges['description'] = $request->description;
                }
                if ($expense->location !== $request->location) {
                    $requestedChanges['location'] = $request->location;
                }
                if ((int) $expense->expense_category_id !== (int) $request->expense_category_id) {
                    $requestedChanges['expense_category_id'] = (int) $request->expense_category_id;
                }
                if (($expense->expense_item_id ?? null) != ($itemId ?? null)) {
                    $requestedChanges['expense_item_id'] = $itemId;
                }
                if (($expense->social_case_id ?? null) != ($newSocialCaseId ?? null)) {
                    $requestedChanges['social_case_id'] = $newSocialCaseId;
                }
                if ($attachmentPath !== $expense->attachment) {
                    $requestedChanges['attachment'] = $attachmentPath;
                }
                if ($expense->expense_date?->toDateString() !== $newExpenseDate) {
                    $requestedChanges['expense_date'] = $newExpenseDate;
                }
                if ($newLineItems != ($expense->line_items ?? [])) {
                    $requestedChanges['line_items'] = $newLineItems;
                }
                if ($expense->type !== $request->expense_type) {
                    $requestedChanges['type'] = $request->expense_type;
                }

                $this->editRequestService->recordDirectEditAudit($expense, auth()->user(), $originalData, $requestedChanges);

                $expense->update([
                    'expense_category_id' => $request->expense_category_id,
                    'expense_item_id'     => $itemId,
                    'line_items'          => $request->has('line_items')
                        ? LineItemsSanitizer::fromRequest($request)
                        : $expense->line_items,
                    'type'                => $request->expense_type,
                    'amount'              => $newAmount,
                    'description'         => $request->description,
                    'location'            => $request->location,
                    'social_case_id'      => $request->expense_type === 'social_case' ? $request->social_case_id : null,
                    'expense_date'        => $request->expense_date,
                    'attachment'          => $attachmentPath,
                    'is_quick_expense'    => false, // Mark as no longer a quick expense after editing
                    'approval_status'     => 'pending_edit', // Reset to pending edit
                ]);
            });

            // أثر إعادة التوزيع يُسجَّل مع التعديل: نصيب كل عهدة قبل التغيير وبعده
            ActivityLogService::updated(
                $expense,
                'تم تعديل المصروف #' . $expense->id . ' (المبلغ: ' . number_format($newAmount, 2) . ' ج.م)',
                $redistribution ? ['custody_redistribution' => $redistribution] : null
            );

            // بعد نجاح المعاملة فقط: حذف الملف القديم من القرص إن تغير المرفق ولم يعد يشير إليه سجل آخر
            if ($oldAttachment && $oldAttachment !== $attachmentPath) {
                \App\Support\AttachmentFileCleanup::deleteIfUnreferenced($oldAttachment, $expense->id);
            }

            return redirect()->route('expenses.show', $expense)
                ->with('success', 'تم تعديل المصروف بنجاح');
        } catch (\Illuminate\Validation\ValidationException $e) {
            // أخطاء التحقيق تُترك للافتراضي في Laravel: رجوع مع old + أخطاء الحقول
            throw $e;
        } catch (\Exception $e) {
            return back()->withInput()->with('error', 'حدث خطأ أثناء تعديل المصروف: ' . $e->getMessage());
        }
    }

    public function agentExpenses()
    {
        $user = auth()->user();

        // Check if user is agent (مندوب)
        if (!$user->hasRole('مندوب')) {
            abort(403, 'Unauthorized');
        }

        // Get agent's custodies
        $custodies = Custody::where('agent_id', $user->id)->pluck('id');

        // Get all expenses for agent's custodies OR expenses created by this agent
        $expenses = Expense::where(function($q) use ($custodies, $user) {
            $q->whereIn('custody_id', $custodies)
              ->orWhere('user_id', $user->id);  // Include expenses created by this user
        })->get();

        $totalExpenses = $expenses->sum('amount');
        $expenseCount = $expenses->count();
        $generalExpenseCount = $expenses->where('type', 'general')->count();
        $socialCaseExpenseCount = $expenses->where('type', 'social_case')->count();

        return view('expenses.agent-modern', compact('totalExpenses', 'expenseCount', 'generalExpenseCount', 'socialCaseExpenseCount'));
    }

    public function tableData(Request $request)
    {
        $this->authorize('view_all_expenses');

        $query = Expense::with(['user', 'custody', 'socialCase', 'reviewer', 'category.parent.parent', 'item.category.parent.parent']);

        // Date range filter - use created_at to match reports page
        if ($request->filled('date_from')) {
            $query->whereDate('created_at', '>=', $request->date_from);
        }
        if ($request->filled('date_to')) {
            $query->whereDate('created_at', '<=', $request->date_to);
        }

        // Type filter
        if ($request->filled('type_filter')) {
            $query->where('type', $request->type_filter);
        }

        // Review status filter
        if ($request->filled('reviewed_filter')) {
            if ($request->reviewed_filter === 'reviewed') {
                $query->whereNotNull('reviewed_at');
            } else {
                $query->whereNull('reviewed_at');
            }
        }

        // User filter (name search)
        if ($request->filled('user_filter')) {
            $query->whereHas('user', fn($q) => $q->where('name', 'like', '%' . $request->user_filter . '%'));
        }

        // T31: التوجيه المحاسبي — العقدة المختارة وكل ما تحتها (المساعد المشترك)
        if ($request->boolean('no_direction')) {
            $query->whereNull('expense_category_id')->whereNull('expense_item_id');
        } elseif ($request->filled('category_id') || $request->filled('item_id')) {
            $query->inDirection(
                $request->filled('category_id') ? (int) $request->category_id : null,
                $request->filled('item_id') ? (int) $request->item_id : null
            );
        }

        // T31: العهدة — المصروف المرتبط بها مباشرة أو عبر جدول التوزيع expense_custody (T27)
        if ($request->filled('custody_id')) {
            $custodyId = (int) $request->custody_id;
            $query->where(function ($q) use ($custodyId) {
                $q->where('custody_id', $custodyId)
                    ->orWhereHas('custodies', fn($qc) => $qc->where('custodies.id', $custodyId));
            });
        }

        // T31: نطاق المبلغ — شامل الحدين، مقارنة على خانتين عشريتين
        if ($request->filled('amount_from')) {
            $query->where('amount', '>=', round((float) $request->amount_from, 2));
        }
        if ($request->filled('amount_to')) {
            $query->where('amount', '<=', round((float) $request->amount_to, 2));
        }

        // T31: إجمالي مبالغ النتيجة المصفاة (قبل ترقيم DataTables)
        $filteredTotal = round((float) (clone $query)->sum('amount'), 2);

        // طلبات التعديل المعلقة باستعلام واحد مجمع (لا استعلام لكل صف)
        $user = auth()->user();
        $isAccountant = $user->hasRole('محاسب');
        $isManager = $user->hasRole('مدير');
        $pendingEditIds = \App\Models\ExpenseEditRequest::where('status', 'pending')
            ->distinct()->pluck('expense_id')->flip();

        return DataTables::of($query)
            ->addColumn('user_name', fn($row) => $row->user->name)
            ->addColumn('case_name', fn($row) => $row->socialCase->name ?? '-')
            ->addColumn('type_label', fn($row) => $row->type === 'social_case' ? 'حالة اجتماعية' : 'مصروف عام')
            ->addColumn('category_name', fn($row) => $row->category->name ?? '-')
            ->addColumn('expense_datetime', fn($row) => $row->expense_date ? $row->expense_date->toIso8601String() : '-')
            ->addColumn('item_direction', fn($row) => $row->accounting_path ?? 'غير محدد')
            ->addColumn('is_quick_expense', fn($row) => $row->is_quick_expense ?? false)
            ->addColumn('reviewed_label', fn($row) => $row->reviewed_at ? 'مراجع' : 'غير مراجع')
            ->addColumn('can_review', fn($row) => ($isAccountant || $isManager) && !$row->reviewed_at)
            ->addColumn('can_edit', fn($row) => ($isAccountant || ($isManager && $row->isApproved())) && !$pendingEditIds->has($row->id))
            ->addColumn('can_unreview', fn($row) => $isManager && $row->reviewed_at)
            ->addColumn('edit_url', fn($row) => route('expenses.edit', $row))
            ->addColumn('show_url', fn($row) => route('expenses.show', $row))
            ->addColumn('reviewer_name', fn($row) => $row->reviewer?->name)
            ->addColumn('reviewed_at_formatted', fn($row) => $row->reviewed_at?->toIso8601String())
            ->addColumn('has_direction', fn($row) => $row->expense_category_id !== null || $row->expense_item_id !== null)
            ->addColumn('items_count', fn($row) => is_array($row->line_items) && !isset($row->line_items['raw_text']) ? count($row->line_items) : 0)
            ->addColumn('first_item', fn($row) => is_array($row->line_items) && !isset($row->line_items['raw_text']) && isset($row->line_items[0]['description']) ? $row->line_items[0]['description'] : null)
            // هذه الأعمدة تُهرَّب من جهة العميل في دوال render (esc) — تُرسل خام لتجنب الإescaping المزدوج
            ->rawColumns(['item_direction', 'first_item', 'reviewer_name', 'reviewed_at_formatted'])
            ->filterColumn('user_name', fn($q, $k) => $q->whereHas('user', fn($q2) => $q2->where('name', 'like', "%$k%")))
            ->with('filtered_total', $filteredTotal)
            ->toJson();
    }

    public function agentExpensesData()
    {
        $user = auth()->user();

        // Check if user is agent (مندوب)
        if (!$user->hasRole('مندوب')) {
            abort(403, 'Unauthorized');
        }

        // Get agent's custodies
        $custodies = Custody::where('agent_id', $user->id)->pluck('id');

        // Get expenses for agent's custodies OR direct expenses by this user
        // Hide original quick expenses (those that are still marked as quick_expense and lack proper category/item)
        $expenses = Expense::with(['user', 'custody', 'socialCase', 'category.parent.parent', 'item.category.parent.parent'])
            ->where(function($q) use ($custodies, $user) {
                $q->whereIn('custody_id', $custodies)
                  ->orWhere(function($q2) use ($user) {
                      $q2->whereNull('custody_id')->where('user_id', $user->id);
                  });
            })
            // Show all non-quick expenses and all quick expenses (regardless of edit status)
            ->orderBy('created_at', 'desc')
            ->get();

        return DataTables::of($expenses)
            ->editColumn('expense_date', fn($row) => $row->expense_date?->toIso8601String() ?? null)
            ->addColumn('type_label', function($row) {
                if ($row->is_quick_expense) {
                    return 'مصروف سريع';
                } elseif ($row->social_case_id) {
                    return 'حالة اجتماعية';
                } else {
                    return 'مصروف عام';
                }
            })
            ->addColumn('category_path', fn($row) => $row->accounting_path ?? 'غير محدد')
            ->addColumn('case_name', fn($row) => $row->socialCase->name ?? '-')
            ->addColumn('expense_datetime', fn($row) => $row->expense_date ? $row->expense_date->toIso8601String() : '-')
            ->addColumn('is_quick_expense', fn($row) => $row->is_quick_expense ? 1 : 0)
            ->rawColumns(['type_label', 'category_path'])
            ->toJson();
    }

    public function downloadAttachment(Expense $expense)
    {
        // IDOR: attachments follow the expense-show policy (viewers of all or the owner)
        $user = auth()->user();
        abort_unless(
            $user->hasRole('مدير') || $user->hasRole('محاسب') || $user->hasRole('مشرف') || $expense->user_id === $user->id
                || $expense->custody?->agent_id === $user->id,
            403,
            'غير مصرح لك بتحميل مرفق هذا المصروف'
        );

        if (!$expense->attachment) {
            abort(404, 'لا يوجد مرفق لهذا المصروف');
        }

        // new uploads live on the private disk (app/private); older ones under app/ or app/public
        $filePath = collect([
            Storage::disk('local')->path($expense->attachment),
            storage_path('app/' . $expense->attachment),
            Storage::disk('public')->path($expense->attachment),
        ])->first(fn (string $path) => is_file($path));

        if ($filePath === null) {
            abort(404, 'الملف غير موجود');
        }

        return response()->download($filePath);
    }

    public function markReviewed(Request $request, Expense $expense)
    {
        $user = auth()->user();
        if (!$user->hasRole('محاسب') && !$user->hasRole('مدير')) {
            abort(403);
        }

        $isQuickExpense = $expense->is_quick_expense;
        // N-06: what the expense was before this review, so reviewUndo can put it back exactly
        $before = [
            'was_quick' => (bool) $isQuickExpense,
            'reviewed_by' => $expense->reviewed_by,
            'reviewed_at' => $expense->reviewed_at?->format('Y-m-d H:i:s'),
        ];

        $expense->update([
            'reviewed_by' => $user->id,
            'reviewed_at' => now(),
            'is_quick_expense' => false, // Convert quick expense to regular
        ]);

        // إشعار المندوب
        $notificationMessage = $isQuickExpense
            ? 'قام ' . $user->name . ' بمراجعة المصروف السريع رقم #' . $expense->id . ' وتحويله إلى مصروف عادي. أي تعديل تطلبه بعد المراجعة سينتظر موافقة المحاسب/المدير'
            : 'قام ' . $user->name . ' بمراجعة المصروف رقم #' . $expense->id . '. أي تعديل تطلبه بعد المراجعة سينتظر موافقة المحاسب/المدير';

        \App\Services\NotificationService::notifyUser(
            $expense->user_id,
            'تمت مراجعة مصروفك',
            $notificationMessage,
            'info',
            $expense->id,
            'expense'
        );

        $logMessage = $isQuickExpense
            ? 'تمت مراجعة المصروف السريع #' . $expense->id . ' وتحويله إلى مصروف عادي بواسطة ' . $user->name
            : 'تمت مراجعة المصروف #' . $expense->id . ' بواسطة ' . $user->name;

        ActivityLogService::reviewed($expense, $logMessage, $before);

        $message = $isQuickExpense
            ? 'تمت مراجعة المصروف وتحويله من مصروف سريع إلى مصروف عادي'
            : 'تمت مراجعة المصروف';

        if ($request->expectsJson()) {
            return response()->json(['success' => true, 'message' => $message]);
        }

        return back()->with('success', $message);
    }

    /**
     * إلغاء المراجعة - للمدير فقط (D5-a)
     * يفتح التعديل مرة أخرى دون إرجاع المصروف إلى حالة "سريع"
     */
    public function unreview(Request $request, Expense $expense)
    {
        $user = auth()->user();
        abort_unless($user->hasRole('مدير'), 403, 'فقط المدير يمكنه إلغاء المراجعة');

        if (!$expense->isReviewed()) {
            $message = 'هذا المصروف غير مراجع أصلاً';
            return $request->expectsJson()
                ? response()->json(['success' => false, 'message' => $message], 422)
                : back()->with('error', $message);
        }

        // N-06: who reviewed it and when, so unreviewUndo can put it back exactly
        $before = [
            'unreviewed' => true,
            'reviewed_by' => $expense->reviewed_by,
            'reviewed_at' => $expense->reviewed_at?->format('Y-m-d H:i:s'),
        ];

        $expense->update([
            'reviewed_by' => null,
            'reviewed_at' => null,
        ]);

        \App\Services\NotificationService::notifyUser(
            $expense->user_id,
            'تم فتح التعديل على مصروف',
            'قام المدير ' . $user->name . ' بإلغاء مراجعة المصروف رقم #' . $expense->id . ' - أصبح التعديل متاحاً مرة أخرى',
            'warning',
            $expense->id,
            'expense'
        );

        ActivityLogService::updated($expense, 'قام المدير ' . $user->name . ' بإلغاء مراجعة المصروف #' . $expense->id . ' وفتح التعديل مرة أخرى', $before);

        $message = 'تم إلغاء المراجعة وفتح التعديل على المصروف';

        if ($request->expectsJson()) {
            return response()->json(['success' => true, 'message' => $message]);
        }

        return back()->with('success', $message);
    }

    /**
     * كم تبقى مهلة التراجع عن مراجعة أو عن إلغائها (N-06). التوست يعرض زر
     * التراجع ثماني ثوان فقط؛ المهلة على الخادم أوسع لتغطي التأخير وإعادة الإرسال.
     */
    private const UNDO_WINDOW_MINUTES = 10;

    /**
     * التراجع عن مراجعة (N-06): يعيد المصروف إلى ما كان عليه قبل المراجعة —
     * بمن راجعه وفي أي وقت، وحالته "السريعة" إذا حُوّل — كما سُجّل في سجل النشاط
     * وقت المراجعة. للمراجع نفسه أو للمدير، وضمن المهلة فقط. (إلغاء المراجعة
     * العادي يبقى كما هو: للمدير، ودون إعادة المصروف إلى حالة "سريع".)
     */
    public function reviewUndo(Request $request, Expense $expense)
    {
        $user = auth()->user();
        abort_unless($user->hasRole('محاسب') || $user->hasRole('مدير'), 403);

        $entry = ActivityLog::where('subject_type', Expense::class)
            ->where('subject_id', $expense->id)
            ->where('event', 'reviewed')
            ->orderByDesc('id')
            ->first();
        $before = is_array($entry?->properties) ? $entry->properties : [];

        // the entry must describe the review that is still on the expense
        $isOwnReview = $entry !== null
            && (int) $entry->user_id === (int) $user->id
            && (int) $expense->reviewed_by === (int) $user->id;
        abort_unless($isOwnReview || $user->hasRole('مدير'), 403, 'فقط من راجع المصروف أو المدير يمكنه التراجع');

        $expired = $entry === null
            || !array_key_exists('was_quick', $before)
            || $entry->created_at?->lt(now()->subMinutes(self::UNDO_WINDOW_MINUTES));
        if ($expired) {
            $message = 'انتهت مهلة التراجع عن هذه المراجعة';
            return $request->expectsJson()
                ? response()->json(['success' => false, 'message' => $message, 'code' => 'review.undo_expired'], 422)
                : back()->with('error', $message);
        }

        $expense->update([
            'reviewed_by' => $before['reviewed_by'] ?? null,
            'reviewed_at' => $before['reviewed_at'] ?? null,
            'is_quick_expense' => (bool) $before['was_quick'],
        ]);

        // the agent was told the expense was reviewed — tell them it is not, when it no longer is
        if ($expense->fresh()->reviewed_at === null) {
            \App\Services\NotificationService::notifyUser(
                $expense->user_id,
                'تم التراجع عن مراجعة مصروف',
                'تم التراجع عن مراجعة المصروف رقم #' . $expense->id . ' - أصبح غير مراجع كما كان',
                'warning',
                $expense->id,
                'expense'
            );
        }

        ActivityLogService::updated($expense, 'تراجع ' . $user->name . ' عن مراجعة المصروف #' . $expense->id . ' وأعاده إلى حالته السابقة', ['undo_of' => 'reviewed']);

        $message = 'تم التراجع: أعيد المصروف إلى حالته قبل المراجعة';

        if ($request->expectsJson()) {
            return response()->json(['success' => true, 'message' => $message]);
        }

        return back()->with('success', $message);
    }

    /**
     * التراجع عن إلغاء مراجعة (N-06): يعيد المراجعة التي ألغاها المدير — بمراجعها
     * ووقتها — كما سُجّلت في سجل النشاط وقت الإلغاء. للمدير الذي ألغاها، وضمن المهلة.
     */
    public function unreviewUndo(Request $request, Expense $expense)
    {
        $user = auth()->user();
        abort_unless($user->hasRole('مدير'), 403, 'فقط المدير يمكنه التراجع عن إلغاء المراجعة');

        $entry = ActivityLog::where('subject_type', Expense::class)
            ->where('subject_id', $expense->id)
            ->where('event', 'updated')
            ->where('user_id', $user->id)
            ->orderByDesc('id')
            ->limit(10)
            ->get()
            ->first(fn (ActivityLog $log) => ($log->properties['unreviewed'] ?? false) === true);

        $expired = $entry === null
            || $expense->isReviewed()
            || $entry->created_at?->lt(now()->subMinutes(self::UNDO_WINDOW_MINUTES));
        if ($expired) {
            $message = 'انتهت مهلة التراجع عن إلغاء المراجعة';
            return $request->expectsJson()
                ? response()->json(['success' => false, 'message' => $message, 'code' => 'review.undo_expired'], 422)
                : back()->with('error', $message);
        }

        $expense->update([
            'reviewed_by' => $entry->properties['reviewed_by'] ?? null,
            'reviewed_at' => $entry->properties['reviewed_at'] ?? null,
        ]);

        if ($expense->fresh()->isReviewed()) {
            \App\Services\NotificationService::notifyUser(
                $expense->user_id,
                'أعيدت مراجعة مصروف',
                'أعيدت مراجعة المصروف رقم #' . $expense->id . ' بعد التراجع عن إلغائها',
                'info',
                $expense->id,
                'expense'
            );
        }

        ActivityLogService::updated($expense, 'تراجع المدير ' . $user->name . ' عن إلغاء مراجعة المصروف #' . $expense->id . ' وأعادها', ['undo_of' => 'unreviewed']);

        $message = 'تم التراجع: أعيدت مراجعة المصروف كما كانت';

        if ($request->expectsJson()) {
            return response()->json(['success' => true, 'message' => $message]);
        }

        return back()->with('success', $message);
    }

    public function quickStore(Request $request)
    {
        $this->authorizeSpending();

        try {
            $validated = $request->validate([
                'custody_id' => 'required|exists:custodies,id',
                'expense_date' => 'required|date',
                'amount' => 'required|numeric|min:0.01',
                'description' => 'required|string|max:500',
                'line_items' => 'nullable|string|max:1000',
                'is_quick_expense' => 'required|boolean',
            ]);

            // Verify custody access
            $custody = Custody::findOrFail($validated['custody_id']);
            $user = auth()->user();

            // المندوب ومالك العهدة عبر الاستلام الخارجي (T28 rev2) يصرفان من عهداتهما فقط
            if ($this->restrictedToOwnCustodies($user) && $custody->agent_id !== $user->id) {
                return response()->json(['success' => false, 'message' => 'غير مصرح لك بصرف من هذه العهدة'], 403);
            }
            // Managers and accountants can spend from any custody


            // T27: نفس قاعدة التوزيع — الحد الأقصى إجمالي المتاح عبر عهدات المندوب
            $totalAvailable = $this->service->totalAvailableForCustody($custody->id);
            if (round((float) $validated['amount'], 2) > $totalAvailable) {
                return response()->json([
                    'success' => false,
                    'message' => 'المبلغ يتجاوز إجمالي الرصيد المتاح في عهداتك (قد يوزَّع المبلغ على أكثر من عهدة). إجمالي المتاح: ' . number_format($totalAvailable, 2) . ' ج.م'
                ], 422);
            }

            // نفس منطق التوزيع في الخدمة (عقدة مختارة أولاً ثم بقية عهدات المالك الأقدم فالأحدث)
            $expense = $this->service->recordExpenseWithItems(
                $custody->id,
                auth()->id(),
                $validated['amount'],
                null,
                null,
                $validated['description'],
                null,
                null,
                null,
                'general',
                !empty($validated['line_items']) ? ['raw_text' => $validated['line_items']] : null,
                $validated['expense_date'],
                true
            );

            // Log the activity
            ActivityLogService::created($expense, 'تم تسجيل مصروف سريع بمبلغ ' . number_format($validated['amount'], 2) . ' ج.م من العهدة #' . $custody->id);

            // Send notification to managers and accountants for review
            $user = auth()->user();
            $notificationMessage = "المستخدم: {$user->name} - سجل مصروفاً سريعاً بمبلغ " . number_format($expense->amount, 2) . " ج.م - الوصف: {$expense->description}";
            NotificationService::notifyByRoles(['مدير', 'محاسب'], 'مصروف جديد للمراجعة', $notificationMessage, 'warning', $expense->id, 'expense');

            return response()->json(['success' => true, 'message' => 'تم تسجيل المصروف بنجاح']);
        } catch (\Illuminate\Validation\ValidationException $e) {
            throw $e; // 422 with the field errors
        } catch (\Exception $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    public function destroy(Expense $expense)
    {
        $this->authorize('spend_money');

        // Check authorization: only accountants and managers can delete
        $user = auth()->user();
        $isAccountantOrManager = $user->hasRole('محاسب') || $user->hasRole('مدير');

        if (!$isAccountantOrManager) {
            abort(403, 'غير مصرح لك بحذف هذا المصروف');
        }

        try {
            $expenseId = $expense->id;
            $expenseAmount = $expense->amount;

            // عكس الأثر المالي للمصروف (العهدة/الخزينة + الإشعارات) قبل الحذف — بدونه يضيع المبلغ من العهدة
            $this->service->deleteExpense($expense, (int) $user->id);

            ActivityLogService::deleted($expense, 'تم حذف المصروف #' . $expenseId . ' (المبلغ: ' . number_format($expenseAmount, 2) . ' ج.م)');
            return redirect()->route('expenses.index')
                ->with('success', 'تم حذف المصروف بنجاح');
        } catch (\Exception $e) {
            return redirect()->back()
                ->with('error', 'حدث خطأ أثناء حذف المصروف: ' . $e->getMessage());
        }
    }
}
