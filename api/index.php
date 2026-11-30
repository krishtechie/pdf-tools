<?php
declare(strict_types=1);
// PDFMoosie account service: sign up, sign in, saved documents, synced settings and sign-in history.
require __DIR__ . '/lib/app.php';

set_exception_handler(function (Throwable $e) {
    error_log('PDFMoosie API: ' . $e->getMessage());
    out(['ok' => false, 'error' => 'server', 'message' => 'Something went wrong on the server. Please try again.'], 500);
});

$a = preg_replace('/[^a-z_]/', '', (string) ($_GET['a'] ?? ''));
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method !== 'GET') guard_write();
if (random_int(1, 25) === 1) purge_expired();
$GENERIC = 'If that address can be used, we have sent it an email. Check your inbox and spam folder.';

switch ("$method $a") {
    case 'GET health':
        $dir = cfg()['data_dir'];
        out(['ok' => true, 'sqlite' => in_array('sqlite', PDO::getAvailableDrivers(), true), 'openssl' => function_exists('openssl_encrypt'), 'mail' => function_exists('mail'),
            'storage' => (is_dir($dir) || @mkdir($dir, 0700, true)) && is_writable($dir), 'admin_set' => count((array) cfg()['admin_emails']) > 0, 'google' => google_on()]);

    case 'GET me':
        $u = current_user();
        out(['ok' => true, 'user' => $u ? public_user($u) : null, 'usage' => $u ? usage((int) $u['id']) : null, 'google' => google_on()]);

    case 'POST signup':
        $in = body(); $email = clean_email($in['email'] ?? ''); $pass = clean_password($in['password'] ?? '');
        limit('signup', client_ip(), 8, 3600);
        $u = q('SELECT * FROM users WHERE email = ?', [$email])->fetch();
        if (!$u) {
            q('INSERT INTO users (email, pass, created) VALUES (?, ?, ?)', [$email, password_hash($pass, PASSWORD_DEFAULT), time()]);
            $u = q('SELECT * FROM users WHERE email = ?', [$email])->fetch();
        }
        if (!(int) $u['verified']) {
            $t = make_token((int) $u['id'], 'verify', 2 * 86400);
            send_mail($email, 'Confirm your PDFMoosie account', "Welcome to PDFMoosie.\n\nConfirm your email address to finish creating your account:\n" . base_url() . "/#/verify?token=$t\n\nThe link works for 48 hours. If you did not ask for this, you can ignore this email.");
        } else {
            send_mail($email, 'You already have a PDFMoosie account', "Someone tried to create a PDFMoosie account with this address, but you already have one.\n\nSign in here:\n" . base_url() . "/#/login\n\nIf you forgot your password, use \"Forgot password\" on that page.");
        }
        out(['ok' => true, 'message' => $GENERIC]); // same answer whether or not the address was already registered

    case 'POST resend':
        $email = clean_email(body()['email'] ?? ''); limit('resend', $email, 3, 3600);
        $u = q('SELECT * FROM users WHERE email = ?', [$email])->fetch();
        if ($u && !(int) $u['verified']) { $t = make_token((int) $u['id'], 'verify', 2 * 86400); send_mail($email, 'Confirm your PDFMoosie account', "Confirm your email address to finish creating your account:\n" . base_url() . "/#/verify?token=$t\n\nThe link works for 48 hours."); }
        out(['ok' => true, 'message' => $GENERIC]);

    case 'POST verify':
        $row = take_token(body()['token'] ?? '', 'verify') ?? fail('This confirmation link has expired or was already used. Ask for a new one from the sign-in page.', 400, 'bad_token');
        q('UPDATE users SET verified = 1 WHERE id = ?', [$row['user_id']]);
        record((int) $row['user_id'], 'Email confirmed');
        out(['ok' => true]);

    case 'POST login':
        $in = body(); $email = clean_email($in['email'] ?? ''); $pass = (string) ($in['password'] ?? '');
        limit('login_ip', client_ip(), 30, 900, false); limit('login', $email, 6, 900, false);
        $u = q('SELECT * FROM users WHERE email = ?', [$email])->fetch();
        // Always check a hash, so a missing account takes as long as a wrong password.
        $ok = password_verify($pass, $u ? $u['pass'] : '$2y$10$n3J1YVHd0XNZInPofnXRre1c5NdNyAKr1u4Ke6/CXqSph9A0uzR4W') && $u;
        if (!$ok) {
            q('INSERT INTO hits (kind, k, at) VALUES (?, ?, ?), (?, ?, ?)', ['login', $email, time(), 'login_ip', client_ip(), time()]);
            if ($u) record((int) $u['id'], 'Failed sign-in attempt');
            fail('That email and password do not match.', 401, 'bad_login');
        }
        if (!(int) $u['verified']) fail('Please confirm your email address first. Check your inbox, or ask for a new link.', 403, 'unverified');
        if (password_needs_rehash($u['pass'], PASSWORD_DEFAULT)) q('UPDATE users SET pass = ? WHERE id = ?', [password_hash($pass, PASSWORD_DEFAULT), $u['id']]);
        start_session(); session_regenerate_id(true);
        $_SESSION['uid'] = (int) $u['id']; $_SESSION['epoch'] = (int) $u['epoch'];
        q('DELETE FROM hits WHERE kind = ? AND k = ?', ['login', $email]);
        record((int) $u['id'], 'Signed in');
        out(['ok' => true, 'user' => public_user($u), 'usage' => usage((int) $u['id'])]);

    case 'POST logout':
        $u = current_user();
        if ($u) record((int) $u['id'], 'Signed out');
        if (session_status() === PHP_SESSION_ACTIVE) { $_SESSION = []; session_destroy(); }
        setcookie('pdfmoosie', '', ['expires' => 1, 'path' => '/', 'secure' => is_https(), 'httponly' => true, 'samesite' => 'Strict']);
        out(['ok' => true]);

    case 'POST forgot':
        $email = clean_email(body()['email'] ?? ''); limit('forgot', $email, 3, 3600); limit('forgot_ip', client_ip(), 10, 3600);
        $u = q('SELECT * FROM users WHERE email = ?', [$email])->fetch();
        if ($u) { $t = make_token((int) $u['id'], 'reset', 3600); send_mail($email, 'Reset your PDFMoosie password', "Use this link to choose a new password:\n" . base_url() . "/#/reset?token=$t\n\nThe link works for one hour. If you did not ask for this, you can ignore this email and your password stays the same."); }
        out(['ok' => true, 'message' => $GENERIC]);

    case 'POST reset':
        $in = body(); $pass = clean_password($in['password'] ?? '');
        $row = take_token($in['token'] ?? '', 'reset') ?? fail('This reset link has expired or was already used. Ask for a new one.', 400, 'bad_token');
        q('UPDATE users SET pass = ?, verified = 1, epoch = epoch + 1 WHERE id = ?', [password_hash($pass, PASSWORD_DEFAULT), $row['user_id']]);
        record((int) $row['user_id'], 'Password reset by email');
        out(['ok' => true]);

    case 'POST password':
        $u = need_user(); $in = body();
        limit('pwchange', (string) $u['id'], 8, 3600);
        // An account made with Google has no password yet, so there is no current one to check.
        if ($u['pass'] !== '' && !password_verify((string) ($in['current'] ?? ''), $u['pass'])) fail('Your current password is not right.', 403, 'bad_login');
        $new = clean_password($in['password'] ?? '');
        q('UPDATE users SET pass = ?, epoch = epoch + 1 WHERE id = ?', [password_hash($new, PASSWORD_DEFAULT), $u['id']]);
        $_SESSION['epoch'] = (int) $u['epoch'] + 1; // stay signed in here, sign out everywhere else
        record((int) $u['id'], 'Password changed');
        out(['ok' => true]);

    case 'GET activity':
        $u = need_user();
        out(['ok' => true, 'activity' => q('SELECT kind, ip, ua, at FROM activity WHERE user_id = ? ORDER BY id DESC LIMIT 60', [$u['id']])->fetchAll(), 'kept_days' => cfg()['activity_days']]);

    case 'GET data':
        $u = need_user(); $o = [];
        foreach (q('SELECT k, v FROM kv WHERE user_id = ?', [$u['id']])->fetchAll() as $r) $o[$r['k']] = json_decode($r['v'], true);
        out(['ok' => true, 'data' => (object) $o]);

    case 'POST data':
        $u = need_user(); $in = body(); $k = (string) ($in['key'] ?? '');
        if (!in_array($k, ['settings', 'signatures'], true)) fail('That setting cannot be saved.');
        $v = json_encode($in['value'] ?? null);
        if (strlen($v) > 500000) fail('That is too much data to save.');
        q('INSERT INTO kv (user_id, k, v, updated) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, k) DO UPDATE SET v = excluded.v, updated = excluded.updated', [$u['id'], $k, $v, time()]);
        out(['ok' => true]);

    case 'GET docs':
        $u = need_user(); purge_expired();
        out(['ok' => true, 'docs' => q('SELECT id, name, size, mime, tool, created, expires FROM docs WHERE user_id = ? ORDER BY id DESC', [$u['id']])->fetchAll(), 'usage' => usage((int) $u['id']), 'user' => public_user($u)]);

    case 'PUT doc':
        $u = need_user(); $c = cfg(); $use = usage((int) $u['id']);
        $len = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
        if ($len > $c['max_file_bytes']) fail('That file is larger than the ' . round($c['max_file_bytes'] / 1048576) . ' MB limit for saved documents.', 413, 'too_big');
        if ($use['count'] >= $c['max_docs']) fail('You have reached the limit of saved documents. Delete some to make room.', 413, 'full');
        $bytes = file_get_contents('php://input', false, null, 0, $c['max_file_bytes'] + 1);
        $size = strlen((string) $bytes);
        if ($size === 0) fail('The file arrived empty. Please try again.');
        if ($size > $c['max_file_bytes']) fail('That file is too large to save to your account.', 413, 'too_big');
        if ($use['bytes'] + $size > $c['user_quota_bytes']) fail('Your account storage is full. Delete some saved documents to make room.', 413, 'full');
        if ((int) q('SELECT COALESCE(SUM(size), 0) FROM docs')->fetchColumn() + $size > $c['server_quota_bytes']) fail('Saved-document storage is full right now. Please try again later.', 507, 'full');
        // Only the kinds of file the tools produce are accepted, decided by the file's own contents.
        $name = trim(preg_replace('/[\x00-\x1f\\\\\/:*?"<>|]+/', '_', (string) ($_GET['name'] ?? 'document')));
        $name = mb_substr($name === '' ? 'document' : $name, 0, 150);
        if (str_starts_with($bytes, '%PDF-')) $mime = 'application/pdf';
        elseif (str_starts_with($bytes, "\xFF\xD8\xFF")) $mime = 'image/jpeg';
        elseif (str_starts_with($bytes, "\x89PNG\r\n\x1a\n")) $mime = 'image/png';
        elseif (preg_match('/\.txt$/i', $name) && mb_check_encoding($bytes, 'UTF-8') && !str_contains($bytes, "\0")) $mime = 'text/plain';
        else fail('Only PDF, JPG, PNG and text files can be saved to your account.', 415, 'bad_type');
        $file = bin2hex(random_bytes(16));
        file_put_contents(data_dir() . "/docs/$file", seal($bytes), LOCK_EX);
        $expires = keeps_files($u) ? null : time() + $c['retention_days'] * 86400;
        q('INSERT INTO docs (user_id, name, size, mime, tool, file, created, expires) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [$u['id'], $name, $size, $mime, preg_replace('/[^a-z0-9-]/', '', (string) ($_GET['tool'] ?? '')), $file, time(), $expires]);
        out(['ok' => true, 'id' => (int) db()->lastInsertId(), 'expires' => $expires, 'usage' => usage((int) $u['id'])]);

    case 'GET doc':
        $u = need_user();
        $d = q('SELECT * FROM docs WHERE id = ? AND user_id = ?', [(int) ($_GET['id'] ?? 0), $u['id']])->fetch() ?: fail('That document was not found. It may have been deleted.', 404, 'missing');
        $path = data_dir() . '/docs/' . $d['file'];
        if (!is_file($path)) fail('That document is no longer on the server.', 404, 'missing');
        $plain = unseal((string) file_get_contents($path));
        header('Content-Type: ' . $d['mime']); header('Content-Length: ' . strlen($plain)); header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff');
        header("Content-Disposition: attachment; filename*=UTF-8''" . rawurlencode($d['name']));
        echo $plain; exit;

    case 'POST doc_delete':
        $u = need_user();
        $d = q('SELECT * FROM docs WHERE id = ? AND user_id = ?', [(int) (body()['id'] ?? 0), $u['id']])->fetch() ?: fail('That document was not found.', 404, 'missing');
        @unlink(data_dir() . '/docs/' . $d['file']); q('DELETE FROM docs WHERE id = ?', [$d['id']]);
        out(['ok' => true, 'usage' => usage((int) $u['id'])]);

    case 'GET export':
        $u = need_user(); $o = [];
        foreach (q('SELECT k, v FROM kv WHERE user_id = ?', [$u['id']])->fetchAll() as $r) $o[$r['k']] = json_decode($r['v'], true);
        header('Content-Disposition: attachment; filename="pdfmoosie-account-data.json"');
        out(['account' => public_user($u), 'sign_in_history' => q('SELECT kind, ip, ua, at FROM activity WHERE user_id = ? ORDER BY id DESC', [$u['id']])->fetchAll(),
            'saved_documents' => q('SELECT name, size, mime, tool, created, expires FROM docs WHERE user_id = ? ORDER BY id DESC', [$u['id']])->fetchAll(), 'synced_data' => (object) $o, 'exported_at' => time()]);

    case 'POST delete_account':
        $u = need_user();
        $in = body();
        if ($u['pass'] === '') { if (strcasecmp(trim((string) ($in['confirm'] ?? '')), $u['email']) !== 0) fail('Type your email address exactly to confirm, so the account was not deleted.', 403, 'bad_login'); }
        elseif (!password_verify((string) ($in['password'] ?? ''), $u['pass'])) fail('Your password is not right, so the account was not deleted.', 403, 'bad_login');
        remove_docs((int) $u['id']); q('DELETE FROM users WHERE id = ?', [$u['id']]);
        $_SESSION = []; session_destroy();
        out(['ok' => true]);

    /* ----- administrators only ----- */
    case 'GET admin_users':
        $u = need_user(); if (!is_admin($u)) fail('Administrators only.', 403, 'forbidden');
        $rows = q('SELECT u.id, u.email, u.verified, u.keep_files, u.created, COUNT(d.id) docs, COALESCE(SUM(d.size), 0) bytes, (SELECT MAX(at) FROM activity a WHERE a.user_id = u.id AND a.kind = ?) last_seen FROM users u LEFT JOIN docs d ON d.user_id = u.id GROUP BY u.id ORDER BY u.id DESC LIMIT 500', ['Signed in'])->fetchAll();
        foreach ($rows as &$r) $r['admin'] = is_admin($r);
        out(['ok' => true, 'users' => $rows, 'retention_days' => cfg()['retention_days'], 'total_bytes' => (int) q('SELECT COALESCE(SUM(size), 0) FROM docs')->fetchColumn(), 'server_quota' => cfg()['server_quota_bytes']]);

    case 'POST admin_keep':
        $u = need_user(); if (!is_admin($u)) fail('Administrators only.', 403, 'forbidden');
        $in = body(); $id = (int) ($in['id'] ?? 0); $keep = !empty($in['keep']) ? 1 : 0;
        $t = q('SELECT * FROM users WHERE id = ?', [$id])->fetch() ?: fail('That account was not found.', 404, 'missing');
        q('UPDATE users SET keep_files = ? WHERE id = ?', [$keep, $id]);
        // Granting keeps their existing documents; removing it starts the normal countdown from today.
        q('UPDATE docs SET expires = ? WHERE user_id = ?', [$keep || is_admin($t) ? null : time() + cfg()['retention_days'] * 86400, $id]);
        record($id, $keep ? 'An administrator allowed this account to keep files' : 'An administrator removed the keep-files permission');
        out(['ok' => true]);

    default:
        fail('Unknown request.', 404, 'not_found');
}
