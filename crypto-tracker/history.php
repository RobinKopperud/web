<?php
require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/history_data.php';
ensure_logged_in();
session_write_close(); // Do not block price refreshes while waiting for Binance.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: private, no-store');

if (!is_string($_GET['asset'] ?? '') || !is_string($_GET['currency'] ?? '') || !is_string($_GET['range'] ?? '')) {
    http_response_code(400);
    echo json_encode(['error' => 'Ugyldig par eller tidsperiode.']);
    exit;
}
$asset = strtoupper(trim($_GET['asset'] ?? ''));
$currency = strtoupper(trim($_GET['currency'] ?? ''));
$now = (int)floor(microtime(true) * 1000);
$options = history_options($_GET['range'] ?? '1y', $now);
if (!preg_match('/^[A-Z0-9]{1,20}$/D', $asset) || !in_array($currency, ['USD', 'EUR', 'USDC'], true) || $options === null) {
    http_response_code(400);
    echo json_encode(['error' => 'Ugyldig par eller tidsperiode.']);
    exit;
}

$query = http_build_query(array_merge(['symbol' => $asset . $currency], $options));
$curl = curl_init('https://api.binance.com/api/v3/klines?' . $query);
curl_setopt_array($curl, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 4, CURLOPT_TIMEOUT => 12, CURLOPT_USERAGENT => 'CryptoTracker/1.0']);
$body = curl_exec($curl);
$status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
curl_close($curl);
$data = is_string($body) ? json_decode($body, true) : null;
if (is_array($data) && ($data['code'] ?? null) === -1121) {
    http_response_code(404);
    echo json_encode(['error' => "Binance har ikke kurshistorikk for $asset/$currency."]);
    exit;
}
if ($status !== 200 || !is_array($data) || isset($data['code'])) {
    http_response_code(502);
    echo json_encode(['error' => 'Kunne ikke hente kurshistorikken fra Binance. Prøv igjen.']);
    exit;
}
$points = history_points($data, $now);
// Keep trades before the first weekly close in the Maks window.
$start = $options['startTime'] === 0 && isset($data[0][0]) ? (int)$data[0][0] : $options['startTime'];
echo json_encode(['asset' => $asset, 'currency' => $currency, 'points' => $points, 'start' => $start, 'end' => $now]);
