<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\SocialCase;
use App\Models\SocialCaseDocument;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * The documents a social case sends as JSON: [{ name, type, file: data-URI }].
 *
 * They are served from the public folder, so the name a client sends never
 * decides what the web server makes of the file: only document and image
 * extensions are stored, and anything else is refused before the case is saved.
 */
final class CaseDocumentUpload
{
    private const EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'gif', 'doc', 'docx', 'xls', 'xlsx'];

    /** what a file is by its content, for a name that carries no usable extension */
    private const BY_CONTENT = [
        'application/pdf' => 'pdf',
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'image/gif' => 'gif',
        'application/msword' => 'doc',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document' => 'docx',
        'application/vnd.ms-excel' => 'xls',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' => 'xlsx',
    ];

    /**
     * @return list<array{name: string, type: string, extension: string, contents: string}>
     *
     * @throws ValidationException when a file is not a document or an image
     */
    public static function fromRequest(Request $request): array
    {
        $sent = $request->filled('documents') ? $request->input('documents') : [];
        $sent = is_string($sent) ? json_decode($sent, true) : $sent;

        $documents = [];
        foreach (is_array($sent) ? $sent : [] as $document) {
            if (! is_array($document) || ! is_string($document['file'] ?? null) || ! is_string($document['name'] ?? null)
                || $document['file'] === '' || $document['name'] === '') {
                continue;
            }

            $contents = str_starts_with($document['file'], 'data:')
                ? (string) base64_decode(Str::after($document['file'], ','))
                : $document['file'];

            $extension = strtolower(pathinfo($document['name'], PATHINFO_EXTENSION));
            if (! in_array($extension, self::EXTENSIONS, true)) {
                $extension = self::BY_CONTENT[(new \finfo(FILEINFO_MIME_TYPE))->buffer($contents) ?: ''] ?? null;
            }
            if ($extension === null) {
                throw ValidationException::withMessages([
                    'documents' => 'نوع الملف "' . $document['name'] . '" غير مسموح. الملفات المسموحة: PDF والصور وWord وExcel',
                ]);
            }

            $documents[] = [
                'name' => $document['name'],
                'type' => is_string($document['type'] ?? null) ? $document['type'] : '',
                'extension' => $extension,
                'contents' => $contents,
            ];
        }

        return $documents;
    }

    /** @param list<array{name: string, type: string, extension: string, contents: string}> $documents */
    public static function store(SocialCase $case, array $documents): void
    {
        foreach ($documents as $document) {
            // no dot of the original name survives, and two files of one second keep apart
            $base = Str::limit((string) preg_replace('/[^\p{L}\p{N}_-]+/u', '_', pathinfo($document['name'], PATHINFO_FILENAME)), 60, '');
            $path = "social-cases/{$case->id}/" . time() . '_' . Str::lower(Str::random(6)) . "_{$base}.{$document['extension']}";

            if (! Storage::disk('public')->put($path, $document['contents'])) {
                \Log::error('Error saving a case document', ['social_case_id' => $case->id]);

                continue;
            }

            SocialCaseDocument::create([
                'social_case_id' => $case->id,
                'name' => $document['name'],
                'file_path' => $path,
                'file_type' => $document['type'],
            ]);
        }
    }
}
