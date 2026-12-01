const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const context = {globalThis:{}};
const file = path.join(__dirname, '../assets/pair-chart.js');
if (fs.existsSync(file)) vm.runInNewContext(fs.readFileSync(file, 'utf8'), context);
const chart = context.globalThis.CryptoPairChart;
test('trade markers keep exact quote currency, actual execution prices and period bounds', () => {
    assert.ok(chart, 'pair chart is missing');
    const orders = [
        {id:1, asset:'BTC', currency:'EUR', purchasedAt:100, entryPrice:20, quantity:2, soldAt:200, salePrice:30},
        {id:2, asset:'BTC', currency:'USDC', purchasedAt:150, entryPrice:99, quantity:1},
        {id:3, asset:'XRP', currency:'EUR', purchasedAt:150, entryPrice:99, quantity:1},
        {id:4, asset:'BTC', currency:'EUR', purchasedAt:50, entryPrice:15, quantity:1, soldAt:180, salePrice:null},
    ];
    const trades = chart.tradesForPair(orders, 'BTC', 'EUR', 100, 200);
    assert.deepEqual(JSON.parse(JSON.stringify(trades)), [
        {id:1, time:100, price:20, quantity:2, type:'buy'},
        {id:1, time:200, price:30, quantity:2, type:'sell'},
    ]);
});
test('chart scale includes average and executions, including flat market prices', () => {
    assert.ok(chart, 'pair chart is missing');
    const {min,max} = chart.priceDomain([{price:10},{price:10}], [{price:30}], 5);
    assert.ok(min < 5 && max > 30);
    const flat = chart.priceDomain([{price:10}], [], null);
    assert.ok(flat.min < 10 && flat.max > 10);
});
test('a recorded sale at zero remains visible while missing sale prices do not', () => {
    assert.ok(chart, 'pair chart is missing');
    const trades = chart.tradesForPair([
        {id:1,asset:'BTC',currency:'EUR',soldAt:100,salePrice:0,quantity:1},
        {id:2,asset:'BTC',currency:'EUR',soldAt:100,salePrice:null,quantity:1},
    ], 'BTC','EUR',0,200);
    assert.equal(trades.length,1);
    assert.equal(trades[0].price,0);
    assert.equal(trades[0].type,'sell');
});
