<?php

declare(strict_types=1);

/**
 * UI-UX audit — WHY the `users` table's checksum changed: a READ-ONLY look.
 *
 *   php frontend/e2e/audit/tools/db-users-check.php <since 'YYYY-MM-DD HH:MM:SS' UTC>
 *
 * Prints the users table's time columns, how many rows carry a time stamp at or after `since`, and for
 * those rows only: id, the time columns, and whether a remember token is set. No names, no e-mail
 * addresses, no password hashes are printed. Only SELECT statements are run, inside a READ ONLY transaction.
 */

$root = dirname(__DIR__, 4);
$since = $argv[1] ?? '';
if (!preg_match('/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/', $since)) {
    fwrite(STDERR, "usage: php db-users-check.php 'YYYY-MM-DD HH:MM:SS' (UTC)\n");
    exit(2);
}

$env = [];
foreach (file($root . '/.env', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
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

$port = $env['DB_PORT'] ?? '3306';
$pdo = new PDO(
    "mysql:host={$env['DB_HOST']};port={$port};dbname={$env['DB_DATABASE']};charset=utf8mb4",
    $env['DB_USERNAME'],
    $env['DB_PASSWORD'],
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_TIMEOUT => 15]
);
$pdo->exec('SET SESSION TRANSACTION READ ONLY');
$pdo->exec('START TRANSACTION READ ONLY');

$columns = $pdo->query("SELECT COLUMN_NAME, DATA_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' ORDER BY ORDINAL_POSITION")->fetchAll();
$timeColumns = array_column(array_filter($columns, static fn ($c) => in_array($c['DATA_TYPE'], ['timestamp', 'datetime', 'date'], true)), 'COLUMN_NAME');
$out = ['at' => date('c'), 'since_utc' => $since, 'columns' => array_column($columns, 'COLUMN_NAME'), 'time_columns' => $timeColumns, 'rows' => (int) $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn()];

foreach ($timeColumns as $c) {
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM users WHERE `{$c}` >= ?");
    $stmt->execute([$since]);
    $out['rows_with_' . $c . '_since'] = (int) $stmt->fetchColumn();
}
// the rows touched since the first fingerprint: id and time columns only
$select = implode(', ', array_map(static fn ($c) => "`{$c}`", $timeColumns));
$where = implode(' OR ', array_map(static fn ($c) => "`{$c}` >= ?", $timeColumns));
$stmt = $pdo->prepare("SELECT id, {$select}, (remember_token IS NULL) AS no_remember_token FROM users WHERE {$where} ORDER BY id");
$stmt->execute(array_fill(0, count($timeColumns), $since));
$out['touched'] = $stmt->fetchAll();
// any other table that keeps a per-user stamp the app writes on sign-in
$tables = $pdo->query("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME")->fetchAll();
$out['login_like_tables'] = array_values(array_map(static fn ($t) => $t['TABLE_NAME'], array_filter($tables, static fn ($t) => preg_match('/login|auth|session|activity|log/i', $t['TABLE_NAME']))));
$pdo->exec('COMMIT');

echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), "\n";
