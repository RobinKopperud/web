<?php
require_once __DIR__ . '/../history_data.php';
function check($value, $message) { if (!$value) throw new RuntimeException($message); }
$now = 1700000000000;
$options = history_options('1d', $now);
check($options['interval'] === '5m' && $options['startTime'] === $now - 86400000, 'one day window');
check(history_options('invalid', $now) === null, 'reject unknown ranges');
check(history_options('max', $now)['startTime'] === 0, 'max includes all available history');
check(history_points(['code'=>-1121, 'msg'=>'Invalid symbol.'], $now) === [], 'unsupported pair');
check(history_points([[100,'1','2','1','1.5',0,200],[200,'1','2','1','NaN',0,300],[300,'1','2','1','-1',0,400]], $now) === [['time'=>200, 'price'=>1.5]], 'valid closing samples only');
check(history_points([[100,'1','2','1','1.5',0,$now+1000]], $now)[0]['time'] === $now, 'live candle capped at now');
echo "History data tests passed.\n";
