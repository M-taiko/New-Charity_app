<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\ActivityLog;
use App\Services\ExportService;
use Illuminate\Console\Command;

/**
 * W11 (round 6) — one-off, NOT run by the fix round (OWNER-8: it writes to the database).
 *
 * Export lines stored before round 6 read "تصدير expenses بصيغة xlsx (12 صف)": the report's code name
 * where the dashboard feed shows the sentence to the user. `ExportService` logs the Arabic title now;
 * this rewrites the stored lines with the same map.
 *
 * Usage:
 *   php artisan activity:translate-export-logs            (dry-run — shows what would change)
 *   php artisan activity:translate-export-logs --apply    (rewrites the rows)
 */
final class TranslateExportLogTitles extends Command
{
    protected $signature = 'activity:translate-export-logs {--apply : rewrite the stored rows (the default is a dry-run)}';

    protected $description = 'Rewrite stored export activity lines with the report\'s Arabic title (dry-run by default)';

    /** a line as `ExportService` wrote it before round 6: the report's code name right after "تصدير" */
    private const OLD_LINE = '/^تصدير (\S+) بصيغة /u';

    public function handle(ExportService $exports): int
    {
        $apply = (bool) $this->option('apply');
        $lines = ActivityLog::query()->where('event', 'export')->orderBy('id')->get();
        $toChange = 0;
        $unknown = [];

        foreach ($lines as $line) {
            $description = (string) $line->description;
            if (preg_match(self::OLD_LINE, $description, $match) !== 1) {
                continue;
            }
            $slug = $match[1];
            $title = $exports->reportTitle($slug);
            if ($title === $slug) {
                // already a title, or a report the map does not know: left as it is
                $unknown[] = $slug;
                continue;
            }
            $toChange++;
            $next = preg_replace(self::OLD_LINE, "تصدير {$title} بصيغة ", $description);
            $this->line("  #{$line->id}: {$description}  →  {$next}");
            if ($apply) {
                $line->forceFill(['description' => $next])->saveQuietly();
            }
        }

        $this->newLine();
        $this->info(sprintf('%d export line(s) found, %d %s.', $lines->count(), $toChange, $apply ? 'rewritten' : 'to rewrite (nothing written — add --apply)'));
        if ($unknown !== []) {
            $this->warn('No title in the map for: '.implode(', ', array_unique($unknown)));
        }

        return self::SUCCESS;
    }
}
