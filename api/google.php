<?php
declare(strict_types=1);
// "Continue with Google". Step 1 sends the visitor to Google; step 2 is Google sending them back here with a one-time code.
// Needs google_client_id and google_client_secret in config.local.php (in the private data folder). Without them this page does nothing.
require __DIR__ . '/lib/app.php';

function back(string $why = ''): never
{
    setcookie('pdfmoosie_g', '', ['expires' => 1, 'path' => '/api/', 'secure' => is_https(), 'httponly' => true, 'samesite' => 'Lax']);
    header('Cache-Control: no-store');
    header('Location: ' . base_url() . '/#/' . ($why === '' ? '' : 'login?notice=' . $why), true, 302);
    exit;
}
function post_form(string $url, array $fields): ?array
{
    $body = http_build_query($fields);
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 15, CURLOPT_FOLLOWLOCATION => false]);
        $res = curl_exec($ch); curl_close($ch);
    } else {
        $res = @file_get_contents($url, false, stream_context_create(['http' => ['method' => 'POST', 'header' => "Content-Type: application/x-www-form-urlencoded\r\n", 'content' => $body, 'timeout' => 15, 'ignore_errors' => true]]));
    }
    $j = is_string($res) ? json_decode($res, true) : null;
    return is_array($j) ? $j : null;
}

set_exception_handler(function (Throwable $e) { error_log('PDFMoosie Google sign-in: ' . $e->getMessage()); back('google_failed'); });

$c = cfg();
$id = (string) ($c['google_client_id'] ?? ''); $secret = (string) ($c['google_client_secret'] ?? '');
if ($id === '' || $secret === '') back('google_off');
$redirect = base_url() . '/api/google.php';

// Step 1: off to Google. A random value is kept in a short-lived cookie and must come back unchanged.
if (!isset($_GET['code']) && !isset($_GET['error'])) {
    limit('google', client_ip(), 30, 900);
    $state = rtrim(strtr(base64_encode(random_bytes(24)), '+/', '-_'), '=');
    setcookie('pdfmoosie_g', $state, ['expires' => time() + 600, 'path' => '/api/', 'secure' => is_https(), 'httponly' => true, 'samesite' => 'Lax']);
    header('Cache-Control: no-store');
    // Only the email address is asked for. When the name is asked for as well, Google's return address carries the text
    // "userinfo.profile", and the hosting company's firewall refuses any address with ".profile" in it (a 403 page instead of signing in).
    // People add their name themselves in Account.
    header('Location: ' . ($c['google_auth_url'] ?? 'https://accounts.google.com/o/oauth2/v2/auth') . '?' . http_build_query([
        'client_id' => $id, 'redirect_uri' => $redirect, 'response_type' => 'code', 'scope' => 'openid email',
        'state' => $state, 'nonce' => hash('sha256', $state), 'prompt' => 'select_account']), true, 302);
    exit;
}

// Step 2: back from Google.
if (isset($_GET['error'])) back('google_cancelled');
$state = (string) ($_COOKIE['pdfmoosie_g'] ?? '');
if ($state === '' || !hash_equals($state, (string) ($_GET['state'] ?? ''))) { sec_log('alert', 'Google sign-in refused: wrong or missing check code'); back('google_failed'); }

$tok = post_form($c['google_token_url'] ?? 'https://oauth2.googleapis.com/token', ['code' => (string) $_GET['code'], 'client_id' => $id, 'client_secret' => $secret, 'redirect_uri' => $redirect, 'grant_type' => 'authorization_code']);
$parts = explode('.', (string) ($tok['id_token'] ?? ''));
if (count($parts) !== 3) back('google_failed');
// The token came straight from Google over HTTPS in exchange for our secret, so its contents can be trusted once these checks pass.
$p = json_decode((string) base64_decode(strtr($parts[1], '-_', '+/')), true);
if (!is_array($p) || ($p['aud'] ?? '') !== $id || !in_array($p['iss'] ?? '', ['https://accounts.google.com', 'accounts.google.com'], true)
    || (int) ($p['exp'] ?? 0) < time() || !hash_equals(hash('sha256', $state), (string) ($p['nonce'] ?? ''))) back('google_failed');
if (!in_array($p['email_verified'] ?? false, [true, 'true'], true)) back('google_unverified');
try { $email = clean_email((string) ($p['email'] ?? '')); } catch (Throwable $e) { back('google_failed'); }

$u = q('SELECT * FROM users WHERE email = ?', [$email])->fetch();
if (!$u) {
    // New here: Google has already confirmed the address, so no confirmation email is needed. No password is set.
    q('INSERT INTO users (email, pass, verified, first_name, last_name, created) VALUES (?, ?, 1, ?, ?, ?)', [$email, '', clean_name($p['given_name'] ?? ''), clean_name($p['family_name'] ?? ''), time()]);
    $u = q('SELECT * FROM users WHERE email = ?', [$email])->fetch();
    record((int) $u['id'], 'Account created with Google'); sec_log('info', 'Account created with Google', (int) $u['id'], $email);
} elseif (!(int) $u['verified']) {
    // Someone started an account with this address but never confirmed it. Google proves who owns it, so the unconfirmed password is discarded.
    q('UPDATE users SET verified = 1, pass = ?, epoch = epoch + 1 WHERE id = ?', ['', $u['id']]);
    q('DELETE FROM tokens WHERE user_id = ?', [$u['id']]);
    $u = q('SELECT * FROM users WHERE id = ?', [$u['id']])->fetch();
}
// An account that has no name yet takes the one Google gives. A name the person has set is never overwritten.
if ((string) ($u['first_name'] ?? '') === '' && clean_name($p['given_name'] ?? '') !== '') q('UPDATE users SET first_name = ?, last_name = ? WHERE id = ?', [clean_name($p['given_name']), clean_name($p['family_name'] ?? ''), $u['id']]);
start_session(); session_regenerate_id(true);
$_SESSION['uid'] = (int) $u['id']; $_SESSION['epoch'] = (int) $u['epoch'];
record((int) $u['id'], 'Signed in with Google'); $fresh = !known_device((int) $u['id']); sec_log($fresh ? 'warn' : 'info', $fresh ? 'Signed in from a new device' : 'Signed in with Google', (int) $u['id'], $email, 'Google');
back();
