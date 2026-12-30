<?php
declare(strict_types=1);

// PHP warnings must never be printed into a reply: the app reads every reply as JSON, and a stray warning turned
// a working request into "The account service is not available right now". They go to the server's error log instead.
ini_set('display_errors', '0');
ini_set('log_errors', '1');
ob_start();
$GLOBALS['pm_last_warning'] = '';
set_error_handler(function (int $no, string $msg, string $file = '', int $line = 0): bool {
    $GLOBALS['pm_last_warning'] = $msg; error_log('PDFMoosie PHP: ' . $msg . ' at ' . basename($file) . ':' . $line); return true;
});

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
    while (ob_get_level() > 0) ob_end_clean();
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function fail(string $message, int $code = 400, string $kind = 'error'): never
{
    bump($code >= 500 ? 'req_500' : 'req_fail');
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
        CREATE INDEX IF NOT EXISTS docs_user ON docs(user_id, created);
        CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, message TEXT NOT NULL, page TEXT, ua TEXT, status TEXT NOT NULL DEFAULT \'open\', created INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS notes_kind ON notes(kind, created);
        CREATE TABLE IF NOT EXISTS tooluse (tool TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (tool, day));
        CREATE TABLE IF NOT EXISTS visits (sid TEXT PRIMARY KEY, day TEXT NOT NULL, vid TEXT NOT NULL, started INTEGER NOT NULL, last INTEGER NOT NULL, secs INTEGER NOT NULL DEFAULT 0, hits INTEGER NOT NULL DEFAULT 0,
            page TEXT, entry TEXT, ref TEXT, country TEXT, region TEXT, city TEXT, device TEXT, app INTEGER NOT NULL DEFAULT 0, lang TEXT, user_id INTEGER, admin INTEGER NOT NULL DEFAULT 0);
        CREATE INDEX IF NOT EXISTS visits_day ON visits(day);
        CREATE INDEX IF NOT EXISTS visits_last ON visits(last);
        CREATE INDEX IF NOT EXISTS visits_vid ON visits(vid, day);
        CREATE TABLE IF NOT EXISTS toolstat (sid TEXT NOT NULL, day TEXT NOT NULL, tool TEXT NOT NULL, opens INTEGER NOT NULL DEFAULT 0, done INTEGER NOT NULL DEFAULT 0, secs INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (sid, tool));
        CREATE TABLE IF NOT EXISTS daystat (day TEXT NOT NULL, k TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, k));
        CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
        CREATE TABLE IF NOT EXISTS security (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, level TEXT NOT NULL, kind TEXT NOT NULL, user_id INTEGER, who TEXT NOT NULL DEFAULT \'\', detail TEXT NOT NULL DEFAULT \'\', ip TEXT, device TEXT, country TEXT);
        CREATE INDEX IF NOT EXISTS security_at ON security(at);');
    // Columns added after the first release. Existing databases gain them here; nothing is removed.
    $add = ['users' => ['first_name' => "TEXT NOT NULL DEFAULT ''", 'last_name' => "TEXT NOT NULL DEFAULT ''", 'avatar' => "TEXT NOT NULL DEFAULT ''", 'notif_seen' => 'INTEGER NOT NULL DEFAULT 0', 'review_until' => 'INTEGER NOT NULL DEFAULT 0', 'review_token' => "TEXT NOT NULL DEFAULT ''", 'review_kept' => 'INTEGER NOT NULL DEFAULT 0'], 'docs' => ['hash' => 'TEXT'], 'notes' => ['contact' => "TEXT NOT NULL DEFAULT ''", 'done_at' => 'INTEGER'], 'visits' => ['browser' => "TEXT NOT NULL DEFAULT ''", 'os' => "TEXT NOT NULL DEFAULT ''", 'human' => 'INTEGER NOT NULL DEFAULT 1']];
    foreach ($add as $table => $cols) {
        $have = array_column($pdo->query("PRAGMA table_info($table)")->fetchAll(), 'name');
        foreach ($cols as $col => $def) if (!in_array($col, $have, true)) $pdo->exec("ALTER TABLE $table ADD COLUMN $col $def");
    }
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
// $beacon: the visitor counter's last message as a page closes cannot carry the app's header, so for it the browser's own Origin header must match instead.
function guard_write(bool $beacon = false): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if (($_SERVER['HTTP_X_PDFMOOSIE'] ?? '') !== '1' && !($beacon && $origin !== '') && (sec_log(outside_level(), 'Request not sent by the app', null, '', (string) ($_GET['a'] ?? '')) || true)) fail('This request was not sent by the PDFMoosie app.', 403, 'forbidden');
    if ($origin !== '' && strtolower((string) parse_url($origin, PHP_URL_HOST)) !== strtolower(preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? ''))) fail('Cross-site requests are not allowed.', 403, 'forbidden');
}

function limit(string $kind, string $key, int $max, int $seconds, bool $count = true): void
{
    $since = time() - $seconds;
    if (random_int(1, 50) === 1) q('DELETE FROM hits WHERE at < ?', [time() - 86400]);
    if ((int) q('SELECT COUNT(*) FROM hits WHERE kind = ? AND k = ? AND at > ?', [$kind, $key, $since])->fetchColumn() >= $max && bump('blk_limit_' . $kind) && (!in_array($kind, ['login', 'login_ip', 'forgot', 'forgot_ip', 'signup', 'google', 'pwchange', 'verify_ip'], true) || sec_log('alert', 'Blocked: too many tries (' . $kind . ')', null, str_contains($kind, 'ip') ? '' : mask_email($key)) || true)) fail('Too many attempts. Please wait a few minutes and try again.', 429, 'slow_down');
    if ($count) q('INSERT INTO hits (kind, k, at) VALUES (?, ?, ?)', [$kind, $key, time()]);
}

function record(?int $userId, string $kind): void
{
    q('INSERT INTO activity (user_id, kind, ip, ua, at) VALUES (?, ?, ?, ?, ?)', [$userId, $kind, client_ip(), substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 300), time()]);
    if (random_int(1, 30) === 1) q('DELETE FROM activity WHERE at < ?', [time() - cfg()['activity_days'] * 86400]);
}

// ---- Security log --------------------------------------------------------------------------------------
// One line per security-relevant event, for the administrator: failed and blocked sign-ins, sign-ins from a new device,
// password and account changes, administrator actions and requests that did not come from the app. Kept for 90 days.
// level: info (routine), warn (worth a look), alert (likely an attack or misuse).
function mask_email(string $e): string { $e = strtolower(trim($e)); if (!str_contains($e, '@')) return $e === '' ? '' : mb_substr($e, 0, 1) . '•••'; [$a, $d] = explode('@', $e, 2); return mb_substr($a, 0, 1) . '•••@' . mb_substr($d, 0, 60); }
// A single request from outside the app is usually a scanner or bot knocking on a public address, so it is logged as information.
// Only many from one network address within an hour suggest someone probing the site, and that is an alert.
function outside_level(): string
{
    try { $ip = client_ip(); $n = (int) q("SELECT COUNT(*) FROM security WHERE kind = 'Request not sent by the app' AND ip = ? AND at > ?", [$ip, time() - 3600])->fetchColumn(); return $n >= 9 ? 'alert' : ($n >= 2 ? 'warn' : 'info'); }
    catch (Throwable $e) { return 'info'; }
}

function sec_log(string $level, string $kind, ?int $userId = null, string $who = '', string $detail = ''): void
{
    try {
        $today = time() - 86400; if ((int) q('SELECT COUNT(*) FROM security WHERE at > ?', [$today])->fetchColumn() > 2000) return; // a flood cannot fill the disk
        $ua = (string) ($_SERVER['HTTP_USER_AGENT'] ?? ''); [$b, $o] = ua_family($ua); [$c] = visitor_place();
        q('INSERT INTO security (at, level, kind, user_id, who, detail, ip, device, country) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [time(), $level, $kind, $userId, mb_substr($who, 0, 120), mb_substr($detail, 0, 300), client_ip(), $ua === '' ? 'Unknown' : "$b, $o", $c]);
        if (random_int(1, 50) === 1) q('DELETE FROM security WHERE at < ?', [time() - (int) cfg()['activity_days'] * 86400]);
    } catch (Throwable $e) { /* logging must never break the request */ }
}
// Has this account signed in before from this kind of device in this country?
function known_device(int $userId): bool
{
    $ua = (string) ($_SERVER['HTTP_USER_AGENT'] ?? ''); [$b, $o] = ua_family($ua); [$c] = visitor_place();
    return (bool) q("SELECT 1 FROM security WHERE user_id = ? AND kind IN ('Signed in', 'Signed in with Google', 'Signed in from a new device', 'Account created', 'Account created with Google') AND device = ? AND IFNULL(country, '') = ? LIMIT 1", [$userId, "$b, $o", $c])->fetch();
}

// ---- Visitor numbers ---------------------------------------------------------------------------------
// The day used for visitor numbers, in the site owner's time zone.
function stats_day(?int $t = null): string { return ((new DateTime('@' . ($t ?? time())))->setTimezone(new DateTimeZone((string) (cfg()['stats_tz'] ?? 'UTC'))))->format('Y-m-d'); }
// Adds to one of the day's counters (requests, bots stopped and so on). Never lets counting break a request.
function bump(string $k, int $n = 1): bool
{
    try { q('INSERT INTO daystat (day, k, n) VALUES (?, ?, ?) ON CONFLICT(day, k) DO UPDATE SET n = n + excluded.n', [stats_day(), substr($k, 0, 40), $n]); } catch (Throwable $e) { /* counting is best effort */ }
    return true;
}
// A secret that changes every day and is then thrown away. Visitors are counted by a scrambled code made from it,
// so one person counts once a day, and nobody can be followed from one day to the next. Addresses are never stored.
function daily_salt(): string
{
    $d = stats_day(); $row = q('SELECT v FROM meta WHERE k = ?', ['salt'])->fetch();
    $cur = $row ? json_decode((string) $row['v'], true) : null;
    if (is_array($cur) && ($cur['day'] ?? '') === $d) return (string) $cur['salt'];
    $salt = bin2hex(random_bytes(32));
    q('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', ['salt', json_encode(['day' => $d, 'salt' => $salt])]);
    return $salt;
}
// The browser and system family only (for example "Safari" and "iOS"), never the full browser string.
function ua_family(string $ua): array
{
    $b = preg_match('~Edg/~', $ua) ? 'Edge' : (preg_match('~OPR/|Opera~', $ua) ? 'Opera' : (preg_match('~SamsungBrowser~', $ua) ? 'Samsung Internet' : (preg_match('~Firefox/|FxiOS~', $ua) ? 'Firefox' : (preg_match('~Chrome/|CriOS~', $ua) ? 'Chrome' : (preg_match('~Safari/~', $ua) ? 'Safari' : 'Other')))));
    $o = preg_match('~iPhone|iPad|iPod~', $ua) ? 'iOS' : (preg_match('~Android~', $ua) ? 'Android' : (preg_match('~Windows~', $ua) ? 'Windows' : (preg_match('~Mac OS X|Macintosh~', $ua) ? 'macOS' : (preg_match('~CrOS~', $ua) ? 'ChromeOS' : (preg_match('~Linux~', $ua) ? 'Linux' : 'Other')))));
    return [$b, $o];
}

// Which bot it is, in words a person understands, for the Visitors page. Unknown bots are counted as "Other bots".
function bot_name(string $ua): string
{
    $known = ['googlebot' => 'google', 'google-inspectiontool' => 'google', 'storebot-google' => 'google', 'adsbot-google' => 'google', 'bingbot' => 'bing', 'applebot' => 'apple', 'duckduckbot' => 'duckduckgo', 'yandex' => 'yandex',
        'baiduspider' => 'baidu', 'petalbot' => 'petal', 'gptbot' => 'openai', 'chatgpt-user' => 'openai', 'oai-searchbot' => 'openai', 'claudebot' => 'anthropic', 'claude-user' => 'anthropic', 'perplexity' => 'perplexity', 'ccbot' => 'commoncrawl', 'bytespider' => 'bytedance',
        'ahrefsbot' => 'ahrefs', 'semrushbot' => 'semrush', 'mj12bot' => 'majestic', 'dotbot' => 'moz', 'facebookexternalhit' => 'facebook', 'meta-externalagent' => 'facebook', 'twitterbot' => 'x',
        'linkedinbot' => 'linkedin', 'slackbot' => 'slack', 'discordbot' => 'discord', 'whatsapp' => 'whatsapp', 'telegrambot' => 'telegram', 'redditbot' => 'reddit',
        'lighthouse' => 'lighthouse', 'pagespeed' => 'lighthouse', 'headlesschrome' => 'headless', 'uptime' => 'uptime', 'monitor' => 'uptime', 'curl' => 'curl', 'wget' => 'wget', 'python' => 'python', 'go-http' => 'go', 'java/' => 'java', 'okhttp' => 'java', 'scrapy' => 'scrapy'];
    if ($ua === '') return 'noname';
    $l = strtolower($ua); foreach ($known as $k => $name) if (str_contains($l, $k)) return $name;
    return 'other';
}

// Throwaway and automated mailboxes (temporary inboxes, and inboxes made for AI agents and bots). Accounts made with them are
// almost always bots or abuse, so sign-up asks for a regular address. More domains can be added in config.local.php
// as 'blocked_email_domains' => ['example.com']. Privacy relays that forward to a real inbox (such as SimpleLogin) are allowed.
const THROWAWAY_DOMAINS = ['agentmail.to', 'mailinator.com', '10minutemail.com', '10minutemail.net', 'guerrillamail.com', 'guerrillamail.net', 'guerrillamail.org', 'guerrillamailblock.com', 'sharklasers.com', 'grr.la', 'pokemail.net', 'spam4.me',
    'yopmail.com', 'yopmail.net', 'yopmail.fr', 'temp-mail.org', 'temp-mail.io', 'tempmail.com', 'tempmail.net', 'tempmail.dev', 'tempmailo.com', 'tempail.com', 'tempr.email', 'tmpmail.org', 'tmpmail.net', 'throwawaymail.com', 'getnada.com', 'nada.email',
    'dispostable.com', 'maildrop.cc', 'mailnesia.com', 'trashmail.com', 'trashmail.de', 'trashmail.net', 'fakeinbox.com', 'mohmal.com', 'emailondeck.com', 'mintemail.com', 'mailcatch.com', 'spamgourmet.com', 'burnermail.io', '1secmail.com', '1secmail.org',
    '1secmail.net', 'moakt.com', 'inboxkitten.com', 'mail.tm', 'mail.gw', 'emailfake.com', 'discard.email', 'mytemp.email', 'harakirimail.com', 'mailpoof.com', 'spambox.us', 'getairmail.com', 'dropmail.me', 'emltmp.com', 'linshiyouxiang.net', 'mailsac.com', 'inboxbear.com'];

function throwaway_email(string $email): bool
{
    $domain = strtolower(substr(strrchr($email, '@') ?: '', 1)); if ($domain === '') return false;
    $list = array_merge(THROWAWAY_DOMAINS, array_map('strtolower', (array) (cfg()['blocked_email_domains'] ?? [])));
    foreach ($list as $d) if ($domain === $d || str_ends_with($domain, '.' . $d)) return true;
    return false;
}

function is_bot_ua(string $ua): bool
{
    return $ua === '' || (bool) preg_match('~bot\b|bot/|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|curl|wget|python|scrapy|httpclient|okhttp|java/|go-http|phantom|selenium|puppeteer|playwright|facebookexternalhit|embedly|monitor|uptime~i', $ua);
}
// Where the visitor is, as Cloudflare reports it. Only trusted when the request really came through Cloudflare.
// Location headers are believed only when the request really came through Cloudflare: either the connection is from a
// Cloudflare address, or the host has already swapped in the visitor's own address (then it equals CF-Connecting-IP).
function geo_trusted(): array
{
    $remote = (string) ($_SERVER['REMOTE_ADDR'] ?? ''); $proxy = false;
    foreach ((array) cfg()['trusted_proxies'] as $range) if (ip_in($remote, $range)) { $proxy = true; break; }
    $ray = trim((string) ($_SERVER['HTTP_CF_RAY'] ?? '')) !== ''; $real = trim((string) ($_SERVER['HTTP_CF_CONNECTING_IP'] ?? ''));
    $swapped = !$proxy && $ray && $real !== '' && $real === $remote;
    return ['ok' => $proxy || $swapped, 'proxy' => $proxy, 'swapped' => $swapped, 'cloudflare' => $ray];
}
function visitor_place(): array
{
    if (!geo_trusted()['ok']) return ['', '', ''];
    $h = function (string $name): string { $v = (string) ($_SERVER[$name] ?? ''); if (str_contains($v, '%')) $v = rawurldecode($v); return mb_substr(trim(preg_replace('/[\x00-\x1f<>]+/u', '', $v) ?? ''), 0, 60); };
    $c = strtoupper($h('HTTP_CF_IPCOUNTRY')); if (!preg_match('/^[A-Z][A-Z0-9]$/', $c) || $c === 'XX') $c = '';
    return [$c, $h('HTTP_CF_REGION'), $h('HTTP_CF_IPCITY')];
}
// Detailed visit records are kept for 30 days. Older days are reduced to daily totals, then deleted.
function roll_up_visits(): void
{
    $cut = stats_day(time() - 30 * 86400);
    foreach (q('SELECT DISTINCT day FROM visits WHERE day < ?', [$cut])->fetchAll() as $r) {
        $d = $r['day']; $t = q('SELECT COUNT(DISTINCT vid) v, COUNT(*) s, COALESCE(SUM(secs), 0) t FROM visits WHERE day = ? AND admin = 0 AND human = 1', [$d])->fetch(); q('INSERT OR REPLACE INTO daystat (day, k, n) VALUES (?, ?, ?)', [$d, 'v_nohuman', (int) q('SELECT COUNT(*) FROM visits WHERE day = ? AND admin = 0 AND human = 0', [$d])->fetchColumn()]);
        foreach (['visitors' => $t['v'], 'sessions' => $t['s'], 'secs' => $t['t']] as $k => $n) q('INSERT OR REPLACE INTO daystat (day, k, n) VALUES (?, ?, ?)', [$d, "v_$k", (int) $n]);
        foreach (q('SELECT tool, SUM(opens) o, SUM(done) d FROM toolstat WHERE day = ? GROUP BY tool', [$d])->fetchAll() as $x) { q('INSERT OR REPLACE INTO daystat (day, k, n) VALUES (?, ?, ?)', [$d, 'open_' . $x['tool'], (int) $x['o']]); q('INSERT OR REPLACE INTO daystat (day, k, n) VALUES (?, ?, ?)', [$d, 'done_' . $x['tool'], (int) $x['d']]); }
        q('DELETE FROM toolstat WHERE day = ?', [$d]); q('DELETE FROM visits WHERE day = ?', [$d]);
    }
}

// A person's name as typed: no control characters or markup, one space between words, at most 60 characters.
function clean_name(mixed $n): string
{
    $n = preg_replace('/[\x00-\x1f\x7f<>]+/u', '', is_string($n) ? $n : '') ?? '';
    return mb_substr(trim(preg_replace('/\s+/u', ' ', $n) ?? ''), 0, 60);
}

// A profile picture arrives as a small image the browser has already shrunk. Anything else is refused.
function clean_avatar(mixed $a): string
{
    if (!is_string($a) || $a === '') return '';
    if (strlen($a) > 80000 || !preg_match('#^data:image/(jpeg|png|webp);base64,([A-Za-z0-9+/]+=*)$#', $a, $m)) fail('That picture could not be used. Please choose a JPG or PNG photo.', 400, 'bad_picture');
    $raw = (string) base64_decode($m[2], true);
    $ok = ['jpeg' => "\xFF\xD8\xFF", 'png' => "\x89PNG", 'webp' => 'RIFF'][$m[1]];
    if (!str_starts_with($raw, $ok)) fail('That picture could not be used. Please choose a JPG or PNG photo.', 400, 'bad_picture');
    return $a;
}

// Free text someone typed (feedback, an error message): no control characters, trimmed, capped.
function clean_text(mixed $t, int $max): string
{
    $t = preg_replace('/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]+/u', '', is_string($t) ? $t : '') ?? '';
    return mb_substr(trim($t), 0, $max);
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

// The wording of each account email, in English and French.
const MAILS = [
    'review' => [
        'en' => ['Please confirm you want to keep your PDFMoosie account', 'Is this your account?', 'We noticed activity on this PDFMoosie account that looks automated. If you created it, press the button within 48 hours and choose Keep my account. If we do not hear from you, the account and its saved files will be deleted.', 'Keep my account', 'If you did not create this account, you do not need to do anything: it will be deleted automatically.'],
        'fr' => ['Confirmez que vous voulez garder votre compte PDFMoosie', 'Ce compte est-il à vous ?', 'Nous avons remarqué sur ce compte PDFMoosie une activité qui semble automatisée. Si vous l\'avez créé, appuyez sur le bouton dans les 48 heures et choisissez Garder mon compte. Sans réponse, le compte et ses fichiers enregistrés seront supprimés.', 'Garder mon compte', 'Si vous n\'avez pas créé ce compte, vous n\'avez rien à faire : il sera supprimé automatiquement.'],
    ],
    'confirm' => [
        'en' => ['Confirm your PDFMoosie account', 'Confirm your email', 'Welcome to PDFMoosie. Press the button, then type the password you chose, to finish creating your account.', 'Confirm my email', 'The link works for 48 hours. If you did not create a PDFMoosie account, you can ignore this email and nothing will happen.'],
        'fr' => ['Confirmez votre compte PDFMoosie', 'Confirmez votre courriel', 'Bienvenue sur PDFMoosie. Appuyez sur le bouton, puis tapez le mot de passe que vous avez choisi, pour terminer la création de votre compte.', 'Confirmer mon courriel', "Le lien est valide pendant 48 heures. Si vous n'avez pas créé de compte PDFMoosie, vous pouvez ignorer ce courriel et rien ne se passera."],
    ],
    'exists' => [
        'en' => ['You already have a PDFMoosie account', 'You already have an account', 'Someone tried to create a PDFMoosie account with this address, but one already exists. You can sign in with it.', 'Sign in', 'If you forgot your password, use "Forgot your password?" on the sign-in page. If this was not you, no action is needed.'],
        'fr' => ['Vous avez déjà un compte PDFMoosie', 'Vous avez déjà un compte', "Quelqu'un a tenté de créer un compte PDFMoosie avec cette adresse, mais il en existe déjà un. Vous pouvez vous y connecter.", 'Connexion', "Si vous avez oublié votre mot de passe, utilisez « Mot de passe oublié? » sur la page de connexion. Si ce n'était pas vous, aucune action n'est requise."],
    ],
    'noaccount' => [
        'en' => ['Your PDFMoosie password request', 'No account uses this address', 'Someone asked to reset a PDFMoosie password for this address, but there is no account for it. If that was you, you may have signed up with a different email, or you can create an account now.', 'Create an account', 'If this was not you, no action is needed.'],
        'fr' => ['Votre demande de mot de passe PDFMoosie', "Aucun compte n'utilise cette adresse", "Quelqu'un a demandé la réinitialisation d'un mot de passe PDFMoosie pour cette adresse, mais aucun compte n'y est associé. Si c'était vous, vous vous êtes peut-être inscrit avec un autre courriel, ou vous pouvez créer un compte maintenant.", 'Créer un compte', "Si ce n'était pas vous, aucune action n'est requise."],
    ],
    'reset' => [
        'en' => ['Reset your PDFMoosie password', 'Choose a new password', 'We received a request to reset the password for your PDFMoosie account. Press the button to choose a new one.', 'Choose a new password', 'The link works for one hour. If you did not ask for this, you can ignore this email and your password stays the same.'],
        'fr' => ['Réinitialisez votre mot de passe PDFMoosie', 'Choisissez un nouveau mot de passe', 'Nous avons reçu une demande de réinitialisation du mot de passe de votre compte PDFMoosie. Appuyez sur le bouton pour en choisir un nouveau.', 'Choisir un nouveau mot de passe', "Le lien est valide pendant une heure. Si vous n'avez pas fait cette demande, vous pouvez ignorer ce courriel et votre mot de passe reste le même."],
    ],
];
const MAIL_FOOT = [
    'en' => ['If the button does not work, copy this link into your browser:', 'You are receiving this because this address was used at', 'Friendly PDF tools that keep your files on your own device. PDFMoosie is a product of HanLynx Inc., Canada.'],
    'fr' => ['Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :', 'Vous recevez ce courriel parce que cette adresse a été utilisée sur', 'Des outils PDF sympathiques qui gardent vos fichiers sur votre appareil. PDFMoosie est un produit de HanLynx Inc., Canada.'],
];

function mail_lang(mixed $v): string { return $v === 'fr' ? 'fr' : 'en'; }

// The designed version of an account email: logo, heading, a short message, one button and a plain footer.
function mail_html(string $title, string $lead, string $button, string $link, string $note, string $lang): string
{
    $e = fn(string $v): string => htmlspecialchars($v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $f = MAIL_FOOT[$lang]; $site = base_url(); $host = preg_replace('~^https?://~', '', $site);
    $font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
    $tbl = 'role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"'; $pad = 'padding-left:36px;padding-right:36px;';
    return "<!DOCTYPE html>\r\n<html lang=\"$lang\"><head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>" . $e($title) . "</title></head>\r\n"
        . "<body style=\"margin:0;padding:0;background:#f4f5f8;\">\r\n"
        . "<table $tbl style=\"background:#f4f5f8;\"><tr><td align=\"center\" style=\"padding:28px 12px;\">\r\n"
        . "<table $tbl bgcolor=\"#ffffff\" style=\"max-width:540px;background:#ffffff;border-radius:14px;\">\r\n"
        . "<tr><td style=\"padding-top:32px;$pad\"><a href=\"" . $e($site) . "\" style=\"text-decoration:none;\"><img src=\"" . $e($site) . "/assets/brand/logo-email.png\" width=\"170\" alt=\"PDFMoosie\" style=\"display:block;border:0;width:170px;height:auto;{$font}font-size:22px;font-weight:700;color:#102B60;\"></a></td></tr>\r\n"
        . "<tr><td style=\"{$font}font-size:27px;line-height:34px;font-weight:700;color:#102B60;padding-top:28px;$pad\">" . $e($title) . "</td></tr>\r\n"
        . "<tr><td style=\"padding-top:16px;$pad\"><table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr><td width=\"56\" height=\"4\" bgcolor=\"#E52427\" style=\"background:#E52427;font-size:0;line-height:0;border-radius:2px;\">&nbsp;</td></tr></table></td></tr>\r\n"
        . "<tr><td style=\"{$font}font-size:16px;line-height:25px;color:#33405c;padding-top:22px;$pad\">" . $e($lead) . "</td></tr>\r\n"
        . "<tr><td style=\"padding-top:26px;$pad\"><table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr><td bgcolor=\"#E52427\" style=\"background:#E52427;border-radius:10px;\">"
        . "<a href=\"" . $e($link) . "\" style=\"display:inline-block;padding:14px 26px;{$font}font-size:16px;line-height:20px;font-weight:700;color:#ffffff;text-decoration:none;\">" . $e($button) . "</a></td></tr></table></td></tr>\r\n"
        . "<tr><td style=\"{$font}font-size:14px;line-height:22px;color:#56607a;padding-top:22px;$pad\">" . $e($note) . "</td></tr>\r\n"
        . "<tr><td style=\"{$font}font-size:12.5px;line-height:19px;color:#7a849b;padding-top:18px;$pad\">" . $e($f[0]) . "<br><a href=\"" . $e($link) . "\" style=\"color:#102B60;word-break:break-all;\">" . $e($link) . "</a></td></tr>\r\n"
        . "<tr><td style=\"padding-top:28px;$pad\"><table $tbl><tr><td height=\"1\" bgcolor=\"#e1e5ef\" style=\"background:#e1e5ef;font-size:0;line-height:0;\">&nbsp;</td></tr></table></td></tr>\r\n"
        . "<tr><td style=\"{$font}font-size:12.5px;line-height:19px;color:#7a849b;padding-top:18px;padding-bottom:30px;$pad\">" . $e($f[1]) . " <a href=\"" . $e($site) . "\" style=\"color:#102B60;\">" . $e($host) . "</a>.<br>" . $e($f[2]) . "</td></tr>\r\n"
        . "</table>\r\n</td></tr></table>\r\n</body></html>";
}

// Sends one of the account emails ($kind is a key of MAILS) with its link, in the visitor's language.
function notify(string $to, string $kind, string $link, string $lang): bool
{
    [$subject, $title, $lead, $button, $note] = MAILS[$kind][$lang];
    $text = "$title\n\n$lead\n\n$button:\n$link\n\n$note";
    return send_mail($to, $subject, $text, mail_html($title, $lead, $button, $link, $note, $lang));
}

// Tells the people who run the site that something arrived. Capped per hour so a flood of messages cannot become a flood of email.
function notify_owner(string $what, string $from, string $message): void
{
    try {
        $c = cfg(); $to = $c['notify_email'] ?: $c['mail_from']; if (!$to) return;
        if ((int) q('SELECT COUNT(*) FROM hits WHERE kind = ? AND at > ?', ['notify', time() - 3600])->fetchColumn() >= 30) return;
        q('INSERT INTO hits (kind, k, at) VALUES (?, ?, ?)', ['notify', 'owner', time()]);
        $link = base_url() . '/#/admin'; $lead = "From: $from\n\n" . ($message !== '' ? $message : 'No message was added.');
        send_mail($to, "$what on " . $c['site_name'], "$what\n\n$lead\n\nOpen the administrator view:\n$link",
            mail_html($what, $lead, 'Open the administrator view', $link, 'You are receiving this because you run ' . $c['site_name'] . '.', 'en'));
    } catch (Throwable $e) { error_log('PDFMoosie notify: ' . $e->getMessage()); }
}

function send_mail(string $to, string $subject, string $text, ?string $html = null): bool
{
    $c = cfg();
    $text .= "\n\n" . $c['site_name'] . "\n" . base_url() . "\n";
    if ($c['env'] === 'test') return (bool) file_put_contents(data_dir() . '/mail.log', json_encode(['to' => $to, 'subject' => $subject, 'text' => $text, 'html' => $html]) . "\n", FILE_APPEND | LOCK_EX);
    $from = $c['mail_from'] ?: 'no-reply@' . host();
    $domain = substr(strrchr($from, '@') ?: '@' . host(), 1);
    // Sent from a real mailbox, with the headers mail providers expect, so messages are less likely to be treated as spam.
    // Some hosts put their own header in front of these and run the first line into it, which loses that line.
    // A spare first header takes that hit, so the From line with the site name always survives.
    $headers = ['X-PDFMoosie-Mail: 1', 'From: ' . $c['site_name'] . " <$from>", "Reply-To: $from", 'Message-ID: <' . bin2hex(random_bytes(12)) . "@$domain>", 'Date: ' . date('r'), 'MIME-Version: 1.0', 'Auto-Submitted: auto-generated'];
    $text = str_replace("\n", "\r\n", str_replace("\r\n", "\n", $text));
    if ($html === null) { $headers[] = 'Content-Type: text/plain; charset=UTF-8'; $headers[] = 'Content-Transfer-Encoding: 8bit'; $body = $text; }
    else {
        // Both a plain and a designed version travel together; the mail app shows whichever it prefers.
        $b = 'pdfmoosie-' . bin2hex(random_bytes(12)); $headers[] = "Content-Type: multipart/alternative; boundary=\"$b\"";
        $body = "--$b\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n$text\r\n--$b\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n$html\r\n--$b--\r\n";
    }
    // Plain subjects go out as they are; only subjects with accents are encoded.
    $subj = preg_match('/[^\x20-\x7E]/', $subject) ? '=?UTF-8?B?' . base64_encode($subject) . '?=' : $subject;
    // Name the sender on the envelope too; if the host refuses that, send without it.
    return @mail($to, $subj, $body, implode("\r\n", $headers), '-f' . $from) || @mail($to, $subj, $body, implode("\r\n", $headers));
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

// Like unseal(), but answers null instead of stopping when the file was changed or damaged after it was saved.
function try_unseal(string $blob): ?string
{
    if (strlen($blob) < 31 || substr($blob, 0, 3) !== 'PM1') return null;
    $pt = openssl_decrypt(substr($blob, 31), 'aes-256-gcm', file_key(), OPENSSL_RAW_DATA, substr($blob, 3, 12), substr($blob, 15, 16));
    return $pt === false ? null : $pt;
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
    $u = q('SELECT * FROM users WHERE id = ?', [$userId])->fetch(); $c = cfg(); $adm = $u && is_admin($u);
    return ['count' => (int) $r['n'], 'bytes' => (int) $r['bytes'], 'quota' => $adm ? ($c['admin_quota_bytes'] ?? $c['user_quota_bytes']) : $c['user_quota_bytes'],
        'max_file' => $adm ? ($c['admin_max_file_bytes'] ?? $c['max_file_bytes']) : $c['max_file_bytes'], 'max_docs' => $c['max_docs']];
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
    return ['email' => $u['email'], 'first_name' => (string) ($u['first_name'] ?? ''), 'last_name' => (string) ($u['last_name'] ?? ''), 'avatar' => (string) ($u['avatar'] ?? ''), 'has_password' => $u['pass'] !== '', 'created' => (int) $u['created'], 'admin' => is_admin($u), 'keeps_files' => keeps_files($u), 'retention_days' => cfg()['retention_days']];
}

// Deletes saved documents that have passed their keep-until date.
// Deletes an account with everything it holds. Used by the owner, by an administrator, and when a review runs out.
function remove_user(int $userId): void
{
    q('UPDATE visits SET user_id = NULL WHERE user_id = ?', [$userId]); // the visit stays in the count, no longer tied to anyone
    remove_docs($userId); q('DELETE FROM kv WHERE user_id = ?', [$userId]); q('DELETE FROM tokens WHERE user_id = ?', [$userId]); q('DELETE FROM users WHERE id = ?', [$userId]);
}

const UNCONFIRMED_DAYS = 7;
const UNCONFIRMED = 'verified = 0 AND created < ? AND NOT EXISTS (SELECT 1 FROM tokens t WHERE t.user_id = users.id AND t.expires >= ?) AND NOT EXISTS (SELECT 1 FROM docs d WHERE d.user_id = users.id)';

// Problem reports are kept for 90 days. Messages from the contact form (no account) for at most a year, as the privacy policy says.
function purge_notes(): void
{
    q('DELETE FROM notes WHERE kind = ? AND created < ?', ['error', time() - 90 * 86400]);
    q("DELETE FROM notes WHERE user_id IS NULL AND kind != 'error' AND created < ?", [time() - 365 * 86400]);
}

function purge_expired(): void
{
    purge_notes();
    // Accounts an administrator asked to confirm, where nobody confirmed in time.
    foreach (q('SELECT id, email FROM users WHERE review_until > 0 AND review_until < ?', [time()])->fetchAll() as $u) { sec_log('warn', 'Account deleted: not confirmed in time', null, $u['email']); remove_user((int) $u['id']); }
    // Sign-ups that nobody confirmed. One statement, so an account confirmed at this moment is safe. An account whose email link still works waits until
    // the link runs out, and one that holds a file (which cannot normally happen) is left alone. Only the number is written down, no addresses.
    $n = q('DELETE FROM users WHERE ' . UNCONFIRMED, [time() - UNCONFIRMED_DAYS * 86400, time()])->rowCount();
    if ($n > 0) q('INSERT INTO security (at, level, kind, detail, ip, device) VALUES (?, ?, ?, ?, ?, ?)', [time(), 'info', 'Sign-ups never confirmed were deleted', (string) $n, '', '']); // not tied to the visitor who happened to be here
    $rows = q('SELECT id, file FROM docs WHERE expires IS NOT NULL AND expires < ?', [time()])->fetchAll();
    foreach ($rows as $d) { @unlink(data_dir() . '/docs/' . $d['file']); q('DELETE FROM docs WHERE id = ?', [$d['id']]); }
}

function remove_docs(int $userId): void
{
    foreach (q('SELECT file FROM docs WHERE user_id = ?', [$userId])->fetchAll() as $d) @unlink(data_dir() . '/docs/' . $d['file']);
    q('DELETE FROM docs WHERE user_id = ?', [$userId]);
}
