process.env.MOCK_REDIS = '1';
process.env.SETUP_CODE = 'dev';
import test from 'node:test';
import assert from 'node:assert/strict';
const { db, parseVals } = await import('../lib/db.js');

let cookie = '';
async function call(path, body, auth) {
  const mod = await import(`../api/${path.split('?')[0]}.js`);
  const out = { status: 200, json: null }; const headers = {};
  const res = { headersSent: false, setHeader(k, v) { headers[k.toLowerCase()] = v; }, status(c) { out.status = c; return res; }, json(o) { out.json = structuredClone(o); res.headersSent = true; } };
  await mod.default({ method: body ? 'POST' : 'GET', url: `/api/${path}`, body: body || {}, headers: { 'content-type': 'application/json', cookie, authorization: auth || '', 'x-forwarded-for': 'x' } }, res);
  if (headers['set-cookie']) cookie = headers['set-cookie'].split(';')[0];
  return out;
}
const city = (id, amt, shop, date) => ({ id, from: 'noreply@thecitybank.com', subject: `BDT ${amt} Transaction at ${shop}`, text: `You made a BDT ${amt} Transaction Date ${date} Merchant ${shop} Amount BDT ${amt}` });
const undo = (id, amt, shop, date) => ({ id, from: 'noreply@thecitybank.com', subject: `BDT ${amt} Transaction Reversed for Your Card`, text: `Reversal Alert Your Transaction of BDT ${amt} has been reversed Date ${date} Merchant ${shop} Amount BDT ${amt}` });
const ebl = (id, type, amt, cur, shop, date, avail) => ({ id, from: 'simple@ebl-bd.com', subject: 'EBL Transaction Alert', text: `Transaction Date ${date} Transaction Amount ${amt} Transaction Currency ${cur} Transaction Type ${type} Merchant Name ${shop} Available Amount USD ${avail}` });
const otp = (id, amt, shop, date) => ({ id, from: '3dsecure@ebl-bd.com', subject: 'One Time Password (OTP)', text: `Transaction Date ${date} Transaction Amount ${amt} Transaction Currency BDT Merchant Name ${shop}` });

test('only purchases that went through reach the daily book, and the trip is never changed', async (t) => {
  const r = db();
  await call('setup', { code: 'dev', username: 'owner', name: 'Owner', password: 'password1', seed: true });
  const alert = (id, x) => ({ id, bank: 'city', kind: 'alert', cur: 'BDT', merchant: 'SHOP', avail: null, status: 'new', eid: null, dupOf: null, ...x });
  const old = [
    alert('g_a', { amt: 300, merchant: 'BEFORE DECEMBER 14', date: '2026-12-13T23:59' }),
    alert('g_b', { amt: 400, merchant: 'LUNCH PLACE', date: '2026-12-14T00:01' }),
    alert('g_c', { amt: 500, merchant: 'DISMISSED SHOP', date: '2026-12-15T10:00', status: 'ignored' }),
    alert('g_d', { amt: 600, merchant: 'SAVED IN TRIP', date: '2026-12-16T10:00', status: 'added', eid: 'tripd', bid: 'main' }),
    alert('g_e', { bank: 'ebl', amt: 700, merchant: 'EBL CARDS CENTER DHAKA', date: '2026-12-17T10:00', avail: 900 }),
    alert('g_f', { bank: 'ebl', kind: 'otp', amt: 800, merchant: 'ONLINE SHOP', date: '2026-12-17T11:00' }),
    alert('g_g', { amt: 900, merchant: 'TYPED BY HAND', date: '2026-12-18T10:00' }),
  ];
  await r.hset('inbox', Object.fromEntries(old.map((i) => [i.id, JSON.stringify(i)])));
  await r.hset('entries', { tripd: JSON.stringify({ id: 'tripd', what: 'Saved in trip', date: '2026-12-16T10:00', amt: 600, cur: 'BDT', card: 'city', payer: 'me', split: { mode: 'all', ids: [] }, src: 'g_d' }) });
  const { createBook } = await import('../lib/books.js');
  await r.set('mig:daily-book', '1'); await r.set('mig:ebl-rate-124.99', '1');
  const daily = await createBook({ name: 'Daily', kind: 'daily', cur: 'BDT' });
  await r.hset(`entries:${daily}`, { hand: JSON.stringify({ id: 'hand', what: 'My words', date: '2026-12-18T09:00', amt: 900, cur: 'BDT', card: 'city', payer: 'me', split: { mode: 'all', ids: [] }, src: null }) });
  const trip = async () => JSON.stringify([await r.get('meta'), await r.hgetall('entries'), await r.hgetall('pays')]);
  const tripBefore = await trip();
  const state = async () => (await call(`state?book=${daily}`)).json;
  const names = async () => (await state()).entries.map((e) => e.what).sort();
  const box = async (id) => JSON.parse(await r.hget('inbox', id));

  await t.test('the one-time move', async () => {
    const s = await state();
    assert.deepEqual(s.entries.map((e) => [e.what, e.amt]).sort(), [['DISMISSED SHOP', 500], ['LUNCH PLACE', 400], ['My words', 900], ['SAVED IN TRIP', 600]]);
    assert.equal(s.entries.find((e) => e.amt === 400).chBDT, 400);
    assert.equal(s.auto, daily);
    assert.equal((await box('g_a')).status, 'new', 'before 14 December stays where it was');
    assert.equal((await box('g_d')).bid, 'main', 'the trip keeps its alert');
    assert.deepEqual([(await box('g_e')).status, (await box('g_f')).status], ['ignored', 'ignored']);
    assert.equal((await box('g_g')).eid, 'hand', 'linked to the one typed by hand');
    await state(); assert.equal((await state()).entries.length, 4, 'once only');
  });

  const { key } = (await call('import-key', {})).json;
  const send = (...items) => call('import', { v: 2, items }, `Bearer ${key}`);

  await t.test('new mails: purchases go in, the rest does not', async () => {
    await send(otp('n1', 999, 'TICKET SITE', '12/20/2026 1:00:00 PM'), city('n2', '120.00', 'TEA STALL', '20-DEC-2026 05:00 PM'),
      ebl('n3', 'PAYMENT', 5000, 'BDT', 'CARDS CENTER', '12/20/2026 2:00:00 PM', 1000), ebl('n4', 'CASH WITHDRAW', 2000, 'BDT', 'ATM', '12/20/2026 3:00:00 PM', 980),
      ebl('n5', 'PURCHASE', 12.5, 'USD', 'APP STORE', '12/20/2026 4:00:00 PM', 967.5), ebl('n6', 'PURCHASE', 80, 'XAU', 'ODD CURRENCY', '12/20/2026 4:30:00 PM', 900));
    assert.deepEqual(await names(), ['APP STORE', 'DISMISSED SHOP', 'LUNCH PLACE', 'My words', 'SAVED IN TRIP', 'TEA STALL']);
    assert.equal(await r.hget('inbox', 'g_n1'), null, 'an OTP is not even kept');
    assert.deepEqual([(await box('g_n3')).status, (await box('g_n4')).status, (await box('g_n6')).status], ['ignored', 'new', 'new']);
    await send(city('n2', '120.00', 'TEA STALL', '20-DEC-2026 05:00 PM')); assert.equal((await state()).entries.length, 6, 'the same mail twice is one expense');
  });

  await t.test('a reversal takes its charge back, in any order, and only that one', async () => {
    await send(city('p1', '5,000.00', 'PHONE SHOP', '21-DEC-2026 02:00 PM'), city('p2', '4,900.00', 'PHONE SHOP', '21-DEC-2026 04:00 PM'));
    await send(undo('p3', '5000.00', 'PHONE SHOP', '21-DEC-2026 03:00 PM'));
    let s = await state();
    assert.deepEqual(s.entries.filter((e) => e.what === 'PHONE SHOP').map((e) => e.amt), [4900]);
    assert.equal((await box('g_p1')).rev, true);
    await call('ops', { book: daily, ops: [{ t: 'inbox.set', id: 'g_p1', status: 'new' }] }); assert.equal((await box('g_p1')).status, 'ignored', 'never back to review');
    await send(undo('q1', '70.00', 'KIOSK', '21-DEC-2026 06:00 PM')); await send(city('q2', '70.00', 'KIOSK', '21-DEC-2026 05:00 PM'), city('q3', '70.00', 'KIOSK', '21-DEC-2026 07:00 PM'));
    s = await state(); assert.deepEqual(s.entries.filter((e) => e.what === 'KIOSK').map((e) => e.date), ['2026-12-21T19:00']);
    await send(ebl('r2', 'REVERSED PURCHASE', 12.5, 'USD', 'APP STORE', '12/21/2026 4:00:00 PM', 967.5)); assert.ok(!(await names()).includes('APP STORE'));
    await send(undo('r3', '600.00', 'SAVED IN TRIP', '21-DEC-2026 08:00 PM')); assert.ok(!(await names()).includes('SAVED IN TRIP'));
    assert.deepEqual([(await box('g_d')).rev, (await box('g_d')).status], [true, 'added'], 'the trip is flagged, not changed');
  });

  await t.test('ask me first', async () => {
    assert.equal((await call('ops', { book: daily, ops: [{ t: 'auto.set', bid: '' }] })).json.auto, '');
    await send(city('u1', '55.00', 'LATER', '28-DEC-2026 05:00 PM')); assert.equal((await box('g_u1')).status, 'new');
    assert.equal((await call('ops', { book: daily, ops: [{ t: 'auto.set', bid: 'b0000000000' }] })).status, 404);
    assert.equal((await call('ops', { book: daily, ops: [{ t: 'auto.set', bid: daily }] })).json.auto, daily);
  });

  assert.equal(await trip(), tripBefore, 'nothing in the trip changed');
  assert.equal(parseVals(await r.hgetall('entries')).length, 12);
});
