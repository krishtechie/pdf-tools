<?php
declare(strict_types=1);

function cfg(): array
{
    static $c = null;
    if ($c === null) {
        $c = require __DIR__ . '/../config.php';
        $local = $c['data_dir'] . '/config.local.php';
        if (is_file($local)) $c = array_merge($c, (array) require $local);
    }
    return $c;
}

function out(array $data, int $code = 200): never
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function fail(string $message, int $code = 400, string $kind = 'error'): never
{
    out(['ok' => false, 'error' => $kind, 'message' => $message], $code);
}

function data_dir(): string
{
    static $ready = null;
    $dir = cfg()['data_dir'];
    if ($ready === null) {
        foreach ([$dir, "$dir/sessions", "$dir/docs"] as $d) {
            if (!is_dir($d) && !@mkdir($d, 0700, true) && !is_dir($d)) fail('The account storage folder could not be created on the server.', 500, 'setup');
        }
        // If the folder ever ends up inside the website, this keeps it closed.
        if (!is_file("$dir/.htaccess")) @file_put_contents("$dir/.htaccess", "Require all denied\nDeny from all\n");
        // A starting point for the site owner's private settings.
        if (!is_file("$dir/config.local.php")) @file_put_contents("$dir/config.local.php", "<?php\n// Private settings for this server. This file is not part of the website or the repository.\nreturn [\n    // Accounts with these email addresses are administrators: they can see the user list and let accounts keep files.\n    'admin_emails' => [],\n    // 'mail_from' => 'no-reply@example.com',\n    // 'retention_days' => 30,\n];\n");
        $ready = true;
    }
    return $dir;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    if (!in_array('sqlite', PDO::getAvailableDrivers(), true)) fail('This server is missing the SQLite database driver.', 500, 'setup');
    $pdo = new PDO('sqlite:' . data_dir() . '/app.sqlite', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
    $pdo->exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 4000;');
    $pdo->exec('CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE COLLATE NOCASE, pass TEXT NOT NULL, verified INTEGER NOT NULL DEFAULT 0, epoch INTEGER NOT NULL DEFAULT 1, keep_files INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS tokens (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS activity (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, ip TEXT, ua TEXT, at INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS activity_user ON activity(user_id, at);
        CREATE TABLE IF NOT EXISTS hits (kind TEXT NOT NULL, k TEXT NOT NULL, at INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS hits_k ON hits(kind, k, at);
        CREATE TABLE IF NOT EXISTS kv (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, k TEXT NOT NULL, v TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (user_id, k));
        CREATE TABLE IF NOT EXISTS docs (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, size INTEGER NOT NULL, mime TEXT NOT NULL, tool TEXT, file TEXT NOT NULL UNIQUE, created INTEGER NOT NULL, expires INTEGER);
        CREATE INDEX IF NOT EXISTS docs_user ON docs(user_id, created);');
    return $pdo;
}

function q(string $sql, array $args = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($args);
    return $st;
}

function host(): string
{
    $h = strtolower(preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? ''));
    return in_array($h, cfg()['allowed_hosts'], true) ? $h : cfg()['allowed_hosts'][0];
}

function is_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
}

function base_url(): string
{
    $h = host();
    $port = in_array($h, ['localhost', '127.0.0.1'], true) && preg_match('/:(\d+)$/', $_SERVER['HTTP_HOST'] ?? '', $m) ? ':' . $m[1] : '';
    return (is_https() ? 'https' : 'http') . "://$h$port";
}

// True when $ip falls inside $cidr (IPv4 or IPv6).
function ip_in(string $ip, string $cidr): bool
{
    [$net, $bits] = explode('/', $cidr) + [1 => '128'];
    $a = @inet_pton($ip); $b = @inet_pton($net);
    if ($a === false || $b === false || strlen($a) !== strlen($b)) return false;
    $bits = (int) $bits; $full = intdiv($bits, 8); $rest = $bits % 8;
    if ($full && substr($a, 0, $full) !== substr($b, 0, $full)) return false;
    if (!$rest) return true;
    $mask = chr((0xFF << (8 - $rest)) & 0xFF);
    return ($a[$full] & $mask) === ($b[$full] & $mask);
}

// The visitor's address. Behind Cloudflare every request arrives from Cloudflare, which passes the real address in a header.
// That header is only believed when the request truly came from one of the proxy ranges in the config, so nobody can fake it.
function client_ip(): string
{
    $remote = substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45);
    $real = trim((string) ($_SERVER['HTTP_CF_CONNECTING_IP'] ?? ''));
    if ($real !== '' && filter_var($real, FILTER_VALIDATE_IP)) {
        foreach ((array) cfg()['trusted_proxies'] as $range) if (ip_in($remote, $range)) return substr($real, 0, 45);
    }
    return $remote;
}

function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) return;
    $life = cfg()['session_days'] * 86400;
    ini_set('session.save_path', data_dir() . '/sessions');
    ini_set('session.gc_maxlifetime', (string) $life);
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_name('pdfmoosie');
    session_set_cookie_params(['lifetime' => $life, 'path' => '/', 'secure' => is_https(), 'httponly' => true, 'samesite' => 'Strict']);
    session_start();
}

function current_user(): ?array
{
    if (empty($_COOKIE['pdfmoosie'])) return null;
    start_session();
    if (empty($_SESSION['uid'])) return null;
    $u = q('SELECT * FROM users WHERE id = ?', [$_SESSION['uid']])->fetch();
    // A password change or reset raises the epoch, which signs out every other device.
    if (!$u || (int) $u['epoch'] !== (int) ($_SESSION['epoch'] ?? 0)) { $_SESSION = []; return null; }
    return $u;
}

function need_user(): array
{
    return current_user() ?? fail('Please sign in first.', 401, 'signed_out');
}

function body(): array
{
    $raw = file_get_contents('php://input', false, null, 0, 600000);
    $j = json_decode($raw ?: '[]', true);
    return is_array($j) ? $j : [];
}

// Every request that changes something must come from this site's own pages.
function guard_write(): void
{
    if (($_SERVER['HTTP_X_PDFMOOSIE'] ?? '') !== '1') fail('This request was not sent by the PDFMoosie app.', 403, 'forbidden');
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '' && strtolower((string) parse_url($origin, PHP_URL_HOST)) !== strtolower(preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? ''))) fail('Cross-site requests are not allowed.', 403, 'forbidden');
}

function limit(string $kind, string $key, int $max, int $seconds, bool $count = true): void
{
    $since = time() - $seconds;
    if (random_int(1, 50) === 1) q('DELETE FROM hits WHERE at < ?', [time() - 86400]);
    if ((int) q('SELECT COUNT(*) FROM hits WHERE kind = ? AND k = ? AND at > ?', [$kind, $key, $since])->fetchColumn() >= $max) fail('Too many attempts. Please wait a few minutes and try again.', 429, 'slow_down');
    if ($count) q('INSERT INTO hits (kind, k, at) VALUES (?, ?, ?)', [$kind, $key, time()]);
}

function record(?int $userId, string $kind): void
{
    q('INSERT INTO activity (user_id, kind, ip, ua, at) VALUES (?, ?, ?, ?, ?)', [$userId, $kind, client_ip(), substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 300), time()]);
    if (random_int(1, 30) === 1) q('DELETE FROM activity WHERE at < ?', [time() - cfg()['activity_days'] * 86400]);
}

function clean_email(mixed $e): string
{
    $e = strtolower(trim((string) $e));
    if (strlen($e) > 254 || !filter_var($e, FILTER_VALIDATE_EMAIL)) fail('Enter a valid email address.');
    return $e;
}

function clean_password(mixed $p): string
{
    $p = (string) $p;
    if (strlen($p) < 10) fail('Use a password of at least 10 characters.');
    if (strlen($p) > 200) fail('That password is too long.');
    return $p;
}

function make_token(int $userId, string $kind, int $ttl): string
{
    $t = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
    q('DELETE FROM tokens WHERE user_id = ? AND kind = ?', [$userId, $kind]);
    q('INSERT INTO tokens (user_id, kind, hash, expires) VALUES (?, ?, ?, ?)', [$userId, $kind, hash('sha256', $t), time() + $ttl]);
    return $t;
}

function take_token(mixed $t, string $kind): ?array
{
    $row = q('SELECT * FROM tokens WHERE hash = ? AND kind = ?', [hash('sha256', (string) $t), $kind])->fetch();
    if (!$row) return null;
    q('DELETE FROM tokens WHERE id = ?', [$row['id']]);
    return $row['expires'] >= time() ? $row : null;
}

function send_mail(string $to, string $subject, string $text): bool
{
    $c = cfg();
    $text .= "\n\n" . $c['site_name'] . "\n" . base_url() . "\n";
    if ($c['env'] === 'test') return (bool) file_put_contents(data_dir() . '/mail.log', json_encode(['to' => $to, 'subject' => $subject, 'text' => $text]) . "\n", FILE_APPEND | LOCK_EX);
    $from = $c['mail_from'] ?: 'no-reply@' . host();
    $domain = substr(strrchr($from, '@') ?: '@' . host(), 1);
    // Sent from a real mailbox, with the headers mail providers expect, so messages are less likely to be treated as spam.
    $headers = ['From: ' . $c['site_name'] . " <$from>", "Reply-To: $from", 'Message-ID: <' . bin2hex(random_bytes(12)) . "@$domain>", 'Date: ' . date('r'), 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: 8bit', 'Auto-Submitted: auto-generated'];
    // Plain subjects go out as they are; only subjects with accents are encoded.
    $subj = preg_match('/[^\x20-\x7E]/', $subject) ? '=?UTF-8?B?' . base64_encode($subject) . '?=' : $subject;
    return @mail($to, $subj, $text, implode("\r\n", $headers), '-f' . $from);
}

/* Saved documents are encrypted on disk with a key that lives only in the data folder. */
function file_key(): string
{
    $path = data_dir() . '/file.key';
    if (!is_file($path)) { file_put_contents($path, random_bytes(32), LOCK_EX); @chmod($path, 0600); }
    $k = file_get_contents($path);
    if (strlen((string) $k) !== 32) fail('The document encryption key on the server is damaged.', 500, 'setup');
    return $k;
}

function seal(string $plain): string
{
    $iv = random_bytes(12);
    $ct = openssl_encrypt($plain, 'aes-256-gcm', file_key(), OPENSSL_RAW_DATA, $iv, $tag);
    if ($ct === false) fail('The document could not be encrypted.', 500);
    return 'PM1' . $iv . $tag . $ct;
}

function unseal(string $blob): string
{
    if (substr($blob, 0, 3) !== 'PM1') fail('This saved document is damaged.', 500);
    $pt = openssl_decrypt(substr($blob, 31), 'aes-256-gcm', file_key(), OPENSSL_RAW_DATA, substr($blob, 3, 12), substr($blob, 15, 16));
    if ($pt === false) fail('This saved document could not be opened.', 500);
    return $pt;
}

function usage(int $userId): array
{
    $r = q('SELECT COUNT(*) n, COALESCE(SUM(size), 0) bytes FROM docs WHERE user_id = ?', [$userId])->fetch();
    return ['count' => (int) $r['n'], 'bytes' => (int) $r['bytes'], 'quota' => cfg()['user_quota_bytes'], 'max_file' => cfg()['max_file_bytes'], 'max_docs' => cfg()['max_docs']];
}

function is_admin(array $u): bool
{
    return in_array(strtolower($u['email']), array_map('strtolower', (array) cfg()['admin_emails']), true);
}

// Administrators and accounts given the "keep files" permission are exempt from automatic deletion.
function keeps_files(array $u): bool
{
    return is_admin($u) || (int) $u['keep_files'] === 1;
}

function google_on(): bool
{
    $c = cfg();
    return ($c['google_client_id'] ?? '') !== '' && ($c['google_client_secret'] ?? '') !== '';
}

function public_user(array $u): array
{
    return ['email' => $u['email'], 'has_password' => $u['pass'] !== '', 'created' => (int) $u['created'], 'admin' => is_admin($u), 'keeps_files' => keeps_files($u), 'retention_days' => cfg()['retention_days']];
}

// Deletes saved documents that have passed their keep-until date.
function purge_expired(): void
{
    $rows = q('SELECT id, file FROM docs WHERE expires IS NOT NULL AND expires < ?', [time()])->fetchAll();
    foreach ($rows as $d) { @unlink(data_dir() . '/docs/' . $d['file']); q('DELETE FROM docs WHERE id = ?', [$d['id']]); }
}

function remove_docs(int $userId): void
{
    foreach (q('SELECT file FROM docs WHERE user_id = ?', [$userId])->fetchAll() as $d) @unlink(data_dir() . '/docs/' . $d['file']);
    q('DELETE FROM docs WHERE user_id = ?', [$userId]);
}
