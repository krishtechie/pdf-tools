<?php
declare(strict_types=1);
// PDFMoosie account service: sign up, sign in, saved documents, synced settings and sign-in history.
require __DIR__ . '/lib/app.php';

set_exception_handler(function (Throwable $e) {
    error_log('PDFMoosie API: ' . $e->getMessage()); bump('req_500');
    out(['ok' => false, 'error' => 'server', 'message' => 'Something went wrong on the server. Please try again.'], 500);
});

$a = preg_replace('/[^a-z_]/', '', (string) ($_GET['a'] ?? ''));
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($a !== 'hit') bump('req');
if ($method !== 'GET') guard_write($a === 'hit');
if (random_int(1, 25) === 1) purge_expired();
$GENERIC = 'If that address can be used, we have sent it an email. Check your inbox and spam folder.';

switch ("$method $a") {
    case 'GET health':
        // Everyone may ask whether the site is up. How the server is set up is shown to an administrator only.
        $u = current_user(); if (!$u || !is_admin($u)) out(['ok' => true]);
        $dir = cfg()['data_dir'];
        out(['ok' => true, 'sqlite' => in_array('sqlite', PDO::getAvailableDrivers(), true), 'openssl' => function_exists('openssl_encrypt'), 'mail' => function_exists('mail'),
            'storage' => (is_dir($dir) || @mkdir($dir, 0700, true)) && is_writable($dir), 'admin_set' => count((array) cfg()['admin_emails']) > 0, 'google' => google_on()]);

    case 'GET me':
        $u = current_user();
        out(['ok' => true, 'user' => $u ? public_user($u) : null, 'usage' => $u ? usage((int) $u['id']) : null, 'google' => google_on()]);

    case 'POST signup':
        $in = body(); $email = clean_email($in['email'] ?? ''); $pass = clean_password($in['password'] ?? '');
        if (clean_name($in['first_name'] ?? '') === '' || clean_name($in['last_name'] ?? '') === '') fail('Please type your first and last name.', 400, 'no_name');
        limit('signup', client_ip(), 8, 3600); limit('signup_email', $email, 5, 3600); // nobody's inbox can be filled from many places
        if (throwaway_email($email)) { sec_log('warn', 'Sign-up refused: throwaway or automated email', null, $email); fail('Please use your regular email address. Temporary and automated mailboxes cannot be used for an account.', 400, 'throwaway_email'); }
        $u = q('SELECT * FROM users WHERE email = ?', [$email])->fetch();
        if (!$u) {
            q('INSERT INTO users (email, pass, first_name, last_name, created) VALUES (?, ?, ?, ?, ?)', [$email, password_hash($pass, PASSWORD_DEFAULT), clean_name($in['first_name'] ?? ''), clean_name($in['last_name'] ?? ''), time()]);
            sec_log('info', 'Account created', (int) db()->lastInsertId(), $email);
            $u = q('SELECT * FROM users WHERE email = ?', [$email])->fetch();
        }
        // The address belongs to nobody until its owner confirms it, so the newest sign-up decides the password and the name. "verified = 0" is checked
        // by the database itself: an account that is confirmed at this very moment keeps its own password.
        elseif (!(int) $u['verified']) {
            q('UPDATE users SET pass = ?, first_name = ?, last_name = ?, epoch = epoch + 1 WHERE id = ? AND verified = 0', [password_hash($pass, PASSWORD_DEFAULT), clean_name($in['first_name'] ?? ''), clean_name($in['last_name'] ?? ''), $u['id']]);
            $u = q('SELECT * FROM users WHERE email = ?', [$email])->fetch() ?: $u;
        }
        if (!(int) $u['verified']) {
            $t = make_token((int) $u['id'], 'verify', 2 * 86400);
            notify($email, 'confirm', base_url() . "/#/verify?token=$t", mail_lang($in['lang'] ?? ''));
        } else {
            notify($email, 'exists', base_url() . '/#/login', mail_lang($in['lang'] ?? ''));
        }
        out(['ok' => true, 'message' => $GENERIC]); // same answer whether or not the address was already registered

    case 'POST resend':
        $in = body(); $email = clean_email($in['email'] ?? ''); limit('resend_ip', client_ip(), 10, 3600); limit('resend', $email, 3, 3600);
        $u = q('SELECT * FROM users WHERE email = ?', [$email])->fetch();
        if ($u && !(int) $u['verified']) { $t = make_token((int) $u['id'], 'verify', 2 * 86400); notify($email, 'confirm', base_url() . "/#/verify?token=$t", mail_lang($in['lang'] ?? '')); }
        elseif ($u) notify($email, 'exists', base_url() . '/#/login', mail_lang($in['lang'] ?? ''));
        out(['ok' => true, 'message' => $GENERIC]);

    case 'POST verify':
        // The link proves who owns the address, the password proves that the same person chose it. Both are needed, so an account that a stranger
        // started with this address can never be confirmed with the stranger's password.
        $in = body(); $pass = (string) ($in['password'] ?? '');
        if ($pass === '') fail('Reload this page, then type the password you chose when you signed up.', 400, 'need_password'); // also what an older copy of the page gets
        limit('verify_ip', client_ip(), 10, 900, false); $miss = fn() => q('INSERT INTO hits (kind, k, at) VALUES (?, ?, ?)', ['verify_ip', client_ip(), time()]);
        $gone = 'This confirmation link has expired or was already used. Ask for a new one from the sign-in page.'; $hash = hash('sha256', (string) ($in['token'] ?? ''));
        $row = q("SELECT u.id, u.email, u.pass, u.epoch FROM tokens t JOIN users u ON u.id = t.user_id WHERE t.hash = ? AND t.kind = 'verify' AND t.expires >= ? AND u.verified = 0", [$hash, time()])->fetch();
        if (!$row) { $miss(); fail($gone, 400, 'bad_token'); }
        if (!password_verify($pass, $row['pass'])) {
            $miss(); sec_log('warn', 'Email not confirmed: wrong password', (int) $row['id'], $row['email']);
            fail('That is not the password chosen at sign-up. Try again, or press "Forgot your password?" to choose a new one.', 403, 'bad_password'); // the link still works
        }
        // "epoch" is still the one the password was checked against: a sign-up that changed the password in the meantime is not confirmed by accident.
        if (q('UPDATE users SET verified = 1 WHERE id = ? AND verified = 0 AND epoch = ?', [$row['id'], $row['epoch']])->rowCount() !== 1) fail($gone, 400, 'bad_token');
        q("DELETE FROM tokens WHERE user_id = ? AND kind = 'verify'", [$row['id']]);
        record((int) $row['id'], 'Email confirmed'); sec_log('info', 'Email confirmed', (int) $row['id']);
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
            sec_log('warn', $u ? 'Failed sign-in: wrong password' : 'Failed sign-in: no such account', $u ? (int) $u['id'] : null, $u ? $u['email'] : mask_email($email));
            fail('That email and password do not match.', 401, 'bad_login');
        }
        if (!(int) $u['verified']) fail('Please confirm your email address first. Check your inbox, or ask for a new link.', 403, 'unverified');
        if (password_needs_rehash($u['pass'], PASSWORD_DEFAULT)) q('UPDATE users SET pass = ? WHERE id = ?', [password_hash($pass, PASSWORD_DEFAULT), $u['id']]);
        start_session(); session_regenerate_id(true);
        $_SESSION['uid'] = (int) $u['id']; $_SESSION['epoch'] = (int) $u['epoch'];
        q('DELETE FROM hits WHERE kind = ? AND k = ?', ['login', $email]);
        record((int) $u['id'], 'Signed in'); $fresh = !known_device((int) $u['id']); sec_log($fresh ? 'warn' : 'info', $fresh ? 'Signed in from a new device' : 'Signed in', (int) $u['id'], $u['email']);
        out(['ok' => true, 'user' => public_user($u), 'usage' => usage((int) $u['id'])]);

    case 'POST logout':
        $u = current_user();
        if ($u) record((int) $u['id'], 'Signed out');
        if (session_status() === PHP_SESSION_ACTIVE) { $_SESSION = []; session_destroy(); }
        setcookie('pdfmoosie', '', ['expires' => 1, 'path' => '/', 'secure' => is_https(), 'httponly' => true, 'samesite' => 'Strict']);
        out(['ok' => true]);

    case 'POST forgot':
        $in = body(); $email = clean_email($in['email'] ?? ''); limit('forgot', $email, 3, 3600); limit('forgot_ip', client_ip(), 10, 3600);
        $u = q('SELECT * FROM users WHERE email = ?', [$email])->fetch();
        // Every request gets an email, so the page can say one was sent without revealing whether the address has an account.
        sec_log('info', $u ? 'Password reset requested' : 'Password reset asked for an unknown address', $u ? (int) $u['id'] : null, $u ? $email : mask_email($email));
        if ($u) { $t = make_token((int) $u['id'], 'reset', 3600); notify($email, 'reset', base_url() . "/#/reset?token=$t", mail_lang($in['lang'] ?? '')); }
        else notify($email, 'noaccount', base_url() . '/#/signup', mail_lang($in['lang'] ?? ''));
        out(['ok' => true, 'message' => $GENERIC]);

    case 'POST reset':
        $in = body(); $pass = clean_password($in['password'] ?? '');
        $row = take_token($in['token'] ?? '', 'reset') ?? fail('This reset link has expired or was already used. Ask for a new one.', 400, 'bad_token');
        q('UPDATE users SET pass = ?, verified = 1, epoch = epoch + 1 WHERE id = ?', [password_hash($pass, PASSWORD_DEFAULT), $row['user_id']]);
        record((int) $row['user_id'], 'Password reset by email'); sec_log('warn', 'Password reset by email', (int) $row['user_id']);
        out(['ok' => true]);

    case 'POST password':
        $u = need_user(); $in = body();
        limit('pwchange', (string) $u['id'], 8, 3600);
        // An account made with Google has no password yet, so there is no current one to check.
        if ($u['pass'] !== '' && !password_verify((string) ($in['current'] ?? ''), $u['pass'])) fail('Your current password is not right.', 403, 'bad_login');
        $new = clean_password($in['password'] ?? '');
        q('UPDATE users SET pass = ?, epoch = epoch + 1 WHERE id = ?', [password_hash($new, PASSWORD_DEFAULT), $u['id']]);
        $_SESSION['epoch'] = (int) $u['epoch'] + 1; // stay signed in here, sign out everywhere else
        record((int) $u['id'], 'Password changed'); sec_log('warn', 'Password changed', (int) $u['id'], $u['email']);
        out(['ok' => true]);

    case 'POST profile':
        $u = need_user(); limit('profile', (string) $u['id'], 60, 3600); $in = body();
        $first = clean_name($in['first_name'] ?? ''); $last = clean_name($in['last_name'] ?? '');
        if ($first === '') fail('Please enter your first name.', 400, 'bad_name');
        $avatar = array_key_exists('avatar', $in) ? clean_avatar($in['avatar']) : (string) $u['avatar'];
        q('UPDATE users SET first_name = ?, last_name = ?, avatar = ? WHERE id = ?', [$first, $last, $avatar, $u['id']]);
        record((int) $u['id'], 'Profile updated');
        out(['ok' => true, 'user' => public_user(q('SELECT * FROM users WHERE id = ?', [$u['id']])->fetch())]);

    case 'GET activity':
        $u = need_user();
        out(['ok' => true, 'activity' => q('SELECT kind, ip, ua, at FROM activity WHERE user_id = ? ORDER BY id DESC LIMIT 60', [$u['id']])->fetchAll(), 'kept_days' => cfg()['activity_days']]);

    case 'GET data':
        $u = need_user(); $o = [];
        foreach (q('SELECT k, v FROM kv WHERE user_id = ?', [$u['id']])->fetchAll() as $r) $o[$r['k']] = json_decode($r['v'], true);
        out(['ok' => true, 'data' => (object) $o]);

    case 'POST data':
        $u = need_user(); limit('data', (string) $u['id'], 900, 3600); $in = body(); $k = (string) ($in['key'] ?? '');
        if (!in_array($k, ['settings', 'signatures', 'trail'], true)) fail('That setting cannot be saved.');
        $v = json_encode($in['value'] ?? null);
        if (strlen($v) > 500000) fail('That is too much data to save.');
        q('INSERT INTO kv (user_id, k, v, updated) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, k) DO UPDATE SET v = excluded.v, updated = excluded.updated', [$u['id'], $k, $v, time()]);
        out(['ok' => true]);

    case 'GET docs':
        $u = need_user(); purge_expired();
        out(['ok' => true, 'docs' => q('SELECT id, name, size, mime, tool, created, expires FROM docs WHERE user_id = ? ORDER BY id DESC', [$u['id']])->fetchAll(), 'usage' => usage((int) $u['id']), 'user' => public_user($u)]);

    // The app sends the file as an ordinary form upload (POST). The hosting company's firewall turns away PUT requests and raw file bodies,
    // so those reach this point only from older copies of the app, and are still read the old way.
    case 'POST doc':
    case 'PUT doc':
        $u = need_user(); limit('doc', (string) $u['id'], 300, 3600); $c = cfg(); $use = usage((int) $u['id']); $max = $use['max_file'];
        $len = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
        $tooBig = 'That file is larger than the ' . round($max / 1048576) . ' MB limit for saved documents.';
        if ($len > $max + 65536) fail($tooBig, 413, 'too_big');
        if ($method === 'POST') {
            $up = $_FILES['file'] ?? null;
            if (!$up) fail($len > 0 ? $tooBig : 'The file arrived empty. Please try again.', $len > 0 ? 413 : 400, $len > 0 ? 'too_big' : 'bad_request');
            if (in_array($up['error'], [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true)) fail($tooBig, 413, 'too_big');
            if ($up['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($up['tmp_name'])) { error_log('PDFMoosie upload: error ' . $up['error'] . ' ' . $GLOBALS['pm_last_warning']); fail('The file could not be received by the server (code ' . $up['error'] . '). Please try again.'); }
            $bytes = file_get_contents($up['tmp_name'], false, null, 0, $max + 1);
        } else {
            $bytes = file_get_contents('php://input', false, null, 0, $max + 1);
        }
        $size = strlen((string) $bytes);
        if ($size === 0) fail('The file arrived empty. Please try again.');
        if ($size > $max) fail('That file is too large to save to your account.', 413, 'too_big');
        // Saving the very same file again does not make a second copy. Older rows get their fingerprint the first time they are compared.
        $hash = hash('sha256', (string) $bytes);
        foreach (q('SELECT id, file FROM docs WHERE user_id = ? AND size = ? AND hash IS NULL', [$u['id'], $size])->fetchAll() as $old) {
            $pth = data_dir() . '/docs/' . $old['file'];
            if (is_file($pth) && ($old_plain = try_unseal((string) file_get_contents($pth))) !== null) q('UPDATE docs SET hash = ? WHERE id = ?', [hash('sha256', $old_plain), $old['id']]);
        }
        $dup = q('SELECT id, expires FROM docs WHERE user_id = ? AND hash = ? ORDER BY id DESC LIMIT 1', [$u['id'], $hash])->fetch();
        if ($dup) out(['ok' => true, 'duplicate' => true, 'id' => (int) $dup['id'], 'expires' => $dup['expires'] === null ? null : (int) $dup['expires'], 'usage' => $use]);
        if ($use['count'] >= $c['max_docs']) fail('You have reached the limit of saved documents. Delete some to make room.', 413, 'full');
        if ($use['bytes'] + $size > $use['quota']) fail('Your account storage is full. Delete some saved documents to make room.', 413, 'full');
        if ((int) q('SELECT COALESCE(SUM(size), 0) FROM docs')->fetchColumn() + $size > $c['server_quota_bytes']) fail('Saved-document storage is full right now. Please try again later.', 507, 'full');
        // Only the kinds of file the tools produce are accepted, decided by the file's own contents.
        $raw_name = isset($_POST['n']) ? base64_decode(strtr((string) $_POST['n'], '-_', '+/'), true) : false;
        if ($raw_name === false || !mb_check_encoding($raw_name, 'UTF-8')) $raw_name = (string) ($_GET['name'] ?? 'document');
        $name = trim(preg_replace('/[\x00-\x1f\\\\\/:*?"<>|]+/', '_', $raw_name));
        $name = mb_substr($name === '' ? 'document' : $name, 0, 150);
        if (str_starts_with($bytes, '%PDF-')) $mime = 'application/pdf';
        elseif (str_starts_with($bytes, "\xFF\xD8\xFF")) $mime = 'image/jpeg';
        elseif (str_starts_with($bytes, "\x89PNG\r\n\x1a\n")) $mime = 'image/png';
        elseif (preg_match('/\.txt$/i', $name) && mb_check_encoding($bytes, 'UTF-8') && !str_contains($bytes, "\0")) $mime = 'text/plain';
        else fail('Only PDF, JPG, PNG and text files can be saved to your account.', 415, 'bad_type');
        $file = bin2hex(random_bytes(16));
        file_put_contents(data_dir() . "/docs/$file", seal($bytes), LOCK_EX);
        $expires = keeps_files($u) ? null : time() + $c['retention_days'] * 86400;
        q('INSERT INTO docs (user_id, name, size, mime, tool, file, created, expires, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [$u['id'], $name, $size, $mime, preg_replace('/[^a-z0-9-]/', '', (string) ($_GET['tool'] ?? '')), $file, time(), $expires, $hash]);
        out(['ok' => true, 'id' => (int) db()->lastInsertId(), 'expires' => $expires, 'usage' => usage((int) $u['id'])]);

    case 'GET doc':
        $u = need_user();
        $d = q('SELECT * FROM docs WHERE id = ? AND user_id = ?', [(int) ($_GET['id'] ?? 0), $u['id']])->fetch() ?: fail('That document was not found. It may have been deleted.', 404, 'missing');
        $path = data_dir() . '/docs/' . $d['file'];
        if (!is_file($path)) fail('That document is no longer on the server.', 404, 'missing');
        // Every saved file is sealed. If even one byte was changed on the server after saving (by hand in the hosting
        // file manager, or by an intruder), the seal no longer matches: the file is refused and the change is logged.
        $plain = try_unseal((string) file_get_contents($path));
        if ($plain === null) {
            sec_log('alert', 'Saved file was changed on the server', (int) $u['id'], '', 'document ' . (int) $d['id']);
            fail('This file was changed on the server after you saved it, so it will not be opened, to keep you safe. Your other files are not affected. Delete it here and save it again from your device.', 409, 'tampered');
        }
        while (ob_get_level() > 0) ob_end_clean();
        header('Content-Type: ' . $d['mime']); header('Content-Length: ' . strlen($plain)); header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff');
        header("Content-Disposition: attachment; filename*=UTF-8''" . rawurlencode($d['name']));
        echo $plain; exit;

    case 'POST doc_rename':
        $u = need_user(); $in = body();
        $d = q('SELECT * FROM docs WHERE id = ? AND user_id = ?', [(int) ($in['id'] ?? 0), $u['id']])->fetch() ?: fail('That document was not found.', 404, 'missing');
        $nm = is_string($in['n'] ?? null) ? base64_decode(strtr($in['n'], '-_', '+/'), true) : false;
        if ($nm === false || !mb_check_encoding($nm, 'UTF-8')) $nm = is_string($in['name'] ?? null) ? $in['name'] : '';
        $name = trim(preg_replace('/[\x00-\x1f\\\\\/:*?"<>|]+/', '_', $nm));
        if ($name === '') fail('Please enter a name for the file.', 400, 'bad_name');
        // The ending stays what it was, so the file keeps opening as the same kind of document.
        $ext = strtolower((string) pathinfo($d['name'], PATHINFO_EXTENSION));
        if ($ext !== '' && strtolower((string) pathinfo($name, PATHINFO_EXTENSION)) !== $ext) $name .= '.' . $ext;
        $name = mb_substr($name, 0, 150);
        q('UPDATE docs SET name = ? WHERE id = ?', [$name, $d['id']]);
        out(['ok' => true, 'name' => $name]);

    case 'POST doc_expiry':
        // How long one saved document is kept. Anyone may choose a shorter time; only accounts allowed to keep files may choose "until I delete it".
        $u = need_user(); $in = body(); $max = (int) cfg()['retention_days'];
        $d = q('SELECT * FROM docs WHERE id = ? AND user_id = ?', [(int) ($in['id'] ?? 0), $u['id']])->fetch() ?: fail('That document was not found.', 404, 'missing');
        $days = (int) ($in['days'] ?? -1);
        if ($days === 0) { if (!keeps_files($u)) fail('Your account deletes saved documents after ' . $max . ' days at most.', 403, 'forbidden'); $expires = null; }
        elseif ($days >= 1 && ($days <= $max || keeps_files($u)) && $days <= 3650) $expires = time() + $days * 86400;
        else fail('Choose between 1 and ' . $max . ' days.', 400, 'bad_days');
        q('UPDATE docs SET expires = ? WHERE id = ?', [$expires, $d['id']]);
        out(['ok' => true, 'expires' => $expires]);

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
            'saved_documents' => q('SELECT name, size, mime, tool, created, expires FROM docs WHERE user_id = ? ORDER BY id DESC', [$u['id']])->fetchAll(), 'feedback_and_requests' => q('SELECT kind, message, page, status, created FROM notes WHERE user_id = ? ORDER BY id DESC', [$u['id']])->fetchAll(), 'synced_data' => (object) $o, 'exported_at' => time()]);

    case 'POST delete_account':
        $u = need_user(); limit('delacct', (string) $u['id'], 6, 3600);
        $in = body();
        if ($u['pass'] === '') { if (strcasecmp(trim((string) ($in['confirm'] ?? '')), $u['email']) !== 0) fail('Type your email address exactly to confirm, so the account was not deleted.', 403, 'bad_login'); }
        elseif (!password_verify((string) ($in['password'] ?? ''), $u['pass'])) fail('Your password is not right, so the account was not deleted.', 403, 'bad_login');
        sec_log('warn', 'Account deleted by its owner', null, $u['email']); remove_user((int) $u['id']);
        $_SESSION = []; session_destroy();
        setcookie('pdfmoosie', '', ['expires' => 1, 'path' => '/', 'secure' => is_https(), 'httponly' => true, 'samesite' => 'Strict']);
        out(['ok' => true]);

    /* ----- administrators only ----- */
    case 'POST use':
        // An anonymous tally of which tool produced a result: the tool's name and the day, nothing about who.
        $tool = (string) (body()['tool'] ?? '');
        if (!preg_match('/^[a-z0-9-]{1,30}$/', $tool)) fail('Unknown tool.');
        limit('use', client_ip(), 300, 3600);
        q('INSERT INTO tooluse (tool, day, n) VALUES (?, ?, 1) ON CONFLICT(tool, day) DO UPDATE SET n = n + 1', [$tool, gmdate('Y-m-d')]);
        out(['ok' => true]);

    case 'POST report':
        // A problem the app ran into, sent so it can be fixed: the message and the page, never a file or its contents.
        $in = body(); $msg = clean_text($in['message'] ?? '', 500);
        if ($msg === '') fail('Nothing to report.');
        limit('report', client_ip(), 20, 3600);
        $cu = current_user();
        q('INSERT INTO notes (user_id, kind, message, page, ua, created) VALUES (?, ?, ?, ?, ?, ?)', [$cu ? $cu['id'] : null, 'error', $msg, clean_text($in['page'] ?? '', 60), substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 200), time()]);
        if (random_int(1, 20) === 1) purge_notes();
        out(['ok' => true]);

    case 'GET fb_token':
        // A short-lived pass for the visitor contact form. It proves the form was really opened in a browser, and when.
        $t = time(); out(['ok' => true, 't' => $t, 'sig' => hash_hmac('sha256', "fb|$t|" . client_ip(), file_key())]);

    case 'POST feedback':
        $in = body(); $u = current_user(); $kind = ($in['kind'] ?? '') === 'keep' ? 'keep' : 'feedback';
        $msg = clean_text($in['message'] ?? '', 2000); $contact = '';
        if ($kind === 'keep') {
            if (!$u) fail('Please sign in first.', 401, 'signed_out');
            if (keeps_files($u)) fail('Your account already keeps files until you delete them.', 400, 'already');
            if (q('SELECT 1 FROM notes WHERE user_id = ? AND kind = ? AND status = ?', [$u['id'], 'keep', 'open'])->fetch()) fail('Your request is already with the administrator.', 400, 'already');
        } elseif ($msg === '') fail('Please write a few words first.', 400, 'empty');
        if ($u) limit('feedback', 'u' . $u['id'], 10, 3600);
        else {
            // Visitors may write too. A hidden field that only automated senders fill in, and a tighter limit, keep the junk out.
            if (trim((string) ($in['website'] ?? '')) !== '') { bump('blk_contact_trap'); out(['ok' => true]); }
            // The form must have been opened here, at least 3 seconds and at most an hour ago. Scripts that post straight to this address have no pass.
            $t = (int) ($in['t'] ?? 0); $age = time() - $t;
            $passOk = hash_equals(hash_hmac('sha256', "fb|$t|" . client_ip(), file_key()), (string) ($in['sig'] ?? ''));
            if (!$passOk || $age < 3 || $age > 3600) { bump(!$passOk ? 'blk_contact_nopass' : ($age < 3 ? 'blk_contact_fast' : 'blk_contact_stale')); fail('Please open the contact form again and resend your message.', 400, 'stale'); }
            // Too many links is the mark of junk mail.
            if (preg_match_all('~https?://|www\.~i', $msg) > 2 && bump('blk_contact_links')) fail('Please remove some of the links and send again.', 400, 'links');
            limit('feedback', client_ip(), 5, 3600);
            // A ceiling for all visitors together, so the worst day is still a short list.
            if ((int) q('SELECT COUNT(*) FROM notes WHERE user_id IS NULL AND kind = ? AND created > ?', ['feedback', time() - 86400])->fetchColumn() >= 100) fail('The contact form is busy today. Please email us instead.', 429, 'slow_down');
            $contact = clean_text($in['email'] ?? '', 200);
            if ($contact !== '' && !filter_var($contact, FILTER_VALIDATE_EMAIL)) fail('That email address does not look right. Leave it empty if you do not need a reply.', 400, 'bad_email');
        }
        q('INSERT INTO notes (user_id, kind, message, page, ua, contact, created) VALUES (?, ?, ?, ?, ?, ?, ?)', [$u ? $u['id'] : null, $kind, $msg, clean_text($in['page'] ?? '', 60), substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 200), $contact, time()]);
        if ($u) record((int) $u['id'], $kind === 'keep' ? 'Asked to keep files longer' : 'Sent feedback');
        notify_owner($kind === 'keep' ? 'Request to keep files longer' : 'New feedback', $u ? $u['email'] : ($contact !== '' ? "$contact (visitor)" : 'A visitor, no email given'), $msg);
        out(['ok' => true]);

    case 'POST hit':
        // Visitor numbers from the app: which page or tool is open, for how long, and whether a tool finished. No cookies, no addresses stored.
        $in = body(); $sid = (string) ($in['sid'] ?? ''); $ua = substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 300);
        if (!preg_match('/^[a-z0-9]{12,32}$/', $sid)) fail('Bad request.');
        $bot = is_bot_ua($ua) ? 'bot_ua' : (!empty($in['wd']) ? 'bot_driver' : '');
        if ($bot) { if (!q('SELECT 1 FROM hits WHERE kind = ? AND k = ?', ['botsid', $sid])->fetch()) { q('INSERT INTO hits (kind, k, at) VALUES (?, ?, ?)', ['botsid', $sid, time()]); bump($bot); if ($bot === 'bot_ua') bump('botn_' . bot_name($ua)); } out(['ok' => true]); }
        limit('hit', client_ip(), 900, 3600);
        $now = time(); $day = stats_day($now); $ev = array_slice(is_array($in['ev'] ?? null) ? $in['ev'] : [], 0, 60);
        $page = static fn ($p) => preg_match('/^[a-z0-9-]{1,30}$/', (string) $p) ? (string) $p : 'home';
        $v = q('SELECT sid, user_id, region, city FROM visits WHERE sid = ?', [$sid])->fetch(); $cu = current_user(); $owner = !empty($in['me']); // the site owner's own device
        if ($v && $owner) q('UPDATE visits SET admin = 1 WHERE sid = ?', [$sid]);
        // A visit that began before Cloudflare sent the province and city picks them up on its next report.
        if ($v && $v['region'] === '' && $v['city'] === '') { [, $r, $ci] = visitor_place(); if ($r !== '' || $ci !== '') q('UPDATE visits SET region = ?, city = ? WHERE sid = ?', [$r, $ci, $sid]); }
        // A visit that signs in part-way is linked then, so the owner's own visits can be left out of the numbers.
        if ($v && $cu && $v['user_id'] === null) q('UPDATE visits SET user_id = ?, admin = ? WHERE sid = ?', [$cu['id'], is_admin($cu) ? 1 : 0, $sid]);
        // A reload or a new tab sends a new random code. If the same device (same daily visitor code) was here in the last 30 minutes,
        // it is the same visit carrying on, so it takes over that visit instead of counting as another visit and another live person.
        $vid = substr(hash_hmac('sha256', client_ip() . '|' . $ua, daily_salt()), 0, 20);
        if (!$v) { $prev = q('SELECT sid FROM visits WHERE vid = ? AND day = ? AND last > ? ORDER BY last DESC LIMIT 1', [$vid, $day, $now - 1800])->fetchColumn();
            if ($prev !== false) { q('UPDATE visits SET sid = ? WHERE sid = ?', [$sid, $prev]); $v = q('SELECT sid, user_id, region, city FROM visits WHERE sid = ?', [$sid])->fetch();
                if ($v && $cu && $v['user_id'] === null) q('UPDATE visits SET user_id = ?, admin = ? WHERE sid = ?', [$cu['id'], is_admin($cu) ? 1 : 0, $sid]); } }
        if (!$v) {
            [$country, $region, $city] = visitor_place();
            $w = (int) ($in['w'] ?? 0); $device = preg_match('/iPad|Tablet/i', $ua) || ($w >= 700 && $w < 1100 && preg_match('/Mobile|Android/i', $ua)) ? 'tablet' : ($w > 0 && $w < 700 ? 'phone' : 'desktop');
            $ref = strtolower((string) parse_url((string) ($in['ref'] ?? ''), PHP_URL_HOST)); $ref = preg_replace('/^www\./', '', $ref) ?? '';
            if ($ref === '' || $ref === strtolower((string) ($_SERVER['HTTP_HOST'] ?? '')) || preg_match('/(^|\.)pdfmoosie\.com$/', $ref)) $ref = '';
            // No referring site: say what we can instead. A tagged link (?utm_source=instagram), the in-app browser of a social app, or the installed app.
            if ($ref === '') { $tag = strtolower(preg_replace('/[^a-z0-9._-]+/i', '', (string) ($in['src'] ?? '')) ?? '');
                $inapp = ['instagram' => '/Instagram/i', 'facebook' => '/FBAN|FBAV|FB_IAB/', 'linkedin' => '/LinkedInApp/i', 'tiktok' => '/musical_ly|BytedanceWebview|TikTok/i', 'snapchat' => '/Snapchat/i', 'pinterest' => '/Pinterest/i', 'reddit' => '/Reddit/i', 'line' => '/\bLine\//', 'google' => '/\bGSA\//'];
                if ($tag !== '') $ref = 'link:' . substr($tag, 0, 40); else { foreach ($inapp as $k => $re) if (preg_match($re, $ua)) { $ref = 'inapp:' . $k; break; } if ($ref === '' && !empty($in['app'])) $ref = 'app:installed'; } }
            $first = null; foreach ($ev as $e) if (($e['t'] ?? '') === 'page') { $first = $page($e['p'] ?? ''); break; }
            [$browser, $os] = ua_family($ua);
            q('INSERT OR IGNORE INTO visits (sid, day, vid, started, last, page, entry, ref, country, region, city, device, app, lang, user_id, admin, browser, os, human) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)',
                [$sid, $day, $vid, $now, $now, $first ?? 'home', $first ?? 'home', substr($ref, 0, 80), $country, $region, $city, $device, empty($in['app']) ? 0 : 1, ($in['lang'] ?? '') === 'fr' ? 'fr' : 'en', $cu ? $cu['id'] : null, $owner || ($cu && is_admin($cu)) ? 1 : 0, $browser, $os]);
        }
        $secs = 0; $n = 0;
        foreach ($ev as $e) {
            $t = (string) ($e['t'] ?? ''); $tool = $page($e['tool'] ?? ''); $n++;
            if ($t === 'page') q('UPDATE visits SET page = ? WHERE sid = ?', [$page($e['p'] ?? ''), $sid]);
            elseif ($t === 'human') q('UPDATE visits SET human = 1 WHERE sid = ?', [$sid]);
            elseif ($t === 'beat') $secs += max(0, min(120, (int) ($e['s'] ?? 0)));
            elseif (in_array($t, ['open', 'done', 'time'], true) && $tool !== 'home') {
                $col = ['open' => 'opens', 'done' => 'done', 'time' => 'secs'][$t]; $add = $t === 'time' ? max(0, min(3600, (int) ($e['s'] ?? 0))) : 1;
                q("INSERT INTO toolstat (sid, day, tool, $col) VALUES (?, ?, ?, ?) ON CONFLICT(sid, tool) DO UPDATE SET $col = $col + excluded.$col", [$sid, $day, $tool, $add]);
            }
        }
        q('UPDATE visits SET last = ?, secs = secs + ?, hits = hits + ? WHERE sid = ?', [$now, $secs, $n, $sid]);
        if (random_int(1, 100) === 1) roll_up_visits();
        out(['ok' => true]);

    case 'GET admin_stats':
        $u = need_user(); if (!is_admin($u)) fail('Administrators only.', 403, 'forbidden');
        $range = max(1, min(30, (int) ($_GET['days'] ?? 7))); $mine = !empty($_GET['mine']); $now = time();
        $days = []; for ($i = $range - 1; $i >= 0; $i--) $days[] = stats_day($now - $i * 86400);
        $chart = []; for ($i = 29; $i >= 0; $i--) $chart[] = stats_day($now - $i * 86400);
        $in = implode(',', array_fill(0, count($days), '?')); $adm = ($mine ? '' : ' AND admin = 0') . ' AND human = 1'; // only visits where a person tapped, clicked, typed or scrolled
        $w = "day IN ($in)$adm";
        $count = fn (string $col, int $lim = 10) => q("SELECT $col k, COUNT(*) n FROM visits WHERE $w GROUP BY $col ORDER BY n DESC LIMIT $lim", $days)->fetchAll();
        $sum = q("SELECT COUNT(*) s, COALESCE(SUM(MAX(secs, last - started)), 0) t, COALESCE(SUM(hits), 0) h FROM visits WHERE $w", $days)->fetch();
        $perDay = []; foreach (q('SELECT day, COUNT(DISTINCT vid) v, COUNT(*) s FROM visits WHERE day >= ?' . $adm . ' GROUP BY day', [$chart[0]])->fetchAll() as $r) $perDay[$r['day']] = [(int) $r['v'], (int) $r['s']];
        foreach (q('SELECT day, k, n FROM daystat WHERE day >= ? AND k IN (?, ?)', [$chart[0], 'v_visitors', 'v_sessions'])->fetchAll() as $r) if (!isset($perDay[$r['day']])) $perDay[$r['day']] = [0, 0];
        $counters = []; foreach (q("SELECT k, SUM(n) n FROM daystat WHERE day IN ($in) AND (k LIKE 'bot\_%' ESCAPE '\\' OR k LIKE 'botn\_%' ESCAPE '\\' OR k LIKE 'blk\_%' ESCAPE '\\' OR k LIKE 'req%') GROUP BY k", $days)->fetchAll() as $r) $counters[$r['k']] = (int) $r['n'];
        $reqDay = []; foreach (q('SELECT day, n FROM daystat WHERE day >= ? AND k = ?', [$chart[0], 'req'])->fetchAll() as $r) $reqDay[$r['day']] = (int) $r['n'];
        $today = stats_day($now);
        out(['ok' => true, 'days' => $range, 'tz' => cfg()['stats_tz'],
            'live' => q('SELECT country, region, city, device, app, page, started, last, secs, lang, (user_id IS NOT NULL) signed FROM visits WHERE last > ?' . $adm . ' ORDER BY last DESC LIMIT 50', [$now - 300])->fetchAll(),
            'today' => (int) q('SELECT COUNT(DISTINCT vid) FROM visits WHERE day = ?' . $adm, [$today])->fetchColumn(),
            'nohuman' => (int) q("SELECT COUNT(*) FROM visits WHERE day IN ($in) AND admin = 0 AND human = 0", $days)->fetchColumn() + (int) q("SELECT COALESCE(SUM(n), 0) FROM daystat WHERE day IN ($in) AND k = 'v_nohuman'", $days)->fetchColumn(),
            'sessions' => (int) $sum['s'], 'secs' => (int) $sum['t'], 'hits' => (int) $sum['h'],
            'visitor_days' => (int) q("SELECT COALESCE(SUM(v), 0) FROM (SELECT COUNT(DISTINCT vid) v FROM visits WHERE $w GROUP BY day)", $days)->fetchColumn(),
            'chart' => array_map(fn ($d) => ['day' => $d, 'visitors' => $perDay[$d][0] ?? 0, 'sessions' => $perDay[$d][1] ?? 0, 'requests' => $reqDay[$d] ?? 0], $chart),
            'countries' => $count('country'), 'regions' => q("SELECT region k, country c, COUNT(*) n FROM visits WHERE $w AND region != '' GROUP BY region, country ORDER BY n DESC LIMIT 10", $days)->fetchAll(),
            'cities' => q("SELECT city k, region r, country c, COUNT(*) n FROM visits WHERE $w AND city != '' GROUP BY city, region, country ORDER BY n DESC LIMIT 10", $days)->fetchAll(),
            'devices' => $count('device'), 'apps' => $count('app'), 'langs' => $count('lang'), 'refs' => $count('ref'), 'entries' => $count('entry'),
            'tools' => q("SELECT t.tool, SUM(t.opens) opens, SUM(t.done) done, SUM(t.secs) secs FROM toolstat t JOIN visits v ON v.sid = t.sid WHERE t.day IN ($in) AND v.human = 1" . ($mine ? '' : ' AND v.admin = 0') . ' GROUP BY t.tool ORDER BY opens DESC, done DESC', $days)->fetchAll(),
            'browsers' => $count('browser'), 'oses' => $count('os'),
            'hours' => (function () use ($w, $days) { $h = array_fill(0, 24, 0); $tz = new DateTimeZone((string) cfg()['stats_tz']); foreach (q("SELECT started FROM visits WHERE $w", $days)->fetchAll() as $r) $h[(int) (new DateTime('@' . $r['started']))->setTimezone($tz)->format('G')]++; return $h; })(),
            'lengths' => q("SELECT SUM(l < 10) a, SUM(l >= 10 AND l < 60) b, SUM(l >= 60 AND l < 300) c, SUM(l >= 300 AND l < 900) d, SUM(l >= 900) e FROM (SELECT MAX(secs, last - started) l FROM visits WHERE $w)", $days)->fetch(),
            'daily' => (function () use ($chart, $adm) {
                $from = $chart[0]; $rows = array_fill_keys($chart, ['visitors' => 0, 'visits' => 0, 'finished' => 0, 'signups' => 0, 'saved' => 0, 'feedback' => 0, 'errors' => 0, 'requests' => 0]);
                foreach (q('SELECT day, COUNT(DISTINCT vid) v, COUNT(*) s FROM visits WHERE day >= ?' . $adm . ' GROUP BY day', [$from])->fetchAll() as $r) if (isset($rows[$r['day']])) { $rows[$r['day']]['visitors'] = (int) $r['v']; $rows[$r['day']]['visits'] = (int) $r['s']; }
                foreach (q('SELECT t.day, SUM(t.done) d FROM toolstat t JOIN visits v ON v.sid = t.sid WHERE t.day >= ?' . str_replace('admin', 'v.admin', $adm) . ' GROUP BY t.day', [$from])->fetchAll() as $r) if (isset($rows[$r['day']])) $rows[$r['day']]['finished'] = (int) $r['d'];
                $byDay = function (string $sql, string $key) use (&$rows, $from) { $since = (new DateTime($from . ' 00:00:00', new DateTimeZone((string) cfg()['stats_tz'])))->getTimestamp(); foreach (q($sql, [$since])->fetchAll() as $r) { $d = stats_day((int) $r['t']); if (isset($rows[$d])) $rows[$d][$key]++; } };
                $byDay('SELECT created t FROM users WHERE created >= ?', 'signups'); $byDay('SELECT created t FROM docs WHERE created >= ?', 'saved');
                $byDay("SELECT created t FROM notes WHERE kind != 'error' AND created >= ?", 'feedback'); $byDay("SELECT created t FROM notes WHERE kind = 'error' AND created >= ?", 'errors');
                foreach (q('SELECT day, n FROM daystat WHERE day >= ? AND k = ?', [$from, 'req'])->fetchAll() as $r) if (isset($rows[$r['day']])) $rows[$r['day']]['requests'] = (int) $r['n'];
                $out = []; foreach ($rows as $d => $r) $out[] = ['day' => $d] + $r; return $out; })(),
            // 60 days of daily totals, so each number can be compared with the period before it.
            'series' => (function () use ($now, $adm) {
                $ds = []; for ($i = 59; $i >= 0; $i--) $ds[stats_day($now - $i * 86400)] = ['visitors' => 0, 'visits' => 0, 'secs' => 0, 'finished' => 0];
                $from = array_key_first($ds);
                foreach (q('SELECT day, COUNT(DISTINCT vid) v, COUNT(*) s, COALESCE(SUM(MAX(secs, last - started)), 0) t FROM visits WHERE day >= ?' . $adm . ' GROUP BY day', [$from])->fetchAll() as $r) if (isset($ds[$r['day']])) $ds[$r['day']] = ['visitors' => (int) $r['v'], 'visits' => (int) $r['s'], 'secs' => (int) $r['t'], 'finished' => 0];
                foreach (q('SELECT t.day, SUM(t.done) d FROM toolstat t JOIN visits v ON v.sid = t.sid WHERE t.day >= ?' . str_replace('admin', 'v.admin', $adm) . ' GROUP BY t.day', [$from])->fetchAll() as $r) if (isset($ds[$r['day']])) $ds[$r['day']]['finished'] = (int) $r['d'];
                // older days survive only as daily totals
                foreach (q("SELECT day, k, SUM(n) n FROM daystat WHERE day >= ? AND (k IN ('v_visitors', 'v_sessions', 'v_secs') OR k LIKE 'done\\_%' ESCAPE '\\') GROUP BY day, k", [$from])->fetchAll() as $r) {
                    if (!isset($ds[$r['day']])) continue; $k = $r['k'];
                    if ($k === 'v_visitors') $ds[$r['day']]['visitors'] = max($ds[$r['day']]['visitors'], (int) $r['n']); elseif ($k === 'v_sessions') $ds[$r['day']]['visits'] = max($ds[$r['day']]['visits'], (int) $r['n']); elseif ($k === 'v_secs') $ds[$r['day']]['secs'] = max($ds[$r['day']]['secs'], (int) $r['n']); else $ds[$r['day']]['finished'] += (int) $r['n'];
                }
                $out = []; foreach ($ds as $d => $r) $out[] = ['day' => $d] + $r; return $out; })(),
            'health' => ['new7' => (int) q('SELECT COUNT(*) FROM users WHERE created > ?', [$now - 7 * 86400])->fetchColumn(), 'bytes' => (int) q('SELECT COALESCE(SUM(size), 0) FROM docs')->fetchColumn(), 'quota' => (int) cfg()['server_quota_bytes'], 'docs' => (int) q('SELECT COUNT(*) FROM docs')->fetchColumn(),
                'open' => (int) q("SELECT COUNT(*) FROM notes WHERE status = 'open' AND kind != 'error'")->fetchColumn(), 'errors7' => (int) q("SELECT COUNT(*) FROM notes WHERE kind = 'error' AND created > ?", [$now - 7 * 86400])->fetchColumn(),
                'alerts7' => (int) q("SELECT COUNT(*) FROM security WHERE level = 'alert' AND at > ?", [$now - 7 * 86400])->fetchColumn(), 'warn7' => (int) q("SELECT COUNT(*) FROM security WHERE level = 'warn' AND at > ?", [$now - 7 * 86400])->fetchColumn()],
            'accounts' => q("SELECT COUNT(*) total, SUM(verified = 1) verified, SUM(pass = '') google, SUM(keep_files = 1) keep FROM users")->fetch(),
            'counters' => $counters, 'located' => (int) q("SELECT COUNT(*) FROM visits WHERE $w AND country != ''", $days)->fetchColumn()]);

    case 'GET notifications':
        // What the bell shows a signed-in person: saved files about to expire, requests marked done, and for administrators new messages and security alerts.
        $u = need_user(); $now = time(); $items = [];
        $exp = q('SELECT COUNT(*) n, MIN(expires) first FROM docs WHERE user_id = ? AND expires IS NOT NULL AND expires > ? AND expires < ?', [$u['id'], $now, $now + 3 * 86400])->fetch();
        if ((int) $exp['n'] > 0) $items[] = ['id' => 'exp-' . gmdate('Ymd', (int) $exp['first']), 'kind' => 'expiry', 'at' => (int) $exp['first'] - 3 * 86400, 'href' => '#/',
            'title' => (int) $exp['n'] === 1 ? '1 saved file expires within 3 days' : $exp['n'] . ' saved files expire within 3 days', 'body' => 'Download it or keep it longer from your files.'];
        foreach (q("SELECT id, message, done_at FROM notes WHERE user_id = ? AND status = 'done' AND done_at > ? AND kind != 'error' ORDER BY done_at DESC LIMIT 5", [$u['id'], $now - 30 * 86400])->fetchAll() as $n)
            $items[] = ['id' => 'req-' . $n['id'], 'kind' => 'request', 'at' => (int) $n['done_at'], 'href' => '#/account', 'title' => 'Your request was marked done', 'body' => mb_substr((string) $n['message'], 0, 90)];
        if (is_admin($u)) {
            $m = q("SELECT COUNT(*) n, MAX(created) last FROM notes WHERE status = 'open' AND kind != 'error'")->fetch();
            if ((int) $m['n'] > 0) $items[] = ['id' => 'inbox-' . $m['last'], 'kind' => 'inbox', 'at' => (int) $m['last'], 'href' => '#/admin', 'title' => (int) $m['n'] === 1 ? '1 open request or feedback' : $m['n'] . ' open requests and feedback', 'body' => 'From the people using PDFMoosie.'];
            $a = q("SELECT COUNT(*) n, MAX(at) last FROM security WHERE level = 'alert' AND at > ?", [$now - 7 * 86400])->fetch();
            if ((int) $a['n'] > 0) $items[] = ['id' => 'sec-' . $a['last'], 'kind' => 'security', 'at' => (int) $a['last'], 'href' => '#/admin', 'title' => (int) $a['n'] === 1 ? '1 security alert this week' : $a['n'] . ' security alerts this week', 'body' => 'For example sign-ins blocked after too many tries.'];
        }
        out(['ok' => true, 'seen' => (int) $u['notif_seen'], 'items' => $items]);
    case 'POST notifications':
        $u = need_user(); q('UPDATE users SET notif_seen = ? WHERE id = ?', [time(), $u['id']]); out(['ok' => true]);
    case 'GET admin_geo':
        // What Cloudflare sent with this very request, so the owner can see why provinces or cities are missing. Only yes or no, never the values.
        $u = need_user(); if (!is_admin($u)) fail('Administrators only.', 403, 'forbidden');
        $g = geo_trusted(); $has = static fn ($k) => trim((string) ($_SERVER[$k] ?? '')) !== '';
        out(['ok' => true, 'cloudflare' => $g['cloudflare'], 'trusted' => $g['ok'], 'swapped' => $g['swapped'], 'country' => $has('HTTP_CF_IPCOUNTRY'), 'region' => $has('HTTP_CF_REGION') || $has('HTTP_CF_REGION_CODE'), 'city' => $has('HTTP_CF_IPCITY')]);
    case 'GET admin_security':
        $u = need_user(); if (!is_admin($u)) fail('Administrators only.', 403, 'forbidden');
        $lv = (string) ($_GET['level'] ?? ''); $days = max(1, min(90, (int) ($_GET['days'] ?? 7))); $since = time() - $days * 86400;
        $where = 'WHERE s.at > ?' . ($lv === 'warn' ? " AND s.level IN ('warn', 'alert')" : ($lv === 'alert' ? " AND s.level = 'alert'" : ''));
        $sum = fn (string $cond, int $secs) => (int) q("SELECT COUNT(*) FROM security WHERE at > ? AND $cond", [time() - $secs])->fetchColumn();
        out(['ok' => true, 'days' => $days,
            'summary' => ['failed24' => $sum("kind LIKE 'Failed sign-in%'", $days * 86400), 'blocked24' => $sum("kind LIKE 'Blocked:%'", $days * 86400), 'newdev7' => $sum("kind = 'Signed in from a new device'", $days * 86400), 'alerts7' => $sum("level = 'alert'", $days * 86400), 'warns' => $sum("level = 'warn'", $days * 86400), 'all' => $sum('1 = 1', $days * 86400), 'pw7' => $sum("kind IN ('Password changed', 'Password reset by email')", $days * 86400)],
            'top' => q("SELECT ip, COUNT(*) n, MAX(at) last FROM security WHERE at > ? AND level IN ('warn', 'alert') AND kind NOT IN ('Signed in from a new device', 'Password changed', 'Password reset by email', 'Account deleted by its owner') GROUP BY ip ORDER BY n DESC LIMIT 5", [time() - $days * 86400])->fetchAll(),
            'events' => q("SELECT s.at, s.level, s.kind, s.who, s.detail, s.ip, s.device, s.country, u.email FROM security s LEFT JOIN users u ON u.id = s.user_id $where ORDER BY s.id DESC LIMIT 400", [$since])->fetchAll()]);

    case 'GET admin_overview':
        $u = need_user(); if (!is_admin($u)) fail('Administrators only.', 403, 'forbidden');
        $week = time() - 7 * 86400; $month = gmdate('Y-m-d', time() - 30 * 86400);
        $users = q('SELECT u.id, u.email, u.first_name, u.last_name, u.verified, u.keep_files, u.created, u.review_until, u.review_kept, (u.pass = \'\') google_only, COUNT(d.id) docs, COALESCE(SUM(d.size), 0) bytes,
            (SELECT MAX(at) FROM activity a WHERE a.user_id = u.id AND a.kind LIKE ?) last_seen FROM users u LEFT JOIN docs d ON d.user_id = u.id GROUP BY u.id ORDER BY u.id DESC LIMIT 500', ['Signed in%'])->fetchAll();
        foreach ($users as &$r) $r['admin'] = is_admin($r);
        unset($r);
        out(['ok' => true, 'users' => $users, 'retention_days' => cfg()['retention_days'],
            'stats' => ['users' => (int) q('SELECT COUNT(*) FROM users')->fetchColumn(), 'verified' => (int) q('SELECT COUNT(*) FROM users WHERE verified = 1')->fetchColumn(),
                'active7' => (int) q('SELECT COUNT(DISTINCT user_id) FROM activity WHERE kind LIKE ? AND at > ?', ['Signed in%', $week])->fetchColumn(), 'new7' => (int) q('SELECT COUNT(*) FROM users WHERE created > ?', [$week])->fetchColumn(),
                'docs' => (int) q('SELECT COUNT(*) FROM docs')->fetchColumn(), 'bytes' => (int) q('SELECT COALESCE(SUM(size), 0) FROM docs')->fetchColumn(), 'quota' => cfg()['server_quota_bytes'],
                'open' => (int) q('SELECT COUNT(*) FROM notes WHERE status = ? AND kind != ?', ['open', 'error'])->fetchColumn(), 'errors7' => (int) q('SELECT COUNT(*) FROM notes WHERE kind = ? AND created > ?', ['error', $week])->fetchColumn(),
                'uses30' => (int) q('SELECT COALESCE(SUM(n), 0) FROM tooluse WHERE day >= ?', [$month])->fetchColumn()],
            'activity' => q('SELECT a.kind, a.ip, a.ua, a.at, u.email FROM activity a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 300')->fetchAll(),
            'notes' => q('SELECT n.id, n.kind, n.message, n.page, n.ua, n.status, n.created, n.user_id, n.contact, u.email FROM notes n LEFT JOIN users u ON u.id = n.user_id ORDER BY n.id DESC LIMIT 300')->fetchAll(),
            'tools' => q('SELECT tool, SUM(CASE WHEN day >= ? THEN n ELSE 0 END) month, SUM(n) total FROM tooluse GROUP BY tool ORDER BY month DESC, total DESC', [$month])->fetchAll()]);

    case 'POST admin_note':
        $u = need_user(); if (!is_admin($u)) fail('Administrators only.', 403, 'forbidden');
        $in = body(); $st = ($in['status'] ?? '') === 'open' ? 'open' : 'done';
        if (($in['status'] ?? '') === 'delete') { q('DELETE FROM notes WHERE id = ?', [(int) ($in['id'] ?? 0)]); sec_log('info', 'Administrator deleted a message', null, '', 'by ' . $u['email']); out(['ok' => true]); }
        q('UPDATE notes SET status = ?, done_at = ? WHERE id = ?', [$st, $st === 'done' ? time() : null, (int) ($in['id'] ?? 0)]);
        out(['ok' => true]);

    case 'GET admin_users':
        $u = need_user(); if (!is_admin($u)) fail('Administrators only.', 403, 'forbidden');
        $rows = q('SELECT u.id, u.email, u.verified, u.keep_files, u.created, COUNT(d.id) docs, COALESCE(SUM(d.size), 0) bytes, (SELECT MAX(at) FROM activity a WHERE a.user_id = u.id AND a.kind = ?) last_seen FROM users u LEFT JOIN docs d ON d.user_id = u.id GROUP BY u.id ORDER BY u.id DESC LIMIT 500', ['Signed in'])->fetchAll();
        foreach ($rows as &$r) $r['admin'] = is_admin($r);
        out(['ok' => true, 'users' => $rows, 'retention_days' => cfg()['retention_days'], 'total_bytes' => (int) q('SELECT COALESCE(SUM(size), 0) FROM docs')->fetchColumn(), 'server_quota' => cfg()['server_quota_bytes']]);

    // Administrator: ask the owner to confirm they are a person. Unless they press Keep my account within 48 hours, the account is deleted.
    case 'POST admin_user_review':
        $u = need_user(); if (!is_admin($u)) fail('Administrators only.', 403, 'forbidden'); $in = body();
        $t = q('SELECT * FROM users WHERE id = ?', [(int) ($in['id'] ?? 0)])->fetch(); if (!$t) fail('That account no longer exists.', 404, 'not_found');
        if (is_admin($t)) fail('Administrator accounts cannot be put up for review.', 400, 'bad_request');
        if (!empty($in['cancel'])) { q('UPDATE users SET review_until = 0, review_token = ? WHERE id = ?', ['', $t['id']]); sec_log('info', 'Review cancelled by an administrator', (int) $t['id'], $t['email']); out(['ok' => true, 'review_until' => 0]); }
        $tok = bin2hex(random_bytes(24)); $until = time() + 48 * 3600;
        q('UPDATE users SET review_until = ?, review_token = ? WHERE id = ?', [$until, hash('sha256', $tok), $t['id']]);
        $sent = notify($t['email'], 'review', base_url() . '/#/keep-account?t=' . $tok, 'en');
        sec_log('info', 'Asked to confirm the account is a person', (int) $t['id'], $t['email'], $sent ? 'email sent' : 'email could not be sent');
        out(['ok' => true, 'review_until' => $until, 'sent' => $sent]);

    // Administrator: delete an account now, with its saved files.
    case 'POST admin_user_delete':
        $u = need_user(); if (!is_admin($u)) fail('Administrators only.', 403, 'forbidden'); $in = body();
        $t = q('SELECT * FROM users WHERE id = ?', [(int) ($in['id'] ?? 0)])->fetch(); if (!$t) fail('That account no longer exists.', 404, 'not_found');
        if (is_admin($t) || (int) $t['id'] === (int) $u['id']) fail('Administrator accounts cannot be deleted here.', 400, 'bad_request');
        sec_log('warn', 'Account deleted by an administrator', null, $t['email']); remove_user((int) $t['id']);
        out(['ok' => true]);

    // The owner of an account under review keeps it, from the link in the email.
    case 'POST keep_account':
        $in = body(); $tok = (string) ($in['t'] ?? ''); limit('keep', client_ip(), 20, 3600);
        if (!preg_match('/^[a-f0-9]{48}$/', $tok)) fail('This link is not complete. Open it again from the email.', 400, 'bad_request');
        $t = q('SELECT * FROM users WHERE review_token = ? AND review_until > ?', [hash('sha256', $tok), time()])->fetch();
        if (!$t) fail('This link has expired or was already used. If your account still exists, it is safe.', 410, 'expired');
        q('UPDATE users SET review_until = 0, review_token = ?, review_kept = ? WHERE id = ?', ['', time(), $t['id']]); sec_log('info', 'Confirmed a person, account kept', (int) $t['id'], $t['email']);
        out(['ok' => true]);

    case 'POST admin_keep':
        $u = need_user(); if (!is_admin($u)) fail('Administrators only.', 403, 'forbidden');
        $in = body(); $id = (int) ($in['id'] ?? 0); $keep = !empty($in['keep']) ? 1 : 0;
        $t = q('SELECT * FROM users WHERE id = ?', [$id])->fetch() ?: fail('That account was not found.', 404, 'missing');
        q('UPDATE users SET keep_files = ? WHERE id = ?', [$keep, $id]);
        // Granting keeps their existing documents; removing it starts the normal countdown from today.
        q('UPDATE docs SET expires = ? WHERE user_id = ?', [$keep || is_admin($t) ? null : time() + cfg()['retention_days'] * 86400, $id]);
        record($id, $keep ? 'An administrator allowed this account to keep files' : 'An administrator removed the keep-files permission'); sec_log('info', $keep ? 'Administrator allowed keep files' : 'Administrator removed keep files', $id, (string) (q('SELECT email FROM users WHERE id = ?', [$id])->fetchColumn() ?: ''), 'by ' . $u['email']);
        out(['ok' => true]);

    default:
        fail('Unknown request.', 404, 'not_found');
}
