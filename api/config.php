<?php
// PDFMoosie account settings. Safe to publish: no secrets live here.
// To override any value on the server, create config.local.php inside the data folder (it is never in the repository).
$root = realpath($_SERVER['DOCUMENT_ROOT'] ?? (__DIR__ . '/..')) ?: (__DIR__ . '/..');
return [
    // Everything private (database, sessions, saved documents, encryption key) lives here, outside the website folder.
    'data_dir' => getenv('PDFMOOSIE_DATA') ?: dirname($root) . '/pdfmoosie-data',
    // Hosts this site answers on. Links in emails are only ever built for one of these.
    'allowed_hosts' => ['pdfmoosie.com', 'www.pdfmoosie.com', 'pdf.krishdesigns.com', 'localhost', '127.0.0.1'],
    'site_name' => 'PDFMoosie',
    'mail_from' => 'hello@pdfmoosie.com', // a real mailbox on the domain; empty = no-reply@<host>
    'stats_tz' => 'America/Toronto',      // the time zone that decides where one day of visitor numbers ends and the next begins
    'notify_email' => '',                  // where new feedback and requests are announced; empty = the mail_from address
    'max_file_bytes' => 50 * 1024 * 1024, // largest single saved document
    'user_quota_bytes' => 200 * 1024 * 1024,
    'admin_max_file_bytes' => 250 * 1024 * 1024, // administrators (admin_emails) may save larger files
    'admin_quota_bytes' => 2 * 1024 * 1024 * 1024,
    'server_quota_bytes' => 4 * 1024 * 1024 * 1024, // all accounts together, to protect the hosting plan
    'max_docs' => 200,
    'retention_days' => 30,               // saved documents are deleted after this, unless the account may keep files
    'google_client_id' => '',             // set both in config.local.php to switch on "Continue with Google"
    'google_client_secret' => '',         // never put the secret in this file
    'admin_emails' => [],                 // set in config.local.php in the data folder, never here
    'activity_days' => 90,                // how long sign-in history is kept
    'session_days' => 30,
    // Cloudflare's published address ranges (cloudflare.com/ips). Requests from these may tell us the visitor's real address.
    'trusted_proxies' => ['173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
        '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
        '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32'],
    'env' => getenv('PDFMOOSIE_ENV') ?: 'production',
];
