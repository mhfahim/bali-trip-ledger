import test from 'node:test';
import assert from 'node:assert/strict';

process.env.MOCK_REDIS = '1';
const { db, parseVals } = await import('../lib/db.js');

test('hgetall comes back as an object even though Upstash sends a flat array', async () => {
  const r = db();
  assert.equal(await r.hgetall('nothing'), null);
  await r.hset('entries', { a: JSON.stringify({ id: 'a', amt: 1 }), b: JSON.stringify({ id: 'b', amt: 2 }) });
  const all = await r.hgetall('entries');
  assert.deepEqual(Object.keys(all).sort(), ['a', 'b']);
  assert.deepEqual(parseVals(all).map((e) => e.id).sort(), ['a', 'b']);
});
