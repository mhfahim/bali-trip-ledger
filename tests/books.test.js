process.env.MOCK_REDIS = '1';
process.env.SETUP_CODE = 'dev';
import test from 'node:test';
import assert from 'node:assert/strict';
const { db } = await import('../lib/db.js');
const { guessCat } = await import('../lib/cats.js');
const { perUsd } = await import('../lib/currency.js');

// Calls an api/*.js handler the way Vercel does, keeping one cookie per person.
const jar = {};
async function call(who, path, body, method) {
  const mod = await import(`../api/${path.split('?')[0]}.js`);
  const out = { status: 200, json: null };
  const headers = {};
  const res = {
    headersSent: false,
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    status(c) { out.status = c; return res; },
    json(o) { out.json = structuredClone(o); res.headersSent = true; },
  };
  await mod.default({
    method: method || (body ? 'POST' : 'GET'), url: `/api/${path}`, body: body || {},
    headers: { 'content-type': 'application/json', cookie: jar[who] || '', 'x-forwarded-for': who },
  }, res);
  if (headers['set-cookie']) jar[who] = headers['set-cookie'].split(';')[0];
  return out;
}
const exp = (id, what, extra = {}) => ({ t: 'entry.put', e: { id, what, date: '2026-12-20T10:00', amt: 500, cur: 'BDT', card: 'cash', payer: 'me', split: { mode: 'all', ids: [] }, ...extra } });

test('books: old data stays, and friends only reach the books they are in', async (t) => {
  const r = db();
  await call('owner', 'setup', { code: 'dev', username: 'owner', name: 'Owner', password: 'password1', seed: true });
  // A login saved before books existed has only a pid.
  const { hashPassword } = await import('../lib/auth.js');
  await r.hset('users', { friend: JSON.stringify({ username: 'friend', name: 'Friend', role: 'editor', pid: 'kunjan', ver: 1, hash: await hashPassword('password2'), created: 2 }) });
  await call('friend', 'login', { username: 'friend', password: 'password2' });

  const first = (await call('owner', 'state')).json;
  const daily = first.books.find((b) => b.kind === 'daily');

  await t.test('the trip is still the first book, with a Daily book next to it, made once', async () => {
    assert.equal(first.book, 'main');
    assert.equal(first.meta.trip.name, 'Bali trip');
    assert.equal(first.entries.length, 11);
    assert.deepEqual(first.books.map((b) => b.name), ['Bali trip', 'Daily']);
    assert.equal((await call('owner', 'state')).json.books.length, 2);
  });

  await t.test('an old login sees the trip, not the daily book, not even its name', async () => {
    const s = (await call('friend', 'state')).json;
    assert.equal(s.pid, 'kunjan');
    assert.deepEqual(s.books.map((b) => b.id), ['main']);
    assert.equal((await call('friend', `state?book=${daily.id}`)).json.book, 'main', 'asking for it gives the trip');
    assert.equal((await call('friend', 'ops', { book: daily.id, ops: [exp('x1', 'sneaky')] })).status, 403);
    assert.equal((await call('friend', 'ops', { ops: [{ t: 'book.add', name: 'Mine', kind: 'daily' }] })).status, 403);
    assert.equal((await call('friend', 'ops', { ops: [{ t: 'book.del' }] })).status, 403);
  });

  await t.test('an expense lands only in the book it was saved to', async () => {
    const s = (await call('owner', 'ops', { book: daily.id, ops: [exp('d1', 'Groceries', { cat: 'groceries' })] })).json;
    assert.equal(s.book, daily.id);
    assert.deepEqual(s.entries.map((e) => [e.id, e.cat]), [['d1', 'groceries']]);
    assert.deepEqual(s.members.map((m) => m.username), ['owner']);
    assert.equal((await call('owner', 'state?book=main')).json.entries.length, 11);
  });

  await t.test('a wrong or deleted book is refused for changes', async () => {
    assert.equal((await call('owner', 'ops', { book: 'b0000000000', ops: [exp('x2', 'lost')] })).status, 404);
    assert.equal((await call('owner', 'ops', { book: 'meta', ops: [exp('x2', 'lost')] })).status, 404);
  });

  await t.test('a friend joins a second book with the login they have', async () => {
    const made = (await call('owner', 'ops', { ops: [{ t: 'book.add', name: 'Thailand', kind: 'trip', cur: 'THB' }] })).json;
    assert.equal(made.meta.kind, 'trip');
    assert.deepEqual(made.meta.curs, ['THB', 'BDT', 'USD']);
    assert.ok(perUsd(made.meta.rates, 'THB') > 10);
    const { code } = (await call('owner', `invite?book=${made.book}`, {})).json;
    assert.ok(code.startsWith(made.book + '-'));
    const info = (await call('friend', `join?code=${code}`)).json;
    assert.equal(info.name, 'Thailand');
    assert.equal(info.me.member, false);
    assert.equal((await call('friend', 'join', { code })).json.book, made.book);
    const s = (await call('friend', `state?book=${made.book}`)).json;
    assert.deepEqual(s.meta.people.map((p) => p.name), ['Owner', 'Friend']);
    assert.notEqual(s.pid, 'kunjan');
    assert.equal((await call('friend', 'state?book=main')).json.pid, 'kunjan', 'still the same person on the trip');

    // Someone brand new joins Thailand only.
    await call('nila', 'join', { code, name: 'Nila', username: 'nila', password: 'password3' });
    const n = (await call('nila', 'state?book=main')).json;
    assert.equal(n.book, made.book);
    assert.deepEqual(n.books.map((b) => b.name), ['Thailand']);
    assert.equal((await call('nila', 'ops', { ops: [exp('x3', 'no book named')] })).status, 403);

    // Taken out again by the owner.
    await call('owner', 'users', { book: made.book, username: 'nila', pid: false }, 'PATCH');
    assert.equal((await call('nila', 'state')).status, 403);

    // A card alert saved in this book goes back to review when the book goes.
    await r.hset('inbox', { g_1: JSON.stringify({ id: 'g_1', bank: 'city', kind: 'alert', cur: 'BDT', amt: 90, merchant: 'M', date: null, avail: null, status: 'new', eid: null }) });
    await call('owner', 'ops', { book: made.book, ops: [exp('t1', 'M', { src: 'g_1' })] });
    assert.equal(JSON.parse(await r.hget('inbox', 'g_1')).bid, made.book);
    const after = (await call('owner', 'ops', { book: made.book, ops: [{ t: 'book.del' }] })).json;
    assert.equal(after.book, 'main');
    assert.equal(after.books.length, 2);
    assert.equal(after.inbox[0].status, 'new');
    assert.equal(await r.hgetall(`entries:${made.book}`), null);
    assert.equal((await call('friend', `state?book=${made.book}`)).json.book, 'main');
  });

  await t.test('the first book cannot be deleted', async () => {
    assert.equal((await call('owner', 'ops', { ops: [{ t: 'book.del' }] })).status, 400);
  });

  await t.test('rates of other currencies are kept and checked', async () => {
    const put = (more) => call('owner', 'ops', { book: daily.id, ops: [{ t: 'meta.put', m: { curs: ['BDT', 'THB', 'XXX'], rates: { usdBdt: 122, usdIdr: 16700, more } } }] });
    const s = (await put({ THB: 33.5, XXX: 1 })).json;
    assert.deepEqual(s.meta.rates.more, { THB: 33.5 });
    assert.deepEqual(s.meta.curs, ['BDT', 'THB', 'USD']);
    assert.equal((await put({ THB: 0 })).status, 400);
  });
});

test('category guesses', () => {
  const g = (s) => guessCat(s);
  assert.equal(g('Grab* A-XXXX JAKARTA'), 'transport');
  assert.equal(g('GRAB FOOD 2 JAKARTA'), 'food');
  assert.equal(g('CIRCLE K'), 'groceries');
  assert.equal(g('Internet bill'), 'bills');
  assert.equal(g('Something'), 'other');
});
