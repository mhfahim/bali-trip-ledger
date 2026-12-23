import { db, parseOne, parseVals } from './db.js';
import { sha256 } from './auth.js';
import { MAIN, key } from './books.js';
import { CURS } from './currency.js';
import { loadMeta, cleanEntry } from './state.js';

// Card purchases go into a book by themselves, but only when the bank says they went through.
// An OTP, a card bill payment, a failed or a reversed charge is never an expense.
const hoursApart = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 36e5;
const norm = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const BILL = /\bcards? cent(er|re)\b/i;

/** Older alerts were saved without a type: a payment to the card center is the only other kind to tell apart. */
export const typeOf = (it) => (it.kind === 'otp' ? 'otp' : it.tx || (it.bank === 'ebl' && BILL.test(it.merchant) ? 'payment' : 'purchase'));

/** Which book gets new purchases, and from which day: { bid, from } or null for "ask me first". */
export async function autoBook(r = db()) {
  const a = parseOne(await r.get('auto'));
  if (!a?.bid) return null;
  return a.bid === MAIN || (await r.hget('books', a.bid)) ? a : null;
}

const entryId = (it) => `a_${it.id.replace(/^g_/, '')}`.slice(0, 64);
function entryFrom(it, meta, extra = {}) {
  return {
    ...cleanEntry({
      id: entryId(it), what: it.merchant, date: it.date, amt: it.amt, cur: it.cur, card: it.bank,
      chUSD: it.bank === 'ebl' && it.cur === 'USD' ? it.amt : null, chBDT: it.bank === 'city' && it.cur === 'BDT' ? it.amt : null,
      rate: it.bank === 'ebl' ? meta.rates.eblBdt || null : null,
      payer: 'me', split: { mode: 'all', ids: [] }, src: it.id, ...extra,
    }, meta),
    at: Date.now(),
  };
}
const canAdd = (it) => typeOf(it) === 'purchase' && !it.rev && !!it.date && CURS.includes(it.cur) && it.amt > 0;

/** Save a purchase that has just arrived. Returns the alert as it should be stored. */
export async function autoAdd(r, auto, meta, it) {
  if (!auto || it.status !== 'new' || !canAdd(it) || it.date < auto.from) return it;
  const e = entryFrom(it, meta);
  await r.hset(key(auto.bid, 'entries'), { [e.id]: JSON.stringify(e) });
  return { ...it, status: 'added', eid: e.id, bid: auto.bid };
}

// Same card, currency, amount and shop, with the charge before its reversal.
const pairs = (charge, rev) => charge.id !== rev.id && charge.bank === rev.bank && charge.cur === rev.cur && charge.amt === rev.amt
  && ['purchase', 'cash', 'other'].includes(typeOf(charge)) && !charge.revBy && !!charge.date && !!rev.date
  && charge.date <= rev.date && hoursApart(charge.date, rev.date) < 24 * 60
  && norm(charge.merchant).slice(0, 14) === norm(rev.merchant).slice(0, 14);
const latest = (l) => l.sort((a, b) => (a.date < b.date ? 1 : -1))[0];

export const chargeFor = (inbox, rev) => latest(inbox.filter((o) => pairs(o, rev)));
export const reversalFor = (inbox, charge) => inbox.find((o) => typeOf(o) === 'reversal' && !o.revOf && pairs(charge, o));

/**
 * The bank took a charge back: the alert is closed and the expense made from it goes too.
 * An expense in the first book is left for its owner to decide, since friends may have settled on it;
 * only a copy of it that Kori made in the daily book goes.
 */
export async function cancel(r, inbox, charge, revId) {
  for (const it of inbox.filter((o) => o.id === charge.id || (charge.dupOf && o.id === charge.dupOf))) {
    it.rev = true; it.revBy = revId;
    if (it.status === 'added' && it.bid && it.bid !== MAIN) {
      await r.hdel(key(it.bid, 'entries'), String(it.eid));
      Object.assign(it, { status: 'ignored', eid: null, bid: null });
    } else if (it.status === 'added') {
      const auto = await autoBook(r);
      if (auto && auto.bid !== MAIN) await r.hdel(key(auto.bid, 'entries'), entryId(it));
    } else it.status = 'ignored';
    await r.hset('inbox', { [it.id]: JSON.stringify(it) });
  }
}

export const DAILY_FROM = '2026-12-14';
// Alerts that were checked by hand against the bank's emails, by a one-way code of their id:
// one was reversed before reversals were read, the others have shop names that say nothing about the category.
const CHECKED = {
  c1c76db759884c5f: { rev: true },
  '09e9a9953181c32f': { cat: 'shopping' }, '5ebc8d01b1ea99dd': { cat: 'shopping' }, '10b9f01dd966dd66': { cat: 'shopping' },
  '97edce5c9d2a2eba': { cat: 'shopping' }, '947442dbf5aa0fba': { cat: 'shopping' }, '6d5b2f5e7f6759ab': { cat: 'food' },
};

/**
 * Once: every successful card purchase from 14 December on goes into the daily book, and new ones follow.
 * Other books are only read. Safe to run twice: each alert always makes the same expense id.
 */
export async function moveToDaily(r) {
  if (await r.get('mig:daily-from-dec14')) return;
  const books = parseVals(await r.hgetall('books')).sort((a, b) => a.created - b.created).map((b) => b.id);
  let bid = null; let meta = null;
  for (const id of books) { const m = await loadMeta(id); if (m.kind === 'daily') { bid = id; meta = m; break; } }
  if (!bid) return;
  const [inbox, mine] = [parseVals(await r.hgetall('inbox')), parseVals(await r.hgetall(key(bid, 'entries')))];
  const entries = {}; const alerts = {};
  for (const it of inbox) {
    if (!it.date || it.date < DAILY_FROM || it.dupOf || it.bid === bid) continue;
    const known = CHECKED[sha256(it.id).slice(0, 16)] || {};
    if (known.rev) it.rev = true;
    if (!canAdd(it)) {
      // What is not a purchase leaves the review list. Cash withdrawals and unknown kinds stay there.
      const close = it.status === 'new' && (it.rev || ['otp', 'payment', 'reversal', 'failed'].includes(typeOf(it)));
      if (close || known.rev) alerts[it.id] = { ...it, tx: typeOf(it), status: close ? 'ignored' : it.status };
      continue;
    }
    const elsewhere = it.status === 'added'; // saved in another book: that one keeps the alert and stays as it is
    const typed = mine.find((e) => !e.src && e.amt === it.amt && e.cur === it.cur && hoursApart(e.date, it.date) < 36);
    const e = typed ? { ...typed, src: it.id } : entryFrom(it, meta, { cat: known.cat || null });
    if (elsewhere && typed) continue;
    if (typed) typed.src = it.id;
    if (elsewhere) e.src = null;
    else alerts[it.id] = { ...it, status: 'added', eid: e.id, bid };
    entries[e.id] = e;
  }
  const put = (k, o) => Object.keys(o).length && r.hset(k, Object.fromEntries(Object.entries(o).map(([f, v]) => [f, JSON.stringify(v)])));
  await put(key(bid, 'entries'), entries);
  await put('inbox', alerts);
  await r.set('auto', JSON.stringify({ bid, from: DAILY_FROM }), { nx: true });
  await r.set('mig:daily-from-dec14', '1');
}
