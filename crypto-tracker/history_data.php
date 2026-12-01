<?php
// Binance returns at most 1000 candles; every range fits in a single request.
function history_options(string $range, int $now): ?array
{
    $ranges = [
        '1d' => ['5m', 1], '1w' => ['30m', 7], '1m' => ['4h', 30],
        '3m' => ['12h', 90], '1y' => ['1d', 365], 'max' => ['1w', null],
    ];
    if (!isset($ranges[$range])) return null;
    [$interval, $days] = $ranges[$range];
    return ['interval' => $interval, 'startTime' => $days === null ? 0 : $now - $days * 86400000, 'endTime' => $now, 'limit' => 1000];
}

function history_points(array $candles, int $now): array
{
    $points = [];
    foreach ($candles as $candle) {
        if (!is_array($candle) || !isset($candle[4], $candle[6]) || !is_numeric($candle[4]) || !is_numeric($candle[6])) continue;
        $price = (float)$candle[4];
        if (!is_finite($price) || $price <= 0) continue;
        $points[] = ['time' => min((int)$candle[6], $now), 'price' => $price];
    }
    return $points;
}
