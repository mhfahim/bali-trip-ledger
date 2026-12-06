process.env.MOCK_REDIS = '1';
import test from 'node:test';
import assert from 'node:assert/strict';
const { db } = await import('../lib/db.js');
const { freezeEveryone } = await import('../lib/state.js');

test('a new person is not added to earlier "Everyone" or "Everyone except" expenses', async () => {
  const r = db();
  const base = { what: 'x', date: '2026-12-03T20:00', amt: 1, cur: 'USD', card: 'ebl', payer: 'me', custom: null };
  await r.hset('entries', {
    a: JSON.stringify({ ...base, id: 'a', split: { mode: 'all', ids: [] } }),
    b: JSON.stringify({ ...base, id: 'b', split: { mode: 'except', ids: ['nakshi'] } }),
  });
  await freezeEveryone(['me', 'kunjan', 'nakshi']);
  const a = JSON.parse(await r.hget('entries', 'a'));
  const b = JSON.parse(await r.hget('entries', 'b'));
  assert.deepEqual(a.split, { mode: 'only', ids: ['me', 'kunjan', 'nakshi'] });
  assert.deepEqual(b.split, { mode: 'only', ids: ['me', 'kunjan'] });
});
