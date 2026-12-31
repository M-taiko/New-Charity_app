<?php

namespace App\Services;

use App\Models\Treasury;
use App\Models\Custody;
use App\Models\Expense;
use App\Models\ExpenseEditRequest;
use App\Models\TreasuryTransaction;
use App\Models\Notification;
use App\Models\SalaryCalculation;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class TreasuryService
{
    public function createCustody($treasuryId, $agentId, $accountantId, $amount, $notes = null, $isAgentRequest = false, $isPersonalCustody = false)
    {
        return DB::transaction(function () use ($treasuryId, $agentId, $accountantId, $amount, $notes, $isAgentRequest, $isPersonalCustody) {
            $custody = Custody::create([
                'treasury_id' => $treasuryId,
                'agent_id' => $agentId,
                'accountant_id' => $accountantId,
                'initiated_by' => $isAgentRequest ? 'agent' : 'accountant',
                'amount' => $amount,
                'spent' => 0,
                'returned' => 0,
                'status' => 'pending', // Always pending - requires approval from manager
                'notes' => $notes,
                'accepted_at' => null,
            ]);

            // Notifications based on request type
            if ($isPersonalCustody) {
                // Personal custody for accountant/manager: requires manager approval
                $user = User::find($accountantId);
                $userName = $user ? $user->name : 'المستخدم';
                $notifiedUsers = [];

                $this->notifyManagers(
                    'طلب عهدة شخصية يحتاج موافقة',
                    "{$userName} طلب عهدة شخصية بقيمة {$amount} ج.م - يرجى المراجعة والموافقة واختيار الخزينة المناسبة",
                    'warning',
                    $custody->id,
                    'custody',
                    $notifiedUsers
                );
            } elseif ($isAgentRequest) {
                // Agent request: notify managers and accountants for approval
                $agent = User::find($agentId);
                $notifiedUsers = [];

                $this->notifyManagers(
                    'طلب عهدة جديد',
                    "المندوب {$agent->name} يطلب عهدة بقيمة {$amount} ج.م - يرجى المراجعة والموافقة",
                    'warning',
                    $custody->id,
                    'custody',
                    $notifiedUsers
                );
                $this->notifyAccountants(
                    'طلب عهدة جديد',
                    "المندوب {$agent->name} يطلب عهدة بقيمة {$amount} ج.م - يرجى المراجعة والموافقة",
                    'warning',
                    $custody->id,
                    'custody',
                    $notifiedUsers
                );
            } else {
                // Manager/Accountant created: notify agent that custody was assigned
                $accountant = User::find($accountantId);
                $accountantName = $accountant ? $accountant->name : 'المحاسب';
                $this->notifyUser(
                    $agentId,
                    'عهدة جديدة تتطلب موافقتك',
                    "تم إصدار عهدة جديدة بقيمة {$amount} ج.م بواسطة {$accountantName} - يرجى قبول أو رفض العهدة",
                    'warning',
                    $custody->id,
                    'custody'
                );
            }

            return $custody;
        });
    }

    /**
     * Lock a custody that still waits for a decision. A second click, a second
     * reviewer or a stale page stops here instead of moving the money again.
     */
    private function lockPendingCustody($custody): Custody
    {
        $locked = Custody::where('id', $custody->id)->lockForUpdate()->firstOrFail();

        if ($locked->status !== 'pending') {
            throw new \Exception('العهدة يجب أن تكون في حالة انتظار');
        }

        return $locked;
    }

    public function acceptCustody($custody)
    {
        return DB::transaction(function () use ($custody) {
            $custody = $this->lockPendingCustody($custody);

            // Ensure this is only for agent-initiated requests
            if ($custody->initiated_by !== 'agent') {
                throw new \Exception('هذه العملية متاحة فقط لطلبات العهد من المندوب');
            }

            // For personal custodies (treasury_id is null), skip treasury balance check
            // Manager will select treasury during approval
            if ($custody->treasury_id !== null) {
                // Check if treasury has sufficient balance for regular custodies
                $treasury = $custody->treasury;
                if ($treasury->balance < $custody->amount) {
                    $agentName = $custody->agent->name ?? 'غير محدد';
                    throw new \Exception(
                        "❌ لا يمكن الموافقة على عهدة المندوب {$agentName}\n\n" .
                        $this->insufficientBalanceError($treasury->balance, $custody->amount, 'الموافقة على العهدة')
                    );
                }
            }

            $custody->update([
                'status' => 'accepted',
                'accepted_at' => now(),
            ]);

            // Notify agent to acknowledge receipt
            $this->notifyUser(
                $custody->agent_id,
                'تمت الموافقة على عهدتك',
                "تم الموافقة على عهدتك بقيمة {$custody->amount} ج.م. يرجى تأكيد الاستقبال لصرف الفلوس",
                'info',
                $custody->id,
                'custody'
            );

            return $custody;
        });
    }

    /**
     * Accept personal custody and deduct from selected treasury
     */
    public function acceptPersonalCustodyFromTreasury($custody, $treasury)
    {
        return DB::transaction(function () use ($custody, $treasury) {
            $custody = $this->lockPendingCustody($custody);
            $treasury = Treasury::where('id', $treasury->id)->lockForUpdate()->first();

            // Ensure this is a personal custody (treasury_id is null)
            if ($custody->treasury_id !== null) {
                throw new \Exception('هذه العملية متاحة فقط للعهد الشخصية');
            }

            // Check if selected treasury has sufficient balance
            if ($treasury->balance < $custody->amount) {
                $treasuryName = $treasury->name ?? 'غير محددة';
                throw new \Exception(
                    "❌ الخزينة '{$treasuryName}' لا تملك رصيد كافي\n\n" .
                    $this->insufficientBalanceError($treasury->balance, $custody->amount, 'الموافقة على العهدة الشخصية')
                );
            }

            // Update custody status and link to selected treasury
            $custody->update([
                'status' => 'active',
                'accepted_at' => now(),
                'received_at' => now(),
                'treasury_id' => $treasury->id,  // Link custody to selected treasury
            ]);

            // Deduct from treasury balance
            $treasury->decrement('balance', $custody->amount);

            // Create treasury transaction
            \App\Models\TreasuryTransaction::create([
                'treasury_id' => $treasury->id,
                'type' => 'custody_out',
                'amount' => $custody->amount,
                'description' => 'عهدة شخصية للموظف ' . $custody->agent->name,
                'user_id' => auth()->id(),
                'custody_id' => $custody->id,
                'transaction_date' => now(),
            ]);

            // Notify agent that funds were transferred
            $this->notifyUser(
                $custody->agent_id,
                'تم الموافقة على عهدتك الشخصية',
                "تم الموافقة على عهدتك الشخصية بقيمة {$custody->amount} ج.م من خزينة {$treasury->name}. يمكنك الآن استخدام المبلغ",
                'success',
                $custody->id,
                'custody'
            );

            return $custody;
        });
    }

    /**
     * Accept custody and distribute amount across multiple treasuries
     */
    public function acceptCustodyWithDistribution($custody, $distribution)
    {
        return DB::transaction(function () use ($custody, $distribution) {
            $custody = $this->lockPendingCustody($custody);

            // Ensure this is only for agent-initiated requests
            if ($custody->initiated_by !== 'agent') {
                throw new \Exception('هذه العملية متاحة فقط لطلبات العهد من المندوب');
            }

            // Process distribution and deduct from each treasury
            $firstTreasuryId = null;
            foreach ($distribution as $treasuryId => $data) {
                $treasury = $data['treasury'];
                $amount = $data['amount'];

                if ($firstTreasuryId === null) {
                    $firstTreasuryId = $treasuryId;
                }

                // Lock treasury for update
                $treasuryLocked = Treasury::where('id', $treasury->id)->lockForUpdate()->first();

                // Final check on balance
                if ($treasuryLocked->balance < $amount) {
                    throw new \Exception("رصيد خزينة '{$treasury->name}' أصبح غير كافي");
                }

                // Deduct from treasury
                $treasuryLocked->decrement('balance', $amount);

                // Create transaction record for each withdrawal
                \App\Models\TreasuryTransaction::create([
                    'treasury_id' => $treasury->id,
                    'type' => 'custody_out',
                    'amount' => $amount,
                    'description' => 'عهدة للمندوب ' . $custody->agent->name,
                    'user_id' => auth()->id(),
                    'custody_id' => $custody->id,
                    'transaction_date' => now(),
                ]);
            }

            // Update custody status and link to first treasury (for reference)
            $custody->update([
                'status' => 'accepted',
                'accepted_at' => now(),
                'treasury_id' => $firstTreasuryId,  // Link to first treasury for reference
            ]);

            // Notify agent to acknowledge receipt
            $this->notifyUser(
                $custody->agent_id,
                'تمت الموافقة على عهدتك',
                "تم الموافقة على عهدتك بقيمة {$custody->amount} ج.م. يرجى تأكيد الاستقبال لصرف الفلوس",
                'info',
                $custody->id,
                'custody'
            );

            return $custody;
        });
    }

    /**
     * Accept custody and deduct from selected treasury
     */
    public function acceptCustodyFromTreasury($custody, $treasury)
    {
        return DB::transaction(function () use ($custody, $treasury) {
            $custody = $this->lockPendingCustody($custody);

            // Ensure this is only for agent-initiated requests
            if ($custody->initiated_by !== 'agent') {
                throw new \Exception('هذه العملية متاحة فقط لطلبات العهد من المندوب');
            }

            $treasury = Treasury::where('id', $treasury->id)->lockForUpdate()->first();

            // Check if selected treasury has sufficient balance
            if ($treasury->balance < $custody->amount) {
                $treasuryName = $treasury->name ?? 'غير محددة';
                throw new \Exception(
                    "❌ الخزينة '{$treasuryName}' لا تملك رصيد كافي\n\n" .
                    $this->insufficientBalanceError($treasury->balance, $custody->amount, 'الموافقة على العهدة')
                );
            }

            // Update custody status and treasury association
            $custody->update([
                'status' => 'accepted',
                'accepted_at' => now(),
                'treasury_id' => $treasury->id,  // Link custody to selected treasury
            ]);

            // Deduct from treasury balance
            $treasury->decrement('balance', $custody->amount);

            // Create treasury transaction
            \App\Models\TreasuryTransaction::create([
                'treasury_id' => $treasury->id,
                'type' => 'custody_out',
                'amount' => $custody->amount,
                'description' => 'عهدة للمندوب ' . $custody->agent->name,
                'user_id' => auth()->id(),
                'custody_id' => $custody->id,
                'transaction_date' => now(),
            ]);

            // Notify agent to acknowledge receipt
            $this->notifyUser(
                $custody->agent_id,
                'تمت الموافقة على عهدتك',
                "تم الموافقة على عهدتك بقيمة {$custody->amount} ج.م من خزينة {$treasury->name}. يرجى تأكيد الاستقبال لصرف الفلوس",
                'info',
                $custody->id,
                'custody'
            );

            return $custody;
        });
    }

    public function receiveCustody($custody)
    {
        return DB::transaction(function () use ($custody) {
            // Lock the custody and treasury for update to prevent race conditions
            $custody = Custody::where('id', $custody->id)->lockForUpdate()->first();

            if ($custody->status !== 'accepted') {
                throw new \Exception('العهدة يجب أن تكون في حالة مقبولة قبل الاستقبال');
            }

            $treasury = Treasury::where('id', $custody->treasury_id)->lockForUpdate()->first();

            // An approval that chose the treasuries has already taken the money out
            // of them (acceptCustodyWithDistribution / acceptCustodyFromTreasury)
            $alreadyPaidOut = TreasuryTransaction::where('custody_id', $custody->id)
                ->where('type', 'custody_out')
                ->exists();

            // Check if treasury has sufficient balance
            if (!$alreadyPaidOut && $treasury->balance < $custody->amount) {
                throw new \Exception(
                    "❌ لا يمكن صرف العهدة للمندوب\n\n" .
                    $this->insufficientBalanceError($treasury->balance, $custody->amount, 'صرف العهدة')
                );
            }

            // Deduct from treasury
            if (!$alreadyPaidOut) {
                $treasury->decrement('balance', $custody->amount);
            }

            // Update status and received timestamp
            $custody->update([
                'status' => 'active',
                'received_at' => now(),
            ]);

            // Create transaction record
            if (!$alreadyPaidOut) {
                TreasuryTransaction::create([
                    'treasury_id' => $custody->treasury_id,
                    'type' => 'custody_out',
                    'amount' => $custody->amount,
                    'description' => "صرف عهدة للمندوب {$custody->agent->name}",
                    'user_id' => $custody->agent_id,
                    'custody_id' => $custody->id,
                    'transaction_date' => now(),
                ]);
            }

            // Notify agent that funds were transferred
            $this->notifyUser(
                $custody->agent_id,
                'تم صرف العهدة',
                "تم صرف عهدتك بقيمة {$custody->amount} ج.م. يمكنك الآن استخدام المبلغ",
                'success',
                $custody->id,
                'custody'
            );

            return $custody;
        });
    }

    public function rejectCustody($custody, $reason = null)
    {
        return DB::transaction(function () use ($custody, $reason) {
            $custody = $this->lockPendingCustody($custody);

            // Ensure this is only for agent-initiated requests
            if ($custody->initiated_by !== 'agent') {
                throw new \Exception('هذه العملية متاحة فقط لطلبات العهد من المندوب');
            }

            // When rejecting a custody, set amount to 0 since no funds were actually disbursed
            // This custody request had no value as no money left any treasury
            $custody->update([
                'status' => 'rejected',
                'amount' => 0,  // Reset amount to 0 since custody was never accepted
                'notes' => $reason,
            ]);

            // Notify agent
            $this->notifyUser(
                $custody->agent_id,
                'تم رفض العهدة',
                "تم رفض العهدة. السبب: {$reason}",
                'error',
                $custody->id,
                'custody'
            );

            return $custody;
        });
    }

    public function agentAcceptCustody($custody)
    {
        return DB::transaction(function () use ($custody) {
            // Lock the custody and treasury for update
            $custody = Custody::where('id', $custody->id)->lockForUpdate()->first();
            $treasury = Treasury::where('id', $custody->treasury_id)->lockForUpdate()->first();

            // Validation
            if ($custody->initiated_by !== 'accountant') {
                throw new \Exception('هذه العملية متاحة فقط للعهد المرسلة من المحاسب');
            }
            if ($custody->status !== 'pending') {
                throw new \Exception('العهدة يجب أن تكون في حالة انتظار');
            }
            if ($custody->agent_id !== auth()->id()) {
                throw new \Exception('غير مصرح لك بقبول هذه العهدة');
            }

            // Check treasury balance
            if ($treasury->balance < $custody->amount) {
                throw new \Exception(
                    $this->insufficientBalanceError($treasury->balance, $custody->amount, 'قبول العهدة')
                );
            }

            // Deduct from treasury immediately
            $treasury->decrement('balance', $custody->amount);

            // Update custody
            $custody->update([
                'status' => 'active',
                'accepted_at' => now(),
                'received_at' => now(),
            ]);

            // Create transaction record
            TreasuryTransaction::create([
                'treasury_id' => $custody->treasury_id,
                'type' => 'custody_out',
                'amount' => $custody->amount,
                'description' => "صرف عهدة للمندوب {$custody->agent->name} (قبول مباشر)",
                'user_id' => $custody->agent_id,
                'custody_id' => $custody->id,
                'transaction_date' => now(),
            ]);

            // Notify accountants and managers (avoiding duplicates)
            $notifiedUsers = [];
            $this->notifyAccountants(
                'تم قبول العهدة',
                "المندوب {$custody->agent->name} قبل العهدة بقيمة {$custody->amount} ج.م وتم صرف الفلوس",
                'success',
                $custody->id,
                'custody',
                $notifiedUsers
            );
            $this->notifyManagers(
                'تم قبول العهدة',
                "المندوب {$custody->agent->name} قبل العهدة بقيمة {$custody->amount} ج.م وتم صرف الفلوس",
                'success',
                $custody->id,
                'custody',
                $notifiedUsers
            );

            return $custody;
        });
    }

    /**
     * Agent accepts custody created by accountant and receives from selected treasury
     */
    public function agentAcceptCustodyFromTreasury($custody, $treasury)
    {
        return DB::transaction(function () use ($custody, $treasury) {
            // Lock the custody and treasury for update
            $custody = Custody::where('id', $custody->id)->lockForUpdate()->first();
            $treasuryLocked = Treasury::where('id', $treasury->id)->lockForUpdate()->first();

            // Validation
            if ($custody->initiated_by !== 'accountant') {
                throw new \Exception('هذه العملية متاحة فقط للعهد المرسلة من المحاسب');
            }
            if ($custody->status !== 'pending') {
                throw new \Exception('العهدة يجب أن تكون في حالة انتظار');
            }
            if ($custody->agent_id !== auth()->id()) {
                throw new \Exception('غير مصرح لك بقبول هذه العهدة');
            }

            // Check selected treasury balance
            if ($treasuryLocked->balance < $custody->amount) {
                throw new \Exception(
                    $this->insufficientBalanceError($treasuryLocked->balance, $custody->amount, 'قبول العهدة')
                );
            }

            // Deduct from selected treasury immediately
            $treasuryLocked->decrement('balance', $custody->amount);

            // Update custody to link it to the selected treasury
            $custody->update([
                'status' => 'active',
                'accepted_at' => now(),
                'received_at' => now(),
                'treasury_id' => $treasury->id,
            ]);

            // Create transaction record
            TreasuryTransaction::create([
                'treasury_id' => $treasury->id,
                'type' => 'custody_out',
                'amount' => $custody->amount,
                'description' => "صرف عهدة للمندوب {$custody->agent->name} (قبول مباشر من خزينة {$treasury->name})",
                'user_id' => $custody->agent_id,
                'custody_id' => $custody->id,
                'transaction_date' => now(),
            ]);

            // Notify accountants and managers
            $notifiedUsers = [];
            $this->notifyAccountants(
                'تم قبول العهدة',
                "المندوب {$custody->agent->name} قبل العهدة بقيمة {$custody->amount} ج.م من خزينة {$treasury->name} وتم صرف الفلوس",
                'success',
                $custody->id,
                'custody',
                $notifiedUsers
            );
            $this->notifyManagers(
                'تم قبول العهدة',
                "المندوب {$custody->agent->name} قبل العهدة بقيمة {$custody->amount} ج.م من خزينة {$treasury->name} وتم صرف الفلوس",
                'success',
                $custody->id,
                'custody',
                $notifiedUsers
            );

            return $custody;
        });
    }

    public function agentRejectCustody($custody, $reason = null)
    {
        return DB::transaction(function () use ($custody, $reason) {
            $custody = Custody::where('id', $custody->id)->lockForUpdate()->first();

            // Validation
            if ($custody->initiated_by !== 'accountant') {
                throw new \Exception('هذه العملية متاحة فقط للعهد المرسلة من المحاسب');
            }
            if ($custody->status !== 'pending') {
                throw new \Exception('العهدة يجب أن تكون في حالة انتظار');
            }
            if ($custody->agent_id !== auth()->id()) {
                throw new \Exception('غير مصرح لك برفض هذه العهدة');
            }

            // When rejecting a custody, set amount to 0 since no funds were actually disbursed
            // This custody request had no value as no money left any treasury
            $custody->update([
                'status' => 'rejected',
                'amount' => 0,  // Reset amount to 0 since custody was never accepted
                'notes' => $reason ? "رفض من المندوب: {$reason}" : "رفض من المندوب",
            ]);

            // Notify accountants and managers (avoiding duplicates)
            $notifiedUsers = [];
            $this->notifyAccountants(
                'رفض العهدة من المندوب',
                "المندوب {$custody->agent->name} رفض العهدة. السبب: " . ($reason ?? 'غير محدد'),
                'error',
                $custody->id,
                'custody',
                $notifiedUsers
            );
            $this->notifyManagers(
                'رفض العهدة من المندوب',
                "المندوب {$custody->agent->name} رفض العهدة. السبب: " . ($reason ?? 'غير محدد'),
                'error',
                $custody->id,
                'custody',
                $notifiedUsers
            );

            return $custody;
        });
    }

    public function recordExpense($custodyId, $userId, $amount, $type, $description, $location, $socialCaseId = null)
    {
        return DB::transaction(function () use ($custodyId, $userId, $amount, $type, $description, $location, $socialCaseId) {
            $custody = Custody::where('id', $custodyId)->lockForUpdate()->firstOrFail();

            if ($custody->getRemainingBalance() < $amount) {
                throw new \Exception('الرصيد غير كافي');
            }

            $expense = Expense::create([
                'custody_id' => $custodyId,
                'user_id' => $userId,
                'social_case_id' => $socialCaseId,
                'type' => $type,
                'amount' => $amount,
                'description' => $description,
                'location' => $location,
                'expense_date' => now(),
            ]);

            // Update custody spent
            $custody->increment('spent', $amount);

            // Create transaction
            TreasuryTransaction::create([
                'treasury_id' => $custody->treasury_id,
                'type' => 'expense',
                'amount' => $amount,
                'description' => $description,
                'user_id' => $userId,
                'custody_id' => $custodyId,
                'transaction_date' => now(),
            ]);

            // Notify if large expense
            if ($amount > 1000) {
                $this->notifyManagers(
                    'مصروف كبير',
                    "عملية صرف بقيمة {$amount} ج.م من العهدة",
                    'warning',
                    $expense->id,
                    'expense'
                );
            }

            return $expense;
        });
    }

    /**
     * A return never exceeds what the custody still holds — checked on the
     * locked row, at the moment the money moves.
     */
    public function assertReturnable(Custody $custody, $amount): void
    {
        $remaining = round((float) $custody->getRemainingBalance(), 2);

        if (round((float) $amount, 2) > $remaining) {
            throw new \Exception('المبلغ يتجاوز الرصيد المتاح (' . number_format($remaining, 2) . ' ج.م)');
        }
    }

    public function requestReturnCustody($custody, $returnedAmount)
    {
        return DB::transaction(function () use ($custody, $returnedAmount) {
            $custody = Custody::where('id', $custody->id)->lockForUpdate()->firstOrFail();
            $this->assertReturnable($custody, $returnedAmount);

            // Store as pending return
            $custody->increment('pending_return', $returnedAmount);
            // Status remains as 'accepted' - it's just marked as pending return internally

            // Send notification to accountants and managers (avoiding duplicates)
            $notifiedUsers = [];
            $this->notifyAccountants(
                'طلب رد عهدة',
                "المندوب {$custody->agent->name} يطلب إرجاع {$returnedAmount} ج.م من العهدة",
                'warning',
                $custody->id,
                'custody',
                $notifiedUsers
            );

            $this->notifyManagers(
                'طلب رد عهدة',
                "المندوب {$custody->agent->name} يطلب إرجاع {$returnedAmount} ج.م من العهدة",
                'warning',
                $custody->id,
                'custody',
                $notifiedUsers
            );

            return $custody;
        });
    }

    public function approveCustodyReturn($custody, $treasuryId = null)
    {
        // Use provided treasury or fall back to custody's original treasury
        if (!$treasuryId) {
            $treasuryId = $custody->treasury_id;
        }

        return DB::transaction(function () use ($custody, $treasuryId) {
            // Lock the custody and both treasuries for update
            $custody = Custody::where('id', $custody->id)->lockForUpdate()->first();
            $treasury = Treasury::where('id', $treasuryId)->lockForUpdate()->first();

            $returnedAmount = $custody->pending_return;
            if ($returnedAmount <= 0) {
                throw new \Exception('لا يوجد مبلغ معلق للموافقة عليه');
            }

            // Move from pending to confirmed returned
            $custody->update([
                'returned' => $custody->returned + $returnedAmount,
                'pending_return' => 0,
            ]);

            // Add to selected treasury
            $treasury->increment('balance', $returnedAmount);

            // Create transaction
            $treasuryName = Treasury::find($treasuryId)->name ?? 'غير محددة';
            TreasuryTransaction::create([
                'treasury_id' => $treasuryId,
                'type' => 'custody_return',
                'amount' => $returnedAmount,
                'description' => "إرجاع عهدة من المندوب {$custody->agent->name} إلى خزينة {$treasuryName}",
                'user_id' => auth()->id(),
                'custody_id' => $custody->id,
                'transaction_date' => now(),
            ]);

            // Update status — close on net remaining balance (which includes
            // amounts received via transfers), not just the original amount; never close while a pending transfer is frozen (T26)
            $isClosed = round((float) $custody->fresh()->getRemainingBalance(), 2) <= 0
                && (float) $custody->fresh()->pending_transfer_out <= 0;
            if ($isClosed) {
                $custody->update(['status' => 'closed']);
            } else {
                $custody->update(['status' => 'partially_returned']);
            }

            // Notify agent
            $statusMessage = $isClosed ? 'وتم إغلاق العهدة' : 'والعهدة مازالت نشطة';
            $this->notifyUser(
                $custody->agent_id,
                'تم قبول الرد',
                "تم قبول رد المبلغ {$returnedAmount} ج.م من العهدة {$statusMessage}",
                'success',
                $custody->id,
                'custody'
            );

            // Don't notify the approver about their own action
            $excludedUsers = [auth()->id()];

            // Notify accountants (excluding the approver)
            $this->notifyAccountants(
                'تم قبول رد العهدة',
                "تم قبول رد المبلغ {$returnedAmount} ج.م من المندوب {$custody->agent->name} وإضافته للخزينة",
                'success',
                $custody->id,
                'custody',
                $excludedUsers
            );

            // Notify managers (excluding the approver)
            $this->notifyManagers(
                'تم قبول رد العهدة',
                "تم قبول رد المبلغ {$returnedAmount} ج.م من المندوب {$custody->agent->name} وإضافته للخزينة",
                'success',
                $custody->id,
                'custody',
                $excludedUsers
            );

            return $custody;
        });
    }

    public function returnCustody($custody, $returnedAmount)
    {
        return DB::transaction(function () use ($custody, $returnedAmount) {
            // Lock the custody and treasury for update
            $custody = Custody::where('id', $custody->id)->lockForUpdate()->first();
            $treasury = Treasury::where('id', $custody->treasury_id)->lockForUpdate()->first();

            $this->assertReturnable($custody, $returnedAmount);

            $custody->increment('returned', $returnedAmount);

            // Add to treasury
            $treasury->increment('balance', $returnedAmount);

            // Create transaction
            $treasuryName = Treasury::find($custody->treasury_id)->name ?? 'غير محددة';
            TreasuryTransaction::create([
                'treasury_id' => $custody->treasury_id,
                'type' => 'custody_return',
                'amount' => $returnedAmount,
                'description' => "إرجاع عهدة من المندوب {$custody->agent->name} إلى خزينة {$treasuryName}",
                'user_id' => auth()->id(),
                'custody_id' => $custody->id,
                'transaction_date' => now(),
            ]);

            // Update status if fully settled — net remaining balance (including
            // amounts received via transfers) reaches zero, and no pending transfer is frozen (T26)
            if (round((float) $custody->fresh()->getRemainingBalance(), 2) <= 0 && (float) $custody->fresh()->pending_transfer_out <= 0) {
                $custody->update(['status' => 'closed']);

                // Create closure transaction (administrative record)
                TreasuryTransaction::create([
                    'treasury_id' => $custody->treasury_id,
                    'type' => 'custody_close',
                    'amount' => 0,
                    'description' => "إقفال عهدة #$custody->id للمندوب {$custody->agent->name} - تم رد المبلغ بالكامل إلى خزينة {$treasuryName}",
                    'user_id' => auth()->id(),
                    'custody_id' => $custody->id,
                    'transaction_date' => now(),
                ]);
            } elseif ($custody->returned > 0) {
                $custody->update(['status' => 'partially_returned']);
            }

            return $custody;
        });
    }

    /**
     * تبرع خارجي أو استرداد مصروف يُضاف مباشرة لرصيد عهدة المندوب
     */
    public function addExternalDonationToCustody($custody, $amount, $description, $type = 'external_donation')
    {
        return DB::transaction(function () use ($custody, $amount, $description, $type) {
            $custody = Custody::where('id', $custody->id)->lockForUpdate()->first();

            // Reload to get fresh agent relationship
            $custody->load('agent');

            // زيادة مبلغ العهدة مباشرة
            $custody->increment('amount', $amount);

            // Map transaction type labels to valid enum values
            $typeMapping = [
                'external_donation' => ['label' => 'تبرع خارجي', 'enum' => 'donation'],
                'expense_refund' => ['label' => 'استرداد مصروف', 'enum' => 'donation'],
                'recovery' => ['label' => 'استرداد', 'enum' => 'recovery'],
            ];

            $typeConfig = $typeMapping[$type] ?? $typeMapping['external_donation'];
            $typeLabel = $typeConfig['label'];
            $enumType = $typeConfig['enum'];

            // Get agent name safely
            $agentName = $custody->agent?->name ?? 'غير محدد';

            // Record transaction in journal (دفتر اليومية)
            $transaction = TreasuryTransaction::create([
                'treasury_id'      => $custody->treasury_id,
                'type'             => $enumType,
                'amount'           => $amount,
                'description'      => "{$typeLabel} لعهدة {$agentName}: {$description}",
                'user_id'          => auth()->id(),
                'custody_id'       => $custody->id,
                'transaction_date' => now(),
            ]);

            // Log activity for audit trail
            \App\Services\ActivityLogService::created(
                $custody,
                "{$typeLabel} بمبلغ " . number_format($amount, 2) . " ج.م - {$description}"
            );

            // إشعار المندوب
            $this->notifyUser(
                $custody->agent_id,
                "تم إضافة {$typeLabel} لعهدتك",
                "تم إضافة مبلغ " . number_format($amount, 2) . " ج.م لعهدتك. {$description}",
                'success',
                $custody->id,
                'custody'
            );

            return $custody;
        });
    }

    /**
     * تبرع خارجي يُسجَّل كعهدة جديدة مستقلة (لا يُضاف لرصيد عهدة قائمة)
     * حتى تبقى أرقام كل عهدة نظيفة: مصدرها ومصروفاتها واضحة منفصلة
     */
    public function addExternalDonationAsNewCustody($custody, $amount, $description, $type = 'external_donation')
    {
        return DB::transaction(function () use ($custody, $amount, $description, $type) {
            $amount = round((float) $amount, 2);

            $typeMapping = [
                'external_donation' => ['label' => 'تبرع خارجي', 'enum' => 'donation'],
                'expense_refund' => ['label' => 'استرداد مصروف', 'enum' => 'donation'],
                'recovery' => ['label' => 'استرداد', 'enum' => 'recovery'],
            ];
            $typeConfig = $typeMapping[$type] ?? $typeMapping['external_donation'];
            $typeLabel = $typeConfig['label'];
            $enumType = $typeConfig['enum'];

            $source = Custody::where('id', $custody->id)->lockForUpdate()->first();
            $source->load('agent');
            $agentName = $source->agent?->name ?? 'غير محدد';

            // عهدة فورية مستقلة بنفس خزينة ومندوب العهدة المرجعية
            $newCustody = Custody::create([
                'treasury_id' => $source->treasury_id,
                'agent_id' => $source->agent_id,
                'accountant_id' => $source->accountant_id,
                'initiated_by' => auth()->user() && !auth()->user()->hasRole('مندوب') ? 'accountant' : 'agent',
                'amount' => $amount,
                'spent' => 0,
                'transferred_out' => 0,
                'transferred_in' => 0,
                'returned' => 0,
                'pending_return' => 0,
                'pending_transfer_out' => 0,
                'status' => 'active',
                'notes' => "{$typeLabel}: {$description} (عهدة مستقلة)",
                'accepted_at' => now(),
                'received_at' => now(),
            ]);

            // حركة دفتر مرتبطة بالعهدة الجديدة — لا تمس رصيد الخزينة
            TreasuryTransaction::create([
                'treasury_id' => $source->treasury_id,
                'type' => $enumType,
                'amount' => $amount,
                'description' => "{$typeLabel} لعهدة مستقلة #{$newCustody->id} للمندوب {$agentName}: {$description}",
                'user_id' => auth()->id(),
                'custody_id' => $newCustody->id,
                'transaction_date' => now(),
            ]);

            \App\Services\ActivityLogService::created(
                $newCustody,
                "{$typeLabel} كعهدة مستقلة بمبلغ " . number_format($amount, 2) . " ج.م - {$description}"
            );

            $this->notifyUser(
                $source->agent_id,
                "تم إنشاء عهدة جديدة بـ{$typeLabel}",
                "تم إنشاء عهدة مستقلة #{$newCustody->id} بمبلغ " . number_format($amount, 2) . " ج.م. {$description}",
                'success',
                $newCustody->id,
                'custody'
            );

            return $newCustody;
        });
    }

    public function addDonation($treasuryId, $amount, $source, $description, $userId)
    {
        return DB::transaction(function () use ($treasuryId, $amount, $source, $description, $userId) {
            $treasury = Treasury::findOrFail($treasuryId);

            if (!$treasury) {
                throw new \Exception('لم يتم العثور على خزينة. يرجى الاتصال بالمسؤول.');
            }

            $treasury->increment('balance', $amount);

            return TreasuryTransaction::create([
                'treasury_id' => $treasury->id,
                'type' => 'donation',
                'source' => $source,
                'amount' => $amount,
                'description' => $description,
                'user_id' => $userId,
                'transaction_date' => now(),
            ]);
        });
    }

    public function recordExpenseWithItems($custodyId, $userId, $amount, $categoryId, $itemId, $description, $location, $socialCaseId = null, $attachment = null, $type = 'general', $lineItems = null, $expenseDate = null, $isQuick = false)
    {
        return DB::transaction(function () use ($custodyId, $userId, $amount, $categoryId, $itemId, $description, $location, $socialCaseId, $attachment, $type, $lineItems, $expenseDate, $isQuick) {
            // تاريخ المصروف الفعلي كما اختاره المستخدم (أو وقت التسجيل إن لم يُحدد)
            $expensedAt = $expenseDate ? Carbon::parse($expenseDate) : now();
            // Load and lock ONLY the selected custody first
            $custody = Custody::where('id', $custodyId)->lockForUpdate()->first();

            if (!$custody) {
                throw new \Exception('العهدة المحددة غير موجودة');
            }

            if (!in_array($custody->status, ['accepted', 'active', 'partially_returned'])) {
                throw new \Exception('لا يمكن الصرف من هذه العهدة في حالتها الحالية');
            }

            $amount = round((float) $amount, 2);

            // T27: توزيع المبلغ على عهدات صاحب العهدة المختارة — العهدة المختارة أولاً ثم الأقدم فالأحدث
            // (المالك هو agent العهدة المختارة وليس المستخدم الحالي: المدير/المحاسب قد يسجل نيابة عن المندوب)
            // القفل بترتيب id المتسق يمنع التزاحم (deadlock)
            $otherCustodies = Custody::where('agent_id', $custody->agent_id)
                ->whereIn('status', ['accepted', 'active', 'partially_returned'])
                ->where('id', '!=', $custody->id)
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            // T27: العهدة المختارة أولاً ثم بقية عهدات المالك الأقدم فالأحدث
            $split = $this->allocateInOrder($otherCustodies->prepend($custody), $amount);
            $allocation = $split['allocation']; // custody_id => share

            if ($split['uncovered'] > 0) {
                // لا يتغير أي شيء: رفض واضح بإجمالي المتاح عبر كل العهدات المؤهلة
                throw new \Exception(
                    'المبلغ المطلوب (' . number_format($amount, 2) . ' ج.م) يتجاوز إجمالي الرصيد المتاح في عهدات المندوب. '
                    . 'إجمالي المتاح: ' . number_format($split['available'], 2) . ' ج.م'
                );
            }

            // Create the expense record on the selected custody (المبلغ الكامل والعهدة المختارة كما هي)
            $expense = Expense::create([
                'custody_id' => $custody->id,
                'user_id' => $userId,
                'social_case_id' => $socialCaseId,
                'expense_category_id' => $categoryId,
                'expense_item_id' => $itemId,
                'type' => $type,
                'amount' => $amount,
                'description' => $description,
                'location' => $location,
                'source' => 'custody',
                'expense_date' => $expensedAt,
                'attachment' => $attachment,
                'line_items' => $lineItems,
                'is_quick_expense' => $isQuick,
                'approval_status' => $isQuick ? 'pending_edit' : null,
            ]);

            foreach ($allocation as $custodyIdUsed => $share) {
                $usedCustody = $custodyIdUsed === $custody->id
                    ? $custody
                    : $otherCustodies->firstWhere('id', $custodyIdUsed);

                // Increase spent by this custody's share
                $usedCustody->increment('spent', $share);

                // One pivot row per custody with its share
                $expense->custodies()->attach($custodyIdUsed, ['amount' => $share]);

                // One treasury transaction per custody with its share
                TreasuryTransaction::create([
                    'treasury_id' => $usedCustody->treasury_id,
                    'type' => 'expense',
                    'amount' => $share,
                    'description' => ($isQuick ? 'مصروف سريع: ' : '') . $description . ' (من عهدة #' . $usedCustody->id . ')',
                    'user_id' => $userId,
                    'custody_id' => $usedCustody->id,
                    'expense_id' => $expense->id,
                    'expense_category_id' => $categoryId,
                    'expense_item_id' => $itemId,
                    'transaction_date' => $expensedAt,
                ]);

                // Close the custody if its balance reaches zero and nothing is frozen for a pending transfer (T26)
                if ($usedCustody->fresh()->getRemainingBalance() <= 0 && (float) $usedCustody->fresh()->pending_transfer_out <= 0) {
                    $usedCustody->update(['status' => 'closed']);

                    // Create closure transaction (administrative record)
                    TreasuryTransaction::create([
                        'treasury_id' => $usedCustody->treasury_id,
                        'type' => 'custody_close',
                        'amount' => 0,
                        'description' => "إقفال عهدة #$usedCustody->id للمندوب {$usedCustody->agent->name} (رصيد صفر)",
                        'user_id' => $userId,
                        'custody_id' => $usedCustody->id,
                        'transaction_date' => now(),
                    ]);
                }
            }

            // Get category and item names for notification
            $category = $expense->category;
            $categoryName = $category->name ?? 'غير محدد';
            $itemName = $expense->item ? $expense->item->name : 'غير محدد';
            $message = "مصروف جديد: {$categoryName} - {$itemName} بقيمة {$amount} ج.م";

            // Don't notify the user who created the expense about their own action
            $excludedUsers = [$userId];

            // Notify accountants (excluding the creator)
            $this->notifyAccountants(
                'مصروف جديد',
                $message,
                'info',
                $expense->id,
                'expense',
                $excludedUsers
            );

            // Notify managers (excluding the creator and already notified accountants)
            $this->notifyManagers(
                'مصروف جديد',
                $message,
                'info',
                $expense->id,
                'expense',
                $excludedUsers
            );

            return $expense;
        });
    }

    /**
     * قاعدة توزيع T27: يُصرف من العهدات بالترتيب المعطى — من كل عهدة حتى رصيدها
     * المتاح فقط، والباقي يمر إلى التي تليها.
     *
     * @param  iterable<Custody>  $custodies  مرتبة كما يُصرف منها
     * @return array{allocation: array<int, float>, available: float, uncovered: float}
     */
    private function allocateInOrder(iterable $custodies, float $amount): array
    {
        $allocation = []; // custody_id => share
        $available = 0.0;
        $uncovered = $amount;

        foreach ($custodies as $custody) {
            $balance = round((float) $custody->getRemainingBalance(), 2);
            $available = round($available + $balance, 2);

            if ($uncovered > 0 && $balance > 0) {
                $take = min($balance, $uncovered);
                $allocation[$custody->id] = round($take, 2);
                $uncovered = round($uncovered - $take, 2);
            }
        }

        return ['allocation' => $allocation, 'available' => $available, 'uncovered' => $uncovered];
    }

    /**
     * تغيير مبلغ مصروف موزَّع على أكثر من عهدة (T27): يُحرَّر نصيب كل عهدة من
     * المصروف ثم يُوزَّع المبلغ الجديد بنفس قاعدة التسجيل — العهدة المختارة أولاً
     * ثم بقية عهدات المالك الأقدم فالأحدث — فقد يصغر نصيب عهدة أو يكبر، وقد تدخل
     * عهدة لم تكن تساهم أو تخرج أخرى. صفوف التوزيع وحركات الخزينة تُزامَن مع
     * الحصص الجديدة (حركة واحدة لكل عهدة مساهمة). يُستدعى داخل معاملة الاستدعاء.
     *
     * العهدة المغلقة التي ساهمت في المصروف مرشَّحة برصيدها المتحرر: تُغلق كما هي إن
     * استُنزف رصيدها ثانية، وتُعاد الفتح إن بقي لها رصيد. رصيد الخزينة لا يُمس —
     * المال خرج منها وقت صرف العهدة.
     *
     * @param  int|null  $categoryId  التوجيه الجديد إن تغيَّر مع المبلغ (يُثبَّت على الحركات الجديدة)
     * @return array{before: array<int, float>, after: array<int, float>} نصيب كل عهدة قبل التغيير وبعده (custody_id => amount)
     *
     * @throws \Exception عندما لا يكفي إجمالي رصيد عهدات المالك للمبلغ الجديد
     */
    public function redistributeExpenseAmount(Expense $expense, float $newAmount, int $userId, ?int $categoryId = null, ?int $itemId = null): array
    {
        $before = [];
        foreach (DB::table('expense_custody')->where('expense_id', $expense->id)->orderBy('custody_id')->get() as $row) {
            $before[(int) $row->custody_id] = round((float) $row->amount, 2);
        }

        // المالك هو agent العهدات المساهمة (عهدات التوزيع كلها لمالك واحد)
        $ownerId = (int) Custody::whereIn('id', array_keys($before))->orderBy('id')->value('agent_id');
        if ($ownerId === 0) {
            throw new \Exception('العهدات المرتبطة بالمصروف غير موجودة');
        }

        // قفل كل عهدة قد تُمس — المساهمة الآن وبقية عهدات المالك المؤهلة — بترتيب id ثابت لمنع التزاحم
        $lockCustodies = fn () => Custody::where(function ($q) use ($before, $ownerId) {
            $q->whereIn('id', array_keys($before))
                ->orWhere(fn ($q) => $q->where('agent_id', $ownerId)
                    ->whereIn('status', ['accepted', 'active', 'partially_returned']));
        })->orderBy('id')->lockForUpdate()->get()->keyBy('id');

        $custodies = $lockCustodies();

        // 1) تحرير الحصص الحالية، ثم قراءة الأرصدة من جديد
        foreach ($before as $custodyId => $share) {
            $custodies->get($custodyId)?->decrement('spent', $share);
        }
        $custodies = $lockCustodies();

        // 2) التوزيع الجديد: العهدة المختارة أولاً ثم بقية المرشَّحة الأقدم فالأحدث.
        //    المغلقة التي ساهمت في المصروف مرشَّحة برصيدها المتحرر
        $candidates = $custodies
            ->filter(fn (Custody $c) => in_array($c->status, ['accepted', 'active', 'partially_returned'], true)
                || ($c->status === 'closed' && array_key_exists($c->id, $before)))
            ->values();
        $selected = $candidates->firstWhere('id', $expense->custody_id);
        if ($selected) {
            $candidates = $candidates->reject(fn (Custody $c) => $c->id === $selected->id)->prepend($selected);
        }

        $split = $this->allocateInOrder($candidates, $newAmount);
        if ($split['uncovered'] > 0) {
            throw new \Exception(
                'المبلغ الجديد (' . number_format($newAmount, 2) . ' ج.م) يتجاوز إجمالي الرصيد المتاح في عهدات المندوب بعد إرجاع نصيب المصروف الحالي. '
                . 'إجمالي المتاح: ' . number_format($split['available'], 2) . ' ج.م'
            );
        }
        $after = $split['allocation']; // custody_id => share

        // 3) تطبيق الحصص الجديدة
        foreach ($after as $custodyId => $share) {
            $custodies->get($custodyId)->increment('spent', $share);
        }

        // 4) مزامنة صفوف التوزيع مع الحصص الجديدة
        foreach ($before as $custodyId => $share) {
            if (!isset($after[$custodyId])) {
                $expense->custodies()->detach($custodyId);
            }
        }
        foreach ($after as $custodyId => $share) {
            if (!array_key_exists($custodyId, $before)) {
                $expense->custodies()->attach($custodyId, ['amount' => $share]);
            } elseif ($before[$custodyId] !== $share) {
                $expense->custodies()->updateExistingPivot($custodyId, ['amount' => $share]);
            }
        }
        $expense->unsetRelation('custodies');

        // 5) مزامنة حركات الخزينة: حركة واحدة لكل عهدة مساهمة بمبلغ نصيبها
        $synced = [];
        $transactions = TreasuryTransaction::where('expense_id', $expense->id)
            ->where('type', 'expense')
            ->orderBy('id')
            ->get();
        foreach ($transactions as $transaction) {
            $custodyId = (int) $transaction->custody_id;
            if (isset($after[$custodyId]) && !in_array($custodyId, $synced, true)) {
                $transaction->update(['amount' => $after[$custodyId]]);
                $synced[] = $custodyId;
            } else {
                $transaction->delete();
            }
        }
        foreach ($after as $custodyId => $share) {
            if (in_array($custodyId, $synced, true)) {
                continue;
            }

            $custody = $custodies->get($custodyId);
            TreasuryTransaction::create([
                'treasury_id' => $custody->treasury_id,
                'type' => 'expense',
                'amount' => $share,
                'description' => $expense->description . ' (من عهدة #' . $custodyId . ')',
                'user_id' => $expense->user_id,
                'custody_id' => $custodyId,
                'expense_id' => $expense->id,
                'expense_category_id' => $categoryId ?? $expense->expense_category_id,
                'expense_item_id' => $itemId ?? $expense->expense_item_id,
                'transaction_date' => $expense->expense_date ?? now(),
            ]);
        }

        // 6) حالة كل عهدة تغيّر نصيبها: إغلاق إن وصل رصيدها للصفر، أو إعادة فتح إن عاد لها رصيد
        foreach ($custodies as $custody) {
            if (round(($before[$custody->id] ?? 0) - ($after[$custody->id] ?? 0), 2) === 0.0) {
                continue;
            }

            $custody = $custody->fresh();
            $remaining = round((float) $custody->getRemainingBalance(), 2);

            // إغلاق العهدة إذا وصل رصيدها للصفر (كما في التسجيل؛ ما به تحويل معلق لا يُغلق)
            if ($remaining <= 0 && (float) $custody->pending_transfer_out <= 0 && $custody->status !== 'closed') {
                $custody->update(['status' => 'closed']);

                TreasuryTransaction::create([
                    'treasury_id' => $custody->treasury_id,
                    'type' => 'custody_close',
                    'amount' => 0,
                    'description' => "إقفال عهدة #$custody->id للمندوب {$custody->agent->name} (رصيد صفر)",
                    'user_id' => $userId,
                    'custody_id' => $custody->id,
                    'transaction_date' => now(),
                ]);
            } else {
                $this->reopenCustodyWithBalance($custody, $userId, "بعد تعديل مبلغ المصروف #{$expense->id}");
            }
        }

        return ['before' => $before, 'after' => $after];
    }

    /**
     * حذف مصروف مع عكس أثره المالي بالكامل (عكس ما يفعله recordExpenseWithItems /
     * recordDirectExpenseFromTreasury): بدون ذلك يضيع مبلغ المصروف من العهدة/الخزينة إلى الأبد.
     *
     * - صرف من عهدة(s): إرجاع نصيب كل عهدة إلى spent، وإعادة فتح العهدة إن كانت أُغلقت
     *   لاستنزاف رصيدها وعاد لها رصيد
     * - صرف مباشر من الخزينة: إعادة المبلغ إلى رصيد الخزينة
     * - حذف حركات الخزينة المرتبطة بالمصروف وإشعاراته وطلبات تعديله المعلقة
     *
     * @throws \Exception عند محاولة حذف مصروف على عهدة تمت تسويتها بإرجاع نقدي
     */
    public function deleteExpense(Expense $expense, int $userId): void
    {
        DB::transaction(function () use ($expense, $userId) {
            // the live row: a second delete of the same expense must not give its money back again
            $expense = Expense::where('id', $expense->id)->lockForUpdate()->first();
            if (!$expense) {
                throw new \Exception('تم حذف هذا المصروف بالفعل');
            }

            if ((string) $expense->source === 'treasury' && $expense->treasury_id) {
                $treasury = Treasury::where('id', $expense->treasury_id)->lockForUpdate()->first();
                if ($treasury) {
                    $treasury->increment('balance', round((float) $expense->amount, 2));
                }
            } else {
                // T27: نصيب كل عهدة من المصروف (القفل بترتيب id المتسق يمنع التزاحم)
                $allocations = DB::table('expense_custody')
                    ->where('expense_id', $expense->id)
                    ->orderBy('custody_id')
                    ->get();

                // مصروفات ما قبل نظام التوزيع T27: العهدة المباشرة تتحمل كامل المبلغ
                if ($allocations->isEmpty() && $expense->custody_id) {
                    $allocations = collect([
                        (object) ['custody_id' => $expense->custody_id, 'amount' => $expense->amount],
                    ]);
                }

                $custodies = Custody::whereIn('id', $allocations->pluck('custody_id'))
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get()
                    ->keyBy('id');

                foreach ($allocations as $allocation) {
                    $custody = $custodies->get($allocation->custody_id);
                    if (!$custody) {
                        continue;
                    }

                    // عهدة سُوِّت بإرجاع نقدي: حذف مصروفها يعبث بتسوية تمت فعلاً
                    if ((float) $custody->returned > 0) {
                        throw new \Exception(
                            'لا يمكن حذف مصروف مرتبط بعهدة #' . $custody->id . ' تمت تسويتها بإرجاع نقدي جزئي أو كامل'
                        );
                    }

                    $share = round((float) $allocation->amount, 2);
                    if ($share > 0) {
                        $custody->decrement('spent', $share);
                        $this->reopenCustodyWithBalance($custody->fresh(), $userId, "بعد حذف المصروف #{$expense->id}");
                    }
                }

                $expense->custodies()->detach();
            }

            // الحركات لم تعد تعبر عن حقيقة (الأثر يبقى محفوظاً في سجل النشاط والمصروف نفسه soft-delete)
            TreasuryTransaction::where('expense_id', $expense->id)
                ->where('type', 'expense')
                ->delete();

            // مرتب صُرف بهذا المصروف: يعود "معتمداً" ليُصرف من جديد بعد أن رجع المبلغ للخزينة
            SalaryCalculation::where('expense_id', $expense->id)
                ->update(['status' => 'approved', 'paid_at' => null, 'expense_id' => null]);

            // إشعارات تشير إلى مصروف محذوف = صفحة 404 عند الضغط عليها
            Notification::where('related_id', $expense->id)
                ->whereIn('related_type', ['expense', 'Expense'])
                ->delete();

            // طلبات التعديل المعلقة تفقد موضوعها بعد حذف المصروف
            ExpenseEditRequest::where('expense_id', $expense->id)
                ->where('status', 'pending')
                ->delete();

            $expense->delete();
        });
    }

    /**
     * Change the amount of a custody (management edit). When a treasury has paid
     * it out, the difference is taken from — or given back to — that treasury,
     * and the pay-out row follows, so the reconciliation stays balanced. A custody
     * nobody paid yet (pending) or funded from outside moves no treasury money.
     *
     * @throws \Exception when the treasury cannot cover a raise, or a cut goes below what was used
     */
    public function changeCustodyAmount(Custody $custody, $amount, ?string $notes, int $userId): Custody
    {
        return DB::transaction(function () use ($custody, $amount, $notes, $userId) {
            $custody = Custody::where('id', $custody->id)->lockForUpdate()->firstOrFail();
            $diff = round((float) $amount - (float) $custody->amount, 2);

            if ($diff !== 0.0) {
                $payouts = TreasuryTransaction::where('custody_id', $custody->id)
                    ->where('type', 'custody_out')
                    ->orderByDesc('id')
                    ->lockForUpdate()
                    ->get();

                if ($payouts->isNotEmpty()) {
                    $remaining = round((float) $custody->getRemainingBalance(), 2);
                    if (-$diff > $remaining) {
                        throw new \Exception('لا يمكن تخفيض مبلغ العهدة بأكثر من رصيدها المتبقي (' . number_format($remaining, 2) . ' ج.م)');
                    }

                    $this->adjustPayouts($payouts, $diff);
                }
            }

            $custody->update(['amount' => $amount, 'notes' => $notes]);

            if ($diff !== 0.0 && $payouts->isNotEmpty()) {
                $this->settleCustodyStatus($custody->fresh(), $userId, 'بعد تعديل مبلغ العهدة');
            }

            return $custody;
        });
    }

    /**
     * A raise is paid by the treasury of the latest pay-out; a cut goes back to the
     * treasuries that paid, latest first — never more to one than it had paid.
     *
     * @param \Illuminate\Support\Collection<int, TreasuryTransaction> $payouts
     */
    private function adjustPayouts($payouts, float $diff): void
    {
        $left = $diff;

        foreach ($payouts as $payout) {
            $part = $left > 0 ? $left : max($left, -round((float) $payout->amount, 2));
            $this->moveTreasuryBalance((int) $payout->treasury_id, $part, 'تعديل مبلغ العهدة');
            $payout->update(['amount' => round((float) $payout->amount + $part, 2)]);

            $left = round($left - $part, 2);
            if ($left === 0.0) {
                return;
            }
        }

        throw new \Exception('التخفيض المطلوب أكبر من المبلغ الذي صرفته الخزينة لهذه العهدة');
    }

    /** Take $diff out of a treasury (a negative $diff goes back into it), on the locked row. */
    private function moveTreasuryBalance(int $treasuryId, float $diff, string $operation): void
    {
        $treasury = Treasury::where('id', $treasuryId)->lockForUpdate()->first();
        if (!$treasury) {
            throw new \Exception('الخزينة المرتبطة بهذا المبلغ غير موجودة');
        }

        if ($diff > 0 && $treasury->balance < $diff) {
            throw new \Exception($this->insufficientBalanceError($treasury->balance, $diff, $operation));
        }

        $treasury->decrement('balance', $diff);
    }

    /** The usual rule after a balance changes: close at zero, reopen when there is money again. */
    private function settleCustodyStatus(Custody $custody, int $userId, string $reason): void
    {
        $remaining = round((float) $custody->getRemainingBalance(), 2);

        if ($remaining <= 0 && (float) $custody->pending_transfer_out <= 0 && (float) $custody->pending_return <= 0
            && in_array($custody->status, ['active', 'partially_returned'], true)) {
            $custody->update(['status' => 'closed']);
            TreasuryTransaction::create([
                'treasury_id' => $custody->treasury_id,
                'type' => 'custody_close',
                'amount' => 0,
                'description' => "إقفال عهدة #$custody->id للمندوب {$custody->agent->name} (رصيد صفر)",
                'user_id' => $userId,
                'custody_id' => $custody->id,
                'transaction_date' => now(),
            ]);

            return;
        }

        $this->reopenCustodyWithBalance($custody, $userId, $reason);
    }

    /**
     * A new amount for an expense paid straight from a treasury: the difference
     * moves the treasury's balance and the expense's own row follows. Called
     * inside the caller's transaction, before the expense itself is saved.
     */
    public function changeTreasuryExpenseAmount(Expense $expense, float $newAmount): void
    {
        if ((string) $expense->source !== 'treasury' || !$expense->treasury_id) {
            return;
        }

        // what the treasury really paid is its own row — an edit made before this rule moved only the expense
        $transaction = TreasuryTransaction::where('expense_id', $expense->id)
            ->where('type', 'expense')->lockForUpdate()->first();
        $diff = round($newAmount - (float) ($transaction?->amount ?? $expense->amount), 2);

        if ($diff !== 0.0) {
            $this->moveTreasuryBalance((int) $expense->treasury_id, $diff, 'تعديل مبلغ المصروف');
            $transaction?->update(['amount' => $newAmount]);
        }
    }

    /**
     * إعادة فتح عهدة مغلقة عندما يعود لها رصيد (حذف مصروف، أو تعديل مبلغ موزَّع).
     * ما رُدّ منها نقداً لا يتغير: تعود "مرتجعة جزئياً" لأن بقي لها ما يُصرف أو يُرد.
     * لا تمس عهدة غير مغلقة أو رصيدها ما زال صفراً.
     */
    private function reopenCustodyWithBalance(Custody $custody, int $userId, string $reason): void
    {
        if ($custody->status !== 'closed') {
            return;
        }

        $remaining = round((float) $custody->getRemainingBalance(), 2);
        if ($remaining <= 0) {
            return;
        }

        $custody->update([
            'status' => (float) $custody->returned > 0
                ? 'partially_returned'
                : ($custody->received_at ? 'active' : 'accepted'),
        ]);

        TreasuryTransaction::create([
            'treasury_id' => $custody->treasury_id,
            'type' => 'custody_reopen',
            'amount' => 0,
            'description' => "إعادة فتح عهدة #{$custody->id} للمندوب {$custody->agent->name} {$reason} (رصيد متبقٍ: " . number_format($remaining, 2) . ' ج.م)',
            'user_id' => $userId,
            'custody_id' => $custody->id,
            'transaction_date' => now(),
        ]);
    }

    /**
     * T27: إجمالي الرصيد المتاح للصرف من عهدة مختارة = رصيدها + أرصدة عهدات مالكها المؤهلة الأخرى
     * (الأقدم فالأحدث، والرصيد المتاح يستبعد المجمد لتحويلات معلقة بعد T26)
     */
    public function totalAvailableForCustody($custodyId): float
    {
        $selected = Custody::findOrFail($custodyId);
        $total = round((float) $selected->getRemainingBalance(), 2);

        $others = Custody::where('agent_id', $selected->agent_id)
            ->whereIn('status', ['accepted', 'active', 'partially_returned'])
            ->where('id', '!=', $selected->id)
            ->get();

        foreach ($others as $other) {
            $total = round($total + (float) $other->getRemainingBalance(), 2);
        }

        return $total;
    }

    /**
     * T28 (rev2): استلام خارجي ذاتي — أي مستخدم (عدا المشرف) يسجل مالاً استلمه من جهة خارجية
     * المبلغ يضاف مباشرة إلى عهدته الخاصة (نفس آلية addExternalDonationToCustody):
     * حركة donatio واحدة مرتبطة بالعهدة، وبلا أي أثر على رصيد الخزينة وقت الاستلام.
     * الخزينة تُختار (الأقدم) فقط لربط حركة الدفتر بها. بلا موافقة وبلا حد أقصى (قرار المالك).
     */
    public function recordExternalReceipt($userId, $amount, $externalParty, $description)
    {
        return DB::transaction(function () use ($userId, $amount, $externalParty, $description) {
            $user = User::findOrFail($userId);
            $amount = round((float) $amount, 2);

            // أقدم خزينة أولاً — تُستخدم فقط لربط حركة الدفتر (قرار المالك لمستقبل تعدد الخزائن)
            $treasury = Treasury::orderBy('id')->lockForUpdate()->first();
            if (!$treasury) {
                throw new \Exception('لا توجد خزائن مسجلة في النظام. يرجى الاتصال بالإدارة.');
            }

            // عهدة فورية للمستخدم: مقبولة ومستلمة
            $custody = Custody::create([
                'treasury_id' => $treasury->id,
                'agent_id' => $userId,
                'accountant_id' => $userId, // سجّلها المستخدم بنفسه
                'initiated_by' => 'agent',
                'amount' => $amount,
                'spent' => 0,
                'transferred_out' => 0,
                'transferred_in' => 0,
                'returned' => 0,
                'pending_return' => 0,
                'pending_transfer_out' => 0,
                'status' => 'active',
                'notes' => 'استلام خارجي: ' . $externalParty,
                'accepted_at' => now(),
                'received_at' => now(),
            ]);

            // حركة دفتر واحدة فقط بنفس شكل addExternalDonationToCustody:
            // نوع donation مرتبطة بالعهدة، وبلا أي تغيير على رصيد الخزينة
            TreasuryTransaction::create([
                'treasury_id' => $treasury->id,
                'type' => 'donation',
                'amount' => $amount,
                'description' => "استلام خارجي مباشر على عهدة #{$custody->id} من الجهة: {$externalParty} - {$description}",
                'user_id' => $userId,
                'custody_id' => $custody->id,
                'transaction_date' => now(),
            ]);

            return $custody;
        });
    }

    public function recordDirectExpenseFromTreasury($treasuryId, $userId, $amount, $categoryId, $itemId, $description, $location, $socialCaseId = null, $attachment = null, $type = 'general', $lineItems = null, $expenseDate = null)
    {
        return DB::transaction(function () use ($treasuryId, $userId, $amount, $categoryId, $itemId, $description, $location, $socialCaseId, $attachment, $type, $lineItems, $expenseDate) {
            // تاريخ المصروف الفعلي كما اختاره المستخدم (أو وقت التسجيل إن لم يُحدد)
            $expensedAt = $expenseDate ? Carbon::parse($expenseDate) : now();
            // Lock the treasury for update to prevent race conditions
            $treasury = Treasury::where('id', $treasuryId)->lockForUpdate()->first();

            if (!$treasury) {
                throw new \Exception('لم يتم العثور على خزينة. يرجى الاتصال بالمسؤول.');
            }

            if ($treasury->balance < $amount) {
                throw new \Exception(
                    "❌ لا يمكن تنفيذ هذا المصروف من الخزينة\n\n" .
                    $this->insufficientBalanceError($treasury->balance, $amount, 'صرف المصروف من الخزينة')
                );
            }

            // Create expense with treasury source and treasury_id
            $expense = Expense::create([
                'custody_id' => null,
                'treasury_id' => $treasuryId,
                'user_id' => $userId,
                'social_case_id' => $socialCaseId,
                'expense_category_id' => $categoryId,
                'expense_item_id' => $itemId,
                'type' => $type,
                'amount' => $amount,
                'description' => $description,
                'location' => $location,
                'source' => 'treasury',
                'expense_date' => $expensedAt,
                'attachment' => $attachment,
                'line_items' => $lineItems,
            ]);

            // Deduct from treasury
            $treasury->decrement('balance', $amount);

            // Create transaction
            TreasuryTransaction::create([
                'treasury_id' => $treasury->id,
                'type' => 'expense',
                'amount' => $amount,
                'description' => $description,
                'user_id' => $userId,
                'expense_id' => $expense->id,
                'expense_category_id' => $categoryId,
                'expense_item_id' => $itemId,
                'transaction_date' => $expensedAt,
            ]);

            // Don't notify the user who created the expense about their own action
            $excludedUsers = [$userId];

            // Notify managers about direct treasury spending (excluding the creator)
            $this->notifyManagers(
                'صرف مباشر من الخزينة',
                "تم صرف {$amount} ج.م مباشرة من الخزينة من قبل {$expense->user->name}",
                'warning',
                $expense->id,
                'expense',
                $excludedUsers
            );

            // Notify accountants about direct treasury spending (excluding the creator)
            $this->notifyAccountants(
                'صرف مباشر من الخزينة',
                "تم صرف {$amount} ج.م مباشرة من الخزينة من قبل {$expense->user->name}",
                'warning',
                $expense->id,
                'expense',
                $excludedUsers
            );

            return $expense;
        });
    }

    /**
     * Transfer money between treasuries
     */
    public function transferBetweenTreasuries($fromTreasuryId, $toTreasuryId, $amount, $description, $userId)
    {
        return DB::transaction(function () use ($fromTreasuryId, $toTreasuryId, $amount, $description, $userId) {
            // Validate both treasuries exist — locked in id order, so two opposite transfers cannot deadlock
            $treasuries = Treasury::whereIn('id', [$fromTreasuryId, $toTreasuryId])
                ->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            $fromTreasury = $treasuries->get((int) $fromTreasuryId) ?? Treasury::findOrFail($fromTreasuryId);
            $toTreasury = $treasuries->get((int) $toTreasuryId) ?? Treasury::findOrFail($toTreasuryId);

            if ((int) $fromTreasuryId === (int) $toTreasuryId) {
                throw new \Exception('لا يمكن تحويل الأموال إلى نفس الخزينة');
            }

            if ($fromTreasury->balance < $amount) {
                throw new \Exception(
                    "❌ لا يمكن تنفيذ هذا التحويل\n\n" .
                    $this->insufficientBalanceError($fromTreasury->balance, $amount, 'التحويل بين الخزائن')
                );
            }

            // Perform transfer: deduct from source, add to destination
            $fromTreasury->decrement('balance', $amount);
            $toTreasury->increment('balance', $amount);

            // Create withdrawal transaction from source treasury
            TreasuryTransaction::create([
                'treasury_id' => $fromTreasuryId,
                'type' => 'transfer_out',
                'amount' => $amount,
                'description' => "تحويل إلى خزينة: {$toTreasury->name} - {$description}",
                'user_id' => $userId,
                'transaction_date' => now(),
            ]);

            // Create deposit transaction to destination treasury
            TreasuryTransaction::create([
                'treasury_id' => $toTreasuryId,
                'type' => 'transfer_in',
                'amount' => $amount,
                'description' => "تحويل من خزينة: {$fromTreasury->name} - {$description}",
                'user_id' => $userId,
                'transaction_date' => now(),
            ]);

            // Notify managers
            $excludedUsers = [$userId];
            $this->notifyManagers(
                'تحويل بين الخزائن',
                "تم تحويل {$amount} ج.م من {$fromTreasury->name} إلى {$toTreasury->name}",
                'info',
                $fromTreasuryId,
                'treasury',
                $excludedUsers
            );

            return [
                'from_treasury' => $fromTreasury->fresh(),
                'to_treasury' => $toTreasury->fresh(),
            ];
        });
    }

    /**
     * Build insufficient balance error message
     */
    private function insufficientBalanceError($availableBalance, $requiredAmount, $operationType = 'العملية')
    {
        $deficit = $requiredAmount - $availableBalance;
        return "{$operationType}: رصيد الخزينة غير كافي\n\n" .
               '💰 الرصيد المتاح: ' . number_format($availableBalance, 2) . ' ج.م' . "\n" .
               '💸 المبلغ المطلوب: ' . number_format($requiredAmount, 2) . ' ج.م' . "\n" .
               '❌ النقص: ' . number_format($deficit, 2) . ' ج.م' . "\n\n" .
               '⚠️ يرجى إضافة أموال للخزينة قبل تنفيذ هذه العملية';
    }

    private function notifyUser($userId, $title, $message, $type, $relatedId, $relatedType)
    {
        Notification::create([
            'user_id' => $userId,
            'title' => $title,
            'message' => $message,
            'type' => $type,
            'related_id' => $relatedId,
            'related_type' => $relatedType,
        ]);
    }

    private function notifyManagers($title, $message, $type, $relatedId, $relatedType, &$excludeUserIds = [])
    {
        $managers = User::role('مدير')->get();

        foreach ($managers as $manager) {
            // Skip if user already notified or excluded
            if (!in_array($manager->id, $excludeUserIds)) {
                $this->notifyUser($manager->id, $title, $message, $type, $relatedId, $relatedType);
                $excludeUserIds[] = $manager->id; // Track notified user
            }
        }
    }

    private function notifyAccountants($title, $message, $type, $relatedId, $relatedType, &$excludeUserIds = [])
    {
        $accountants = User::role('محاسب')->get();

        foreach ($accountants as $accountant) {
            // Skip if user already notified or excluded
            if (!in_array($accountant->id, $excludeUserIds)) {
                $this->notifyUser($accountant->id, $title, $message, $type, $relatedId, $relatedType);
                $excludeUserIds[] = $accountant->id; // Track notified user
            }
        }
    }
}
