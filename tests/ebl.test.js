import test from 'node:test';
import assert from 'node:assert/strict';
import { eblBalanceUsd } from '../lib/ebl.js';

const a = (id, date, amt, avail) => ({ id, bank: 'ebl', cur: 'IDR', amt, date, avail });

test("the user's own example: 1548.91 to 1547.69 is $1.22", () => {
  const m = eblBalanceUsd([
    a('p', '2026-12-08T07:30', 132800, 1548.91),
    a('g', '2026-12-08T08:00', 21600, 1547.69),
  ], { usdIdr: 16700 });
  assert.equal(m.get('g').usd, 1.22);
});

test('a drop that hides a missing alert is not used', () => {
  // Card rate here is 17,700 IDR per USD. Alert "x" (177,000 IDR = $10) never arrived.
  const inbox = [
    a('1', '2026-12-05T10:00', 0 + 1, 1700.00),
    a('2', '2026-12-05T11:00', 88500, 1695.00),   // $5
    a('3', '2026-12-05T12:00', 35400, 1693.00),   // $2
    a('4', '2026-12-05T13:00', 177000, 1683.00),  // $10
    a('5', '2026-12-05T15:00', 53100, 1670.00),   // $3, but $10 of "x" went before it: drop is $13
    a('6', '2026-12-05T16:00', 17700, 1669.00),   // $1
  ];
  const m = eblBalanceUsd(inbox, { usdIdr: 16700 });
  assert.equal(m.get('2').usd, 5);
  assert.equal(m.get('4').usd, 10);
  assert.equal(m.get('6').usd, 1);
  assert.equal(m.has('5'), false);
});

test('two charges in the same minute are ordered by balance', () => {
  const inbox = [
    a('1', '2026-12-05T10:00', 17700, 1700),
    a('3', '2026-12-05T10:05', 35400, 1697),
    a('2', '2026-12-05T10:05', 17700, 1699),
    a('4', '2026-12-05T11:00', 17700, 1696),
  ];
  const m = eblBalanceUsd(inbox, { usdIdr: 16700 });
  assert.equal(m.get('2').usd, 1);
  assert.equal(m.get('3').usd, 2);
});

test('an SGD charge (Changi) gets its exact USD from the card balance', () => {
  const m = eblBalanceUsd([
    { id: 'a', bank: 'ebl', cur: 'IDR', amt: 17700, date: '2026-12-12T20:00', avail: 1500 },
    { id: 's', bank: 'ebl', cur: 'SGD', amt: 25.8, date: '2026-12-13T10:15', avail: 1480 },
  ], { usdIdr: 16700, usdSgd: 1.29 });
  assert.equal(m.get('s').usd, 20);
});
