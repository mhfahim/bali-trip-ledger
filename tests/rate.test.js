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
