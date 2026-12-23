import crypto from 'node:crypto';
import { db, parseVals, parseOne } from './db.js';
import { fail } from './http.js';
import { CURS, CURRENCIES } from './currency.js';

// A book is one set of expenses, people and rates: daily spending, a trip, anything.
// The first book keeps the plain keys it always had (meta, entries, pays), so data
// saved before books existed is untouched. Every other book has its id in the key.
export const MAIN = 'main';
export const KINDS = ['daily', 'trip', 'other'];
const BID = /^b[0-9a-f]{10}$/;
export const key = (bid, what) => (bid === MAIN ? what : `${what}:${bid}`);

// Which books a login is in, and who they are in each: { bookId: personId | null }.
// Logins made before books existed are in the first book only.
export const booksOf = (u) => u.books || { [MAIN]: u.pid || null };
export const inBook = (u, bid) => u.role === 'owner' || Object.hasOwn(booksOf(u), bid);
export const pidIn = (u, bid) => (u.role === 'owner' ? 'me' : booksOf(u)[bid] || null);
/** Put a login in a book as a person (pid may be null), or take it out with `false`. */
export function setBook(u, bid, pid) {
  const books = { ...booksOf(u) };
  if (pid === false) delete books[bid]; else books[bid] = pid || null;
  u.books = books;
  u.pid = books[MAIN] || null;
}

async function exists(bid) {
  return bid === MAIN || (BID.test(bid) && !!(await db().hget('books', bid)));
}

/** The book a request names, or a 403/404. Used for every write: never falls back to another book. */
export async function requireBook(user, bid) {
  const b = bid == null || bid === '' ? MAIN : String(bid);
  if (!inBook(user, b)) fail(403, 'You are not in this book');
  if (!(await exists(b))) fail(404, 'This book was deleted');
  return b;
}

/** For reading: the book asked for, else the first one this login can open. */
export async function pickBook(user, bid) {
  for (const b of [bid, MAIN, ...Object.keys(booksOf(user))]) if (b && inBook(user, String(b)) && (await exists(String(b)))) return String(b);
  fail(403, 'You are not in any book. Ask the owner for an invite link.');
}

const metaOf = async (bid) => parseOne(await db().get(key(bid, 'meta')));

export async function listBooks(user) {
  const extra = parseVals(await db().hgetall('books')).sort((a, b) => a.created - b.created).map((b) => b.id);
  const ids = [MAIN, ...extra].filter((b) => inBook(user, b));
  return (await Promise.all(ids.map(async (id) => ({ id, m: await metaOf(id) }))))
    .filter((x) => x.m || x.id === MAIN)
    .map(({ id, m }) => ({ id, name: m?.trip?.name || 'My book', kind: m?.kind || 'trip', people: m?.people?.length || 1 }));
}

export async function createBook({ name, kind, cur }) {
  const r = db();
  const first = (await metaOf(MAIN)) || {};
  const k = KINDS.includes(kind) ? kind : 'other';
  const title = String(name || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 60);
  if (!title) fail(400, 'Give the book a name');
  if ((await r.hlen('books')) >= 100) fail(400, 'That is a lot of books. Delete one first.');
  const local = CURS.includes(cur) ? cur : 'BDT';
  const rates = { ...(first.rates || { usdBdt: CURRENCIES.BDT.per, usdIdr: CURRENCIES.IDR.per, usdSgd: CURRENCIES.SGD.per }) };
  if (!['BDT', 'USD', 'IDR', 'SGD'].includes(local)) rates.more = { ...(rates.more || {}), [local]: rates.more?.[local] || CURRENCIES[local].per };
  const id = 'b' + crypto.randomBytes(5).toString('hex');
  const meta = {
    people: [first.people?.find((p) => p.id === 'me') || { id: 'me', name: 'Me' }],
    rates, trip: { name: title, from: '', to: '' }, kind: k, cur: local,
    curs: [...new Set([local, 'BDT', 'USD'])], ...(first.payTo ? { payTo: first.payTo } : {}),
  };
  await r.set(key(id, 'meta'), JSON.stringify(meta));
  await r.hset('books', { [id]: JSON.stringify({ id, created: Date.now() }) });
  return id;
}

export async function deleteBook(bid) {
  if (bid === MAIN) fail(400, 'The first book cannot be deleted');
  const r = db();
  await r.hdel('books', bid);
  // Its card alerts go back to review, and logins lose the book.
  const back = parseVals(await r.hgetall('inbox')).filter((i) => i.status === 'added' && i.bid === bid);
  if (back.length) await r.hset('inbox', Object.fromEntries(back.map((i) => [i.id, JSON.stringify({ ...i, status: 'new', eid: null, bid: null })])));
  for (const u of parseVals(await r.hgetall('users'))) {
    if (u.books && Object.hasOwn(u.books, bid)) { setBook(u, bid, false); await r.hset('users', { [u.username]: JSON.stringify(u) }); }
  }
  for (const what of ['meta', 'entries', 'pays', 'invite']) await r.del(key(bid, what));
}

/** Invite codes of later books start with the book id; the first book keeps its plain code. */
export const bookOfCode = (code) => { const m = String(code || '').match(/^(b[0-9a-f]{10})-/); return m ? m[1] : MAIN; };
