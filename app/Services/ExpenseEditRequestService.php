<?php

namespace App\Services;

use App\Models\Custody;
use App\Models\Expense;
use App\Models\ExpenseEditRequest;
use App\Models\Notification;
use App\Models\TreasuryTransaction;
use App\Models\User;
use App\Support\AttachmentFileCleanup;
use Illuminate\Support\Facades\DB;

class ExpenseEditRequestService
{
    public function __construct(private TreasuryService $treasury) {}

    /**
     * طلب تعديل المصروف من المندوب:
     * - مصروف غير مراجع: التعديل يُطبق فوراً بدون موافقة (يُسجَّل كـ"تعديل مباشر")
     * - مصروف مراجع: طلب معلق ينتظر موافقة المحاسب/المدير
     */
    public function requestEdit(Expense $expense, array $changes, User $requester)
    {
        if (!$expense->isReviewed()) {
            return $this->autoApplyEdit($expense, $changes, $requester);
        }

        return DB::transaction(function () use ($expense, $changes, $requester) {
            // إنشاء طلب التعديل
            $editRequest = ExpenseEditRequest::create([
                'expense_id' => $expense->id,
                'requested_by' => $requester->id,
                'original_data' => $this->snapshotOriginalData($expense),
                'requested_changes' => $changes,
                'status' => 'pending',
                'requested_at' => now(), // the column's own default is the database's clock, not the app's
            ]);

            // تغيير حالة المصروف
            $expense->update(['approval_status' => 'pending_edit']);

            // إرسال إشعارات للمحاسب والمدير
            $this->notifyReviewers($expense, $requester);

            return $editRequest;
        });
    }

    /**
     * تطبيق فوري لتعديل المندوب على مصروف غير مراجع: يُنشأ السجل ويُطبق التعديل
     * في نفس اللحظة بنفس منطق الموافقة (قواعد العهدة والخزينة). لا يُرسل إشعار
     * موافقة ولا يحوّل المصروف إلى "معتمد" — الاعتماد يبدأ بعد المراجعة فقط.
     */
    private function autoApplyEdit(Expense $expense, array $changes, User $requester): ExpenseEditRequest
    {
        $editRequest = ExpenseEditRequest::create([
            'expense_id' => $expense->id,
            'requested_by' => $requester->id,
            'original_data' => $this->snapshotOriginalData($expense),
            'requested_changes' => $changes,
            'status' => 'pending',
            'requested_at' => now(),
        ]);

        try {
            return $this->approveEdit($editRequest, $requester, autoApplied: true);
        } catch (\Throwable $e) {
            // فشل تطبيق التعديل: لا نترك طلباً معلقاً خلفنا
            $editRequest->delete();
            throw $e;
        }
    }

    /**
     * لقطة البيانات الأصلية (مع الأسماء والمسارات الكاملة للعرض)
     */
    private function snapshotOriginalData(Expense $expense): array
    {
        return [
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
        ];
    }

    /**
     * سجل تدقيق لتعديل مباشر من محاسب/مدير: طلب تعديل "موافق تلقائياً"
     * (نفس الطالب والمراجع) ليبقى أثر التعديل في تاريخ المصروف وصفحة الطلبات.
     * لا ينشئ سجلاً إذا لم تتغير أي قيمة.
     */
    public function recordDirectEditAudit(Expense $expense, User $editor, array $originalData, array $requestedChanges): ?ExpenseEditRequest
    {
        if (empty($requestedChanges)) {
            return null;
        }

        return ExpenseEditRequest::create([
            'expense_id' => $expense->id,
            'requested_by' => $editor->id,
            'original_data' => $originalData,
            'requested_changes' => $requestedChanges,
            'status' => 'approved',
            'requested_at' => now(),
            'reviewed_by' => $editor->id,
            'reviewed_at' => now(),
        ]);
    }

    /**
     * قفل الطلب والمصروف داخل المعاملة والتأكد أن الطلب لم يُبت فيه بعد: ضغطة ثانية أو
     * مراجع آخر في نفس اللحظة لا يطبقان فرق المبلغ مرتين. يُعاد المصروف بأرقامه الحالية.
     */
    private function lockUndecided(ExpenseEditRequest $editRequest): Expense
    {
        $status = ExpenseEditRequest::where('id', $editRequest->id)->lockForUpdate()->value('status');
        if ($status !== 'pending') {
            throw new \Exception('تم البت في طلب التعديل بالفعل');
        }

        $expense = Expense::where('id', $editRequest->expense_id)->lockForUpdate()->first();
        if (!$expense) {
            throw new \Exception('المصروف المرتبط بالطلب غير موجود');
        }

        return $expense;
    }

    /**
     * الموافقة على طلب التعديل
     */
    public function approveEdit(ExpenseEditRequest $editRequest, User $reviewer, bool $autoApplied = false)
    {
        $oldAttachment = $editRequest->expense->attachment;
        $newAttachment = $oldAttachment;
        $attachmentKeyPresent = array_key_exists('attachment', $editRequest->requested_changes ?? []);

        $result = DB::transaction(function () use ($editRequest, $reviewer, $attachmentKeyPresent, $autoApplied, &$newAttachment) {
            $expense = $this->lockUndecided($editRequest);

            // تطبيق التغييرات
            $changesToApply = [];

            // الحقول البسيطة
            foreach (['description', 'location', 'expense_category_id', 'expense_item_id', 'social_case_id'] as $field) {
                if (isset($editRequest->requested_changes[$field])) {
                    $changesToApply[$field] = $editRequest->requested_changes[$field];
                }
            }

            // المرفق: array_key_exists حتى يعمل "الحذف" (قيمة null مقصودة تعني إفراغ المرفق)
            if ($attachmentKeyPresent) {
                $newAttachment = $editRequest->requested_changes['attachment'];
                $changesToApply['attachment'] = $newAttachment;
            }

            // بنود المصروف: array_key_exists حتى يعمل "الفراغ يمسح" (قيمة null مقصودة)
            if (array_key_exists('line_items', $editRequest->requested_changes ?? [])) {
                $changesToApply['line_items'] = $editRequest->requested_changes['line_items'];
            }

            // تعديل المبلغ (إذا كان هناك تغيير) — بنفس قواعد T6 في ExpenseController::update
            if (isset($editRequest->requested_changes['amount'])) {
                // مقارنة المبالغ بعد التقريب لخانتين عشريتين (لا مقارنة floats مباشرة)
                $oldAmount = round((float) $expense->amount, 2);
                $newAmount = round((float) $editRequest->requested_changes['amount'], 2);
                $amountChanged = $oldAmount !== $newAmount;

                // عدد صفوف pivot للمصروف (التوزيع على العهد)
                $pivotCustodies = $expense->custodies()->get();
                $isDistributed = $pivotCustodies->count() > 1;

                // T27: موزَّع على أكثر من عهدة — المبلغ الجديد يُعاد توزيعه على العهدات بنفس قاعدة التسجيل
                if ($amountChanged && $isDistributed) {
                    $this->treasury->redistributeExpenseAmount(
                        $expense,
                        $newAmount,
                        (int) $reviewer->id,
                        isset($changesToApply['expense_category_id']) ? (int) $changesToApply['expense_category_id'] : null,
                        isset($changesToApply['expense_item_id']) ? (int) $changesToApply['expense_item_id'] : null
                    );
                }

                if ($amountChanged) {
                    // صرف مباشر من الخزينة: الفرق يُخصم من رصيدها أو يعود إليه
                    $this->treasury->changeTreasuryExpenseAmount($expense, $newAmount);
                }

                // العهدة المتأثرة فعلياً: صف pivot واحد إن وُجد، وإلا custody_id
                $affectedCustodyId = $pivotCustodies->count() === 1
                    ? $pivotCustodies->first()->id
                    : ($isDistributed ? null : $expense->custody_id);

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
                            'user_id' => $reviewer->id,
                            'custody_id' => $custody->id,
                            'transaction_date' => now(),
                        ]);
                    }
                }

                $changesToApply['amount'] = $newAmount;
            }

            // تطبيق التغييرات على المصروف
            $expense->update($changesToApply);

            // تحديث طلب التعديل
            $editRequest->update([
                'status' => 'approved',
                'reviewed_by' => $reviewer->id,
                'reviewed_at' => now(),
            ]);

            if ($autoApplied) {
                // تطبيق فوري على مصروف غير مراجع: لا "اعتماد" للمصروف ولا إشعار موافقة
                return $editRequest;
            }

            // تغيير حالة المصروف إلى معتمد
            $expense->update(['approval_status' => 'approved']);

            // إرسال إشعار للمندوب
            $this->notifyRequesterApproved($editRequest, $reviewer);

            return $editRequest;
        });

        // بعد نجاح المعاملة فقط: حذف الملف القديم من القرص إن تغير المرفق ولم يعد يشير إليه سجل آخر
        if ($oldAttachment && $oldAttachment !== $newAttachment) {
            AttachmentFileCleanup::deleteIfUnreferenced($oldAttachment, $editRequest->expense_id);
        }

        return $result;
    }

    /**
     * رفض طلب التعديل
     */
    public function rejectEdit(ExpenseEditRequest $editRequest, User $reviewer, string $reason)
    {
        return DB::transaction(function () use ($editRequest, $reviewer, $reason) {
            $expense = $this->lockUndecided($editRequest);

            // تحديث طلب التعديل
            $editRequest->update([
                'status' => 'rejected',
                'reviewed_by' => $reviewer->id,
                'reviewed_at' => now(),
                'rejection_reason' => $reason,
            ]);

            // إعادة حالة المصروف إلى عادية (بدون تعديل معلق)
            $expense->update(['approval_status' => null]);

            // إرسال إشعار للمندوب
            $this->notifyRequesterRejected($editRequest, $reviewer, $reason);

            return $editRequest;
        });
    }

    /**
     * إرسال إشعارات للمحاسب والمدير
     */
    private function notifyReviewers(Expense $expense, User $requester)
    {
        // جلب المحاسب والمدير
        $reviewers = User::role(['محاسب', 'مدير'])->get();

        foreach ($reviewers as $reviewer) {
            Notification::create([
                'user_id' => $reviewer->id,
                'title' => 'طلب تعديل على مصروف',
                'message' => "المندوب {$requester->name} يطلب تعديل على المصروف #{$expense->id} بقيمة {$expense->amount} ج.م",
                'type' => 'warning',
                'related_id' => $expense->id,
                'related_type' => 'expense',
            ]);
        }
    }

    /**
     * إشعار المندوب بالموافقة
     */
    private function notifyRequesterApproved(ExpenseEditRequest $editRequest, User $reviewer)
    {
        Notification::create([
            'user_id' => $editRequest->requested_by,
            'title' => 'تم الموافقة على تعديل المصروف',
            'message' => "وافق {$reviewer->name} على تعديل المصروف #{$editRequest->expense_id}. تم تطبيق التغييرات.",
            'type' => 'success',
            'related_id' => $editRequest->expense_id,
            'related_type' => 'expense',
        ]);
    }

    /**
     * إشعار المندوب برفض التعديل
     */
    private function notifyRequesterRejected(ExpenseEditRequest $editRequest, User $reviewer, string $reason)
    {
        Notification::create([
            'user_id' => $editRequest->requested_by,
            'title' => 'تم رفض طلب التعديل',
            'message' => "رفض {$reviewer->name} طلب التعديل على المصروف #{$editRequest->expense_id}. السبب: {$reason}",
            'type' => 'error',
            'related_id' => $editRequest->expense_id,
            'related_type' => 'expense',
        ]);
    }
}
