<?php

declare(strict_types=1);

/**
 * UI-UX audit — a READ-ONLY fingerprint of the real database.
 *
 * For every table: the number of rows and MySQL's own live checksum. Taken
 * once before the audit and once after it: a table whose rows or checksum
 * changed was written to during the audit. This script only ever runs
 * SELECT / CHECKSUM TABLE — there is no INSERT, UPDATE, DELETE, DDL or DDL-like
 * statement anywhere in it.
 *
 *   php frontend/e2e/audit/tools/db-fingerprint.php            → JSON on stdout
 *
 * Connection settings are read from the repo's .env (never printed).
 */

$root = dirname(__DIR__, 4);
$envFile = $root . '/.env';

$env = [];
foreach (file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
    $line = trim($line);
    if ($line === '' || $line[0] === '#' || !str_contains($line, '=')) {
        continue;
    }
    [$key, $value] = explode('=', $line, 2);
    $value = trim($value);
    if (strlen($value) >= 2 && (($value[0] === '"' && str_ends_with($value, '"')) || ($value[0] === "'" && str_ends_with($value, "'")))) {
        $value = substr($value, 1, -1);
    }
    $env[trim($key)] = $value;
}

$get = static fn (string $key, string $default = ''): string => $env[$key] ?? $default;
$host = $get('DB_HOST', '127.0.0.1');
$port = $get('DB_PORT', '3306');
$database = $get('DB_DATABASE');
$username = $get('DB_USERNAME');
$password = $get('DB_PASSWORD');

if ($database === '' || $username === '') {
    fwrite(STDERR, "db-fingerprint: DB_DATABASE / DB_USERNAME not found in .env\n");
    exit(2);
}

try {
    $pdo = new PDO(
        "mysql:host={$host};port={$port};dbname={$database};charset=utf8mb4",
        $username,
        $password,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_TIMEOUT => 15,
        ],
    );
} catch (Throwable $e) {
    fwrite(STDERR, 'db-fingerprint: could not connect (' . get_class($e) . ")\n");
    exit(3);
}

// read-only session: even a mistake in this file cannot write
$pdo->exec('SET SESSION TRANSACTION READ ONLY');
$pdo->exec('START TRANSACTION READ ONLY');

// tables that change by themselves while the app is merely used (sessions,
// the cache that holds rate-limit counters, queue bookkeeping) — not data
$skip = ['sessions', 'cache', 'cache_locks', 'jobs', 'job_batches', 'failed_jobs'];

$tables = $pdo->query('SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME')->fetchAll();

$out = ['at' => date('c'), 'database' => $database, 'tables' => [], 'skipped' => []];
foreach ($tables as $row) {
    $name = $row['TABLE_NAME'];
    if (in_array($name, $skip, true) || str_starts_with($name, 'telescope')) {
        $out['skipped'][] = $name;
        continue;
    }
    $quoted = '`' . str_replace('`', '``', $name) . '`';
    $count = $pdo->query("SELECT COUNT(*) FROM {$quoted}")->fetchColumn();
    // CHECKSUM TABLE is not allowed inside a READ ONLY transaction in all
    // MySQL versions — it is a read, so run it on its own connection state
    $out['tables'][$name] = ['rows' => (int) $count, 'checksum' => null];
}

$pdo->exec('COMMIT');

$pdo2 = new PDO("mysql:host={$host};port={$port};dbname={$database};charset=utf8mb4", $username, $password, [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_TIMEOUT => 15,
]);
foreach (array_keys($out['tables']) as $name) {
    $quoted = '`' . str_replace('`', '``', $name) . '`';
    $stmt = $pdo2->query("CHECKSUM TABLE {$quoted}");
    $res = $stmt->fetch();
    $out['tables'][$name]['checksum'] = $res ? (string) end($res) : null;
}

echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), "\n";
