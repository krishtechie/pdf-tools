<?php
// PDFMoosie account settings. Safe to publish: no secrets live here.
// To override any value on the server, create config.local.php inside the data folder (it is never in the repository).
$root = realpath($_SERVER['DOCUMENT_ROOT'] ?? (__DIR__ . '/..')) ?: (__DIR__ . '/..');
return [
    // Everything private (database, sessions, saved documents, encryption key) lives here, outside the website folder.
    'data_dir' => getenv('PDFMOOSIE_DATA') ?: dirname($root) . '/pdfmoosie-data',
    // Hosts this site answers on. Links in emails are only ever built for one of these.
    'allowed_hosts' => ['pdf.krishdesigns.com', 'pdfmoosie.com', 'www.pdfmoosie.com', 'localhost', '127.0.0.1'],
    'site_name' => 'PDFMoosie',
    'mail_from' => '',                    // empty = no-reply@<host>
    'max_file_bytes' => 25 * 1024 * 1024, // largest single saved document
    'user_quota_bytes' => 200 * 1024 * 1024,
    'server_quota_bytes' => 4 * 1024 * 1024 * 1024, // all accounts together, to protect the hosting plan
    'max_docs' => 200,
    'retention_days' => 30,               // saved documents are deleted after this, unless the account may keep files
    'google_client_id' => '',             // set both in config.local.php to switch on "Continue with Google"
    'google_client_secret' => '',         // never put the secret in this file
    'admin_emails' => [],                 // set in config.local.php in the data folder, never here
    'activity_days' => 90,                // how long sign-in history is kept
    'session_days' => 30,
    'env' => getenv('PDFMOOSIE_ENV') ?: 'production',
];
