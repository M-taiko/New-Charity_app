<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;

class ActivityLog extends Model
{
    protected $fillable = [
        'user_id',
        'event',
        'subject_type',
        'subject_id',
        'description',
        'properties',
        'ip_address',
    ];

    protected $casts = [
        'properties' => 'array',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function subject(): MorphTo
    {
        return $this->morphTo();
    }

    /**
     * Arabic label for the event type
     */
    public function getEventLabelAttribute(): string
    {
        return match($this->event) {
            'created'   => 'إنشاء',
            'updated'   => 'تعديل',
            'deleted'   => 'حذف',
            'approved'  => 'موافقة',
            'rejected'  => 'رفض',
            'returned'  => 'رد',
            'reviewed'  => 'مراجعة',
            'login'     => 'تسجيل دخول',
            'logout'    => 'تسجيل خروج',
            'sent'      => 'إرسال',
            'closed'    => 'إقفال',
            'assigned'  => 'تكليف',
            'completed' => 'إتمام',
            'cancelled', 'cancel_custody' => 'إلغاء',
            'export' => 'تصدير',
            'logged' => 'تسجيل',
            default     => $this->event,
        };
    }

    /**
     * CSS badge color for the event
     */
    public function getEventColorAttribute(): string
    {
        return match($this->event) {
            'created'   => 'success',
            'updated'   => 'info',
            'deleted'   => 'danger',
            'approved'  => 'success',
            'rejected'  => 'danger',
            'returned'  => 'warning',
            'reviewed'  => 'primary',
            'login'     => 'secondary',
            'logout'    => 'secondary',
            'closed'    => 'dark',
            'assigned'  => 'primary',
            'completed' => 'success',
            default     => 'secondary',
        };
    }

    /**
     * Short model name for display
     */
    public function getSubjectLabelAttribute(): string
    {
        // some logs hold the class with its namespace, some without
        return match(class_basename((string) $this->subject_type)) {
            'Custody' => 'عهدة',
            'CustodyTransfer' => 'تحويل عهدة',
            'CustodyReturnRequest' => 'طلب رد عهدة',
            'Expense' => 'مصروف',
            'ExpenseEditRequest' => 'طلب تعديل مصروف',
            'SocialCase' => 'حالة اجتماعية',
            'Treasury' => 'خزينة',
            'User' => 'مستخدم',
            'Task' => 'مهمة',
            'PurchaseRequest' => 'طلب شراء',
            'MaintenanceRequest' => 'طلب صيانة',
            'SalaryCalculation' => 'مرتب',
            'System' => 'النظام',
            default => class_basename((string) $this->subject_type),
        };
    }
}
