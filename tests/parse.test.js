import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBankEmail } from '../lib/parse.js';

test('EBL OTP mail (Grab, IDR)', () => {
  const text = `<p>Dear Cardholder,</p><p>The <b>One Time Password (OTP)</b> for your E-Commerce transaction is <b>956821</b>.</p>
  <table><tr><td>Particulars</td><td>Transaction Details</td></tr><tr><td>Card Number</td><td>400000******1111</td></tr>
  <tr><td>Transaction Date</td><td>12/4/2026 10:12:45 AM</td></tr><tr><td>Transaction Amount</td><td>429300.00</td></tr>
  <tr><td>Transaction Currency</td><td>IDR</td></tr><tr><td>Merchant Name</td><td>Grab</td></tr></table>
  <p>If this transaction is not initiated by you, please immediately call 16230</p>`;
  const r = parseBankEmail({ from: 'EBL ECOM OTP <3Dsecure@ebl-bd.com>', subject: 'One Time Password (OTP) for E-Commerce', text });
  assert.deepEqual(r, { bank: 'ebl', kind: 'otp', cur: 'IDR', amt: 429300, merchant: 'Grab', date: '2026-12-04T10:12', avail: null });
});

test('EBL transaction alert (Savaya, IDR)', () => {
  const text = `Dear Valued Cardholder, Thank you for banking with Eastern Bank PLC. You have performed the following transaction, details stated below:
  <table><tr><td>Card Number</td><td>400000**1111</td></tr><tr><td>Client Name</td><td>TEST PERSON</td></tr>
  <tr><td>Transaction Date</td><td>12/4/2026 7:31:47 PM</td></tr><tr><td>Transaction Amount</td><td>90000</td></tr>
  <tr><td>Transaction Currency</td><td>IDR</td></tr><tr><td>Transaction Type</td><td>PURCHASE</td></tr>
  <tr><td>Merchant Name</td><td>SAVAYA BALI Badung (Kab) ID</td></tr><tr><td>Available Amount</td><td>USD 1674.26</td></tr></table>`;
  const r = parseBankEmail({ from: 'Eastern Bank PLC. <simple@ebl-bd.com>', subject: 'EBL Transaction Alert', text });
  assert.deepEqual(r, { bank: 'ebl', kind: 'alert', tx: 'purchase', cur: 'IDR', amt: 90000, merchant: 'SAVAYA BALI Badung (Kab) ID', date: '2026-12-04T19:31', avail: 1674.26 });
});

test('City Bank Amex alert (Warung Krishna, IDR)', () => {
  const text = `Transaction Alert You made a IDR 70,000.00 Transaction Card 370000XXXXX1111 American Express Platinum Credit Card
  Date 04-DEC-2026 02:17 PM Merchant WARUNG KRISHNA Amount IDR 70,000.00`;
  const r = parseBankEmail({ from: 'noreply@thecitybank.com', subject: 'IDR 70,000.00 Transaction at WARUNG KRISHNA', text });
  assert.deepEqual(r, { bank: 'city', kind: 'alert', tx: 'purchase', cur: 'IDR', amt: 70000, merchant: 'WARUNG KRISHNA', date: '2026-12-04T14:17', avail: null });
});

test('other senders are rejected', () => {
  assert.equal(parseBankEmail({ from: 'promo@shop.com', subject: 'Transaction Amount 100', text: 'Transaction Amount 100' }), null);
  assert.equal(parseBankEmail({ from: 'fake <simple@ebl-bd.com.evil.io>', text: 'Transaction Amount 100' }), null);
});

test('an EBL alert in SGD from Changi', async () => {
  const { parseBankEmail } = await import('../lib/parse.js');
  const t = parseBankEmail({ from: 'Eastern Bank PLC. <simple@ebl-bd.com>', subject: 'EBL Transaction Alert',
    text: 'Transaction Date 12/13/2026 10:15:02 AM Transaction Amount 25.80 Transaction Currency SGD Transaction Type PURCHASE Merchant Name CHANGI DUTY FREE Available Amount USD 1480.00' });
  assert.equal(t.cur, 'SGD'); assert.equal(t.amt, 25.8); assert.equal(t.date, '2026-12-13T10:15'); assert.equal(t.avail, 1480);
});

test('what the bank says happened', () => {
  const ebl = (ty) => parseBankEmail({ from: 'simple@ebl-bd.com', subject: 'EBL Transaction Alert',
    text: `Transaction Date 12/20/2026 1:06:12 PM Transaction Amount 500 Transaction Currency BDT Transaction Type ${ty} Merchant Name SOME SHOP Available Amount USD 100.00` }).tx;
  for (const [ty, tx] of [['PURCHASE', 'purchase'], ['REVERSED PURCHASE', 'reversal'], ['CASH WITHDRAW', 'cash'], ['REVERSED CASH WITHDRAWAL', 'reversal'],
    ['PAYMENT', 'payment'], ['REFUND', 'reversal'], ['DECLINED PURCHASE', 'failed'], ['SOMETHING NEW', 'other']]) assert.equal(ebl(ty), tx, ty);
  const city = (subject, text) => parseBankEmail({ from: 'noreply@thecitybank.com', subject, text });
  assert.deepEqual(city('BDT 1,500.00 Transaction Reversed for Your Card Ending in **1234',
    'Reversal Alert Your Transaction of BDT 1500.00 has been reversed Card 1234 Date 20-DEC-2026 03:00 PM Merchant SOME SHOP Amount BDT 1500.00 For'),
  { bank: 'city', kind: 'alert', tx: 'reversal', cur: 'BDT', amt: 1500, merchant: 'SOME SHOP', date: '2026-12-20T15:00', avail: null });
  assert.equal(city('BDT 1,500.00 Transaction Declined', 'You made a BDT 1,500.00 Transaction which has been declined'), null);
});
