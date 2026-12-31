<?php

declare(strict_types=1);

namespace App\Support\Api;

use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

/**
 * The JSON body of a refused API request: { message, timestamp }, under the
 * status and headers of the exception itself.
 */
final class ApiError
{
    private const MESSAGES = [
        403 => 'غير مصرح لك بهذا الإجراء',
        404 => 'العنصر المطلوب غير موجود',
        405 => 'هذا الإجراء غير متاح',
        413 => 'حجم الملف المرسل أكبر من المسموح',
        419 => 'انتهت صلاحية الصفحة. يرجى المحاولة مرة أخرى',
        429 => 'محاولات كثيرة. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى',
        503 => 'النظام تحت الصيانة. يرجى المحاولة بعد قليل',
    ];

    private const FALLBACK = 'تعذر تنفيذ الطلب. يرجى المحاولة مرة أخرى';

    /** what failed is in the log; the client learns only that it did */
    public static function unexpected(): JsonResponse
    {
        return response()->json([
            'message' => 'حدث خطأ غير متوقع في الخادم. يرجى المحاولة مرة أخرى بعد قليل',
            'timestamp' => now()->toIso8601ZuluString(),
        ], 500);
    }

    public static function fromHttpException(HttpExceptionInterface $e): JsonResponse
    {
        $status = $e->getStatusCode();

        // The app writes its own messages in Arabic. Anything else comes from the
        // framework and may name a class or a route ("No query results for model …").
        $written = $e->getMessage();
        $message = preg_match('/\p{Arabic}/u', $written) === 1
            ? $written
            : (self::MESSAGES[$status] ?? self::FALLBACK);

        return response()->json([
            'message' => $message,
            'timestamp' => now()->toIso8601ZuluString(),
        ], $status, $e->getHeaders());
    }
}
