<?php
/**
 * Formularz kontaktowy – wysyła wiadomość e-mailem przez uwierzytelniony SMTP Hostingera
 * (gdy na serwerze jest plik kontakt-config.php z hasłem), a zapasowo funkcją mail().
 *
 * - Zapytanie z JavaScriptu (nagłówek Accept: application/json) dostaje odpowiedź JSON.
 * - Bez JavaScriptu formularz wysyła się zwykłym POST-em, a skrypt przekierowuje
 *   z powrotem na stronę główną z informacją ?kontakt=wyslano / ?kontakt=blad.
 *
 * Ochrona: pole-pułapka dla botów, sprawdzenie pochodzenia zapytania,
 * limit wiadomości z jednego adresu IP, walidacja i ochrona nagłówków e-maila.
 */

declare(strict_types=1);

date_default_timezone_set('Europe/Warsaw');

// ---------- Konfiguracja ----------
const RECIPIENT = 'krystian.lyzwinski@onet.pl';   // dokąd trafiają wiadomości
const SENDER    = 'formularz@klyzwinski.pl';      // nadawca – skrzynka w Twojej domenie (załóż ją w hPanelu)
const SITE_NAME = 'klyzwinski.pl';
const RATE_LIMIT  = 5;     // maks. liczba wiadomości z jednego IP…
const RATE_WINDOW = 3600;  // …w tym czasie (sekundy)

// ---------- Wysyłka przez SMTP ----------
// Hasło do skrzynki NIE może być w repozytorium (jest publiczne). Leży w osobnym pliku
// kontakt-config.php na serwerze – piętro nad public_html (bezpieczniej) albo obok tego skryptu:
//   <?php return ['host' => 'smtp.hostinger.com', 'port' => 465,
//                 'user' => 'formularz@klyzwinski.pl', 'pass' => 'HASŁO_SKRZYNKI'];
function loadSmtpConfig(): ?array
{
    foreach ([dirname(__DIR__) . '/kontakt-config.php', __DIR__ . '/kontakt-config.php'] as $file) {
        if (is_file($file) && is_readable($file)) {
            $config = include $file;
            if (is_array($config) && !empty($config['user']) && !empty($config['pass'])) {
                return $config + ['host' => 'smtp.hostinger.com', 'port' => 465];
            }
        }
    }
    return null;
}

/**
 * Minimalny klient SMTP (SSL na porcie 465, logowanie AUTH LOGIN).
 * Zwraca true, gdy serwer przyjął wiadomość do wysłania.
 */
function smtpSend(array $config, string $from, string $to, array $headers, string $encodedBody): bool
{
    $socket = @stream_socket_client(
        'ssl://' . $config['host'] . ':' . (int) $config['port'],
        $errno,
        $errstr,
        15,
        STREAM_CLIENT_CONNECT,
        stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true]])
    );
    if ($socket === false) {
        error_log("Formularz SMTP: brak połączenia ($errno) $errstr");
        return false;
    }
    stream_set_timeout($socket, 15);

    // Odczyt odpowiedzi (także wielowierszowej, np. po EHLO) i sprawdzenie kodu
    $expect = static function (array $codes) use ($socket): bool {
        $response = '';
        while (($line = fgets($socket, 515)) !== false) {
            $response .= $line;
            if (strlen($line) < 4 || $line[3] === ' ') {
                break;
            }
        }
        $ok = in_array((int) substr($response, 0, 3), $codes, true);
        if (!$ok) {
            error_log('Formularz SMTP: nieoczekiwana odpowiedź: ' . trim($response));
        }
        return $ok;
    };
    $send = static function (string $command) use ($socket): void {
        fwrite($socket, $command . "\r\n");
    };

    $ok = $expect([220]);
    if ($ok) { $send('EHLO ' . SITE_NAME);                 $ok = $expect([250]); }
    if ($ok) { $send('AUTH LOGIN');                         $ok = $expect([334]); }
    if ($ok) { $send(base64_encode($config['user']));       $ok = $expect([334]); }
    if ($ok) { $send(base64_encode($config['pass']));       $ok = $expect([235]); }
    if ($ok) { $send('MAIL FROM:<' . $from . '>');          $ok = $expect([250]); }
    if ($ok) { $send('RCPT TO:<' . $to . '>');              $ok = $expect([250, 251]); }
    if ($ok) { $send('DATA');                               $ok = $expect([354]); }
    if ($ok) {
        // Treść jest w base64, więc nie zawiera linii zaczynających się od kropki
        fwrite($socket, implode("\r\n", $headers) . "\r\n\r\n" . $encodedBody . "\r\n.\r\n");
        $ok = $expect([250]);
    }
    $send('QUIT');
    fclose($socket);

    return $ok;
}

// ---------- Odpowiedź ----------
$wantsJson = strpos($_SERVER['HTTP_ACCEPT'] ?? '', 'application/json') !== false;

function respond(bool $ok, string $message, int $status = 200): void
{
    global $wantsJson;

    if ($wantsJson) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        echo json_encode(['ok' => $ok, 'message' => $message], JSON_UNESCAPED_UNICODE);
    } else {
        header('Location: /?kontakt=' . ($ok ? 'wyslano' : 'blad') . '#kontakt', true, 303);
    }
    exit;
}

// ---------- Tylko POST ----------
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    respond(false, 'Niedozwolona metoda.', 405);
}

// ---------- Zapytanie musi pochodzić z tej samej strony ----------
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && parse_url($origin, PHP_URL_HOST) !== ($_SERVER['HTTP_HOST'] ?? '')) {
    respond(false, 'Nieprawidłowe źródło zapytania.', 403);
}

// ---------- Pułapka na boty: udajemy sukces i nic nie wysyłamy ----------
if (trim((string) ($_POST['bot-field'] ?? '')) !== '') {
    respond(true, 'Dziękuję! Odpowiem w ciągu 12 godzin.');
}

// ---------- Dane z formularza ----------
$field = static function (string $name, int $maxLength): string {
    $value = trim((string) ($_POST[$name] ?? ''));
    return mb_substr($value, 0, $maxLength, 'UTF-8');
};
// Usuwa znaki nowej linii – chroni nagłówki e-maila przed wstrzyknięciem
$oneLine = static fn (string $value): string => trim(preg_replace('/[\r\n\t]+/', ' ', $value) ?? '');

$name    = $oneLine($field('name', 60));
$email   = $oneLine($field('email', 120));
$phone   = $oneLine($field('phone', 20));
$topic   = $oneLine($field('topic', 120));
$message = $field('message', 3000);
$privacy = $field('privacy', 10);

// ---------- Walidacja (te same reguły co w przeglądarce) ----------
if (mb_strlen($name, 'UTF-8') < 2) {
    respond(false, 'Podaj swoje imię (co najmniej 2 litery).', 422);
}
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    respond(false, 'Podaj poprawny adres e-mail.', 422);
}
if ($phone !== '') {
    $digits = strlen(preg_replace('/\D/', '', $phone) ?? '');
    if (!preg_match('/^\+?[\d\s()-]+$/', $phone) || $digits < 9 || $digits > 15) {
        respond(false, 'Podaj poprawny numer telefonu (np. +48 600 000 000) lub zostaw pole puste.', 422);
    }
}
if (mb_strlen($message, 'UTF-8') < 10) {
    respond(false, 'Napisz kilka słów o projekcie (co najmniej 10 znaków).', 422);
}
if ($privacy !== 'tak') {
    respond(false, 'Potwierdź, że zapoznałeś(-aś) się z polityką prywatności.', 422);
}

// ---------- Limit wiadomości z jednego IP ----------
// Zapisujemy tylko skrót (hash) adresu IP i godziny wysłania; wpisy starsze niż RATE_WINDOW są usuwane.
$ipHash   = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . __FILE__);
$rateFile = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'kontakt-' . $ipHash . '.json';
$now      = time();
$history  = [];
if (is_file($rateFile)) {
    $saved   = json_decode((string) file_get_contents($rateFile), true);
    $history = is_array($saved) ? $saved : [];
}
$history = array_values(array_filter($history, static fn ($time): bool => is_int($time) && $time > $now - RATE_WINDOW));
if (count($history) >= RATE_LIMIT) {
    respond(false, 'Wysłano zbyt wiele wiadomości. Spróbuj ponownie za godzinę albo napisz bezpośrednio na e-mail.', 429);
}

// ---------- E-mail ----------
$encode  = static fn (string $text): string => '=?UTF-8?B?' . base64_encode($text) . '?=';
$subject = 'Nowe zapytanie ze strony ' . SITE_NAME . ($topic !== '' ? ': ' . $topic : '');

$body = implode("\n", [
    'Nowa wiadomość z formularza na stronie ' . SITE_NAME,
    '',
    'Imię:     ' . $name,
    'E-mail:   ' . $email,
    'Telefon:  ' . ($phone !== '' ? $phone : '—'),
    'Temat:    ' . ($topic !== '' ? $topic : '—'),
    '',
    'Wiadomość:',
    $message,
    '',
    '---',
    'Wysłano: ' . date('d.m.Y H:i'),
    'Zgoda na politykę prywatności: tak',
    'Odpowiedz na tę wiadomość, aby napisać bezpośrednio do nadawcy.',
]);

// Nagłówki wspólne dla obu sposobów wysyłki. Date i Message-ID poprawiają ocenę przez filtry antyspamowe.
$messageId = sprintf('<%s.%s@%s>', date('YmdHis'), bin2hex(random_bytes(8)), SITE_NAME);
$headerLines = [
    'From: ' . $encode('Formularz ' . SITE_NAME) . ' <' . SENDER . '>',
    'Reply-To: ' . $encode($name) . ' <' . $email . '>',
    'Date: ' . date('r'),
    'Message-ID: ' . $messageId,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
];

// Dopisek na końcu maila: którą drogą został wysłany (widzi go tylko właściciel strony).
// "awaryjnie" oznacza, że logowanie SMTP się nie udało – najczęściej złe hasło w kontakt-config.php.
$encodeBody = static fn (string $text): string => chunk_split(base64_encode(str_replace("\n", "\r\n", $text)), 76, "\r\n");

$sent = false;
$smtp = loadSmtpConfig();
if ($smtp !== null) {
    // Wysyłka przez uwierzytelniony SMTP Hostingera – wiadomość przechodzi SPF, DKIM i DMARC
    $sent = smtpSend($smtp, SENDER, RECIPIENT, array_merge(
        ['To: <' . RECIPIENT . '>', 'Subject: ' . $encode($subject)],
        $headerLines
    ), $encodeBody($body . "\nWysyłka: SMTP Hostingera (podpisana, SPF/DKIM)."));
}
if (!$sent) {
    // Zapasowo: funkcja mail() serwera (brak pliku z hasłem SMTP albo błąd SMTP) – częściej trafia do spamu
    $note = $smtp === null
        ? 'Wysyłka: awaryjnie funkcją mail() – brak pliku kontakt-config.php z hasłem SMTP.'
        : 'Wysyłka: awaryjnie funkcją mail() – logowanie SMTP nie powiodło się (sprawdź hasło w kontakt-config.php).';
    $sent = mail(RECIPIENT, $encode($subject), $encodeBody($body . "\n" . $note), implode("\r\n", $headerLines), '-f' . SENDER);
}

if (!$sent) {
    respond(false, 'Nie udało się wysłać wiadomości. Spróbuj ponownie za chwilę.', 500);
}

$history[] = $now;
@file_put_contents($rateFile, json_encode($history), LOCK_EX);

respond(true, 'Dziękuję! Odpowiem w ciągu 12 godzin.');
