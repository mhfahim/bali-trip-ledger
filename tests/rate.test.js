process.env.MOCK_REDIS = '1';
import test from 'node:test';
import assert from 'node:assert/strict';
const { cleanEntry } = await import('../lib/state.js');

const meta = { people: [{ id: 'me', name: 'Me' }] };
const base = { id: 'a', what: 'Grab', date: '2026-12-06T21:00', amt: 50000, cur: 'IDR', payer: 'me', split: { mode: 'all', ids: [] } };

test('an EBL expense keeps its own bill rate', () => {
  assert.equal(cleanEntry({ ...base, card: 'ebl', rate: 124.99 }, meta).rate, 124.99);
  assert.equal(cleanEntry({ ...base, card: 'ebl', rate: '' }, meta).rate, null);
  assert.equal(cleanEntry({ ...base, card: 'ebl', rate: 0.5 }, meta).rate, null);
});

test('only EBL expenses carry a bill rate', () => {
  assert.equal(cleanEntry({ ...base, card: 'city', rate: 124.99, chBDT: 1712.23 }, meta).rate, null);
});

test('loading the trip saves ৳124.99 on old EBL expenses once, and the exact USD from the card balance', async () => {
  const { db } = await import('../lib/db.js');
  const { loadState } = await import('../lib/state.js');
  const r = db();
  const e = (id, src, extra = {}) => JSON.stringify({ ...base, id, card: 'ebl', amt: 21600, chUSD: null, chBDT: null, src, ...extra });
  await r.hset('inbox', {
    p: JSON.stringify({ id: 'p', bank: 'ebl', kind: 'alert', cur: 'IDR', amt: 132800, date: '2026-12-08T07:30', avail: 1548.91, status: 'added' }),
    g: JSON.stringify({ id: 'g', bank: 'ebl', kind: 'alert', cur: 'IDR', amt: 21600, date: '2026-12-08T08:00', avail: 1547.69, status: 'added' }),
  });
  await r.hset('entries', { x: e('x', 'g'), y: e('y', null, { rate: 126 }) });
  const s = await loadState({ role: 'editor' });
  const x = s.entries.find((v) => v.id === 'x'); const y = s.entries.find((v) => v.id === 'y');
  assert.equal(x.rate, 124.99);
  assert.equal(x.chUSD, 1.22);
  assert.equal(y.rate, 126, 'a saved rate is kept');
  assert.equal(s.meta.rates.eblBdt, 124.99);
  assert.deepEqual(s.inbox, [], 'editors still get no notifications');
  // Saved for good, and not stamped again.
  assert.equal(JSON.parse(await r.hget('entries', 'x')).chUSD, 1.22);
  await r.hset('entries', { z: e('z', null) });
  assert.equal((await loadState({ role: 'owner' })).entries.find((v) => v.id === 'z').rate, undefined);
});

test('SGD expenses are accepted', () => {
  assert.equal(cleanEntry({ ...base, cur: 'SGD', amt: 25.8, card: 'ebl' }, meta).cur, 'SGD');
});
