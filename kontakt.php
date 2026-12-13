<?php
/**
 * Formularz kontaktowy – wysyła wiadomość e-mailem (funkcja mail() na hostingu).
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
if ($name === '') {
    respond(false, 'Podaj swoje imię.', 422);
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
if ($message === '') {
    respond(false, 'Napisz kilka słów o projekcie.', 422);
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

$headers = implode("\r\n", [
    'From: ' . $encode('Formularz ' . SITE_NAME) . ' <' . SENDER . '>',
    'Reply-To: ' . $encode($name) . ' <' . $email . '>',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
]);

$sent = mail(RECIPIENT, $encode($subject), $body, $headers, '-f' . SENDER);

if (!$sent) {
    respond(false, 'Nie udało się wysłać wiadomości. Spróbuj ponownie za chwilę.', 500);
}

$history[] = $now;
@file_put_contents($rateFile, json_encode($history), LOCK_EX);

respond(true, 'Dziękuję! Odpowiem w ciągu 12 godzin.');
