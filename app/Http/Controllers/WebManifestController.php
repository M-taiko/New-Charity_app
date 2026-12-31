<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\Setting;
use Illuminate\Http\JsonResponse;

/**
 * GET /manifest.webmanifest — what the browser needs to install the Blade pages
 * as an app. It is built here, not kept as a file, because the app carries the
 * organisation's name from the settings. Its icons are the Angular app's own, so
 * there is one logo to change (frontend/public/icons). The Angular app has its own static
 * manifest (frontend/public).
 */
final class WebManifestController extends Controller
{
    public function __invoke(): JsonResponse
    {
        $name = Setting::get('organization_name') ?: 'جمعية أبي ذر الغفاري';

        return response()->json([
            'id' => '/',
            'name' => $name,
            'short_name' => $name,
            'lang' => 'ar',
            'dir' => 'rtl',
            'start_url' => '/dashboard',
            'scope' => '/',
            'display' => 'standalone',
            'orientation' => 'any',
            'background_color' => '#1f2937',
            'theme_color' => '#1f2937',
            'icons' => [
                ['src' => '/app/icons/icon-192.png', 'sizes' => '192x192', 'type' => 'image/png', 'purpose' => 'any'],
                ['src' => '/app/icons/icon-512.png', 'sizes' => '512x512', 'type' => 'image/png', 'purpose' => 'any'],
                ['src' => '/app/icons/icon-maskable-512.png', 'sizes' => '512x512', 'type' => 'image/png', 'purpose' => 'maskable'],
            ],
        ], 200, ['Content-Type' => 'application/manifest+json'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
}
