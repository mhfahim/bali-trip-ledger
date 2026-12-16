import { db, parseOne, parseVals } from './db.js';
import { fail } from './http.js';
import { eblBalanceUsd } from './ebl.js';

export const CURS = ['IDR', 'SGD', 'USD', 'BDT'];
export const USD_SGD_DEFAULT = 1.29;
export const CARDS = ['ebl', 'city', 'cash', 'other'];
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const DT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const D = /^\d{4}-\d{2}-\d{2}$/;

export function defaultMeta(ownerName = 'Me') {
  return {
    people: [{ id: 'me', name: ownerName }],
    rates: { usdBdt: 122, usdIdr: 16700, usdSgd: USD_SGD_DEFAULT },
    trip: { name: 'Bali trip', from: '2026-11-30', to: '' },
  };
}

export async function loadMeta() {
  return parseOne(await db().get('meta')) || defaultMeta();
}

// Everyone in the group sees the same expenses, payments and balances.
// Card notifications come from the owner's Gmail, so only the owner gets them.
export async function loadState(user) {
  const r = db();
  const owner = user?.role === 'owner';
  const [meta, rawEntries, pays, rawInbox, last, users] = await Promise.all([
    loadMeta(), r.hgetall('entries'), r.hgetall('pays'), r.hgetall('inbox'), r.get('import_last'), r.hgetall('users'),
  ]);
  const inbox = parseVals(rawInbox);
  const entries = await settleEbl(r, meta, parseVals(rawEntries), inbox);
  const members = parseVals(users).map((u) => ({ username: u.username, name: u.name, pid: u.pid || null, role: u.role }));
  return { meta, entries, pays: parseVals(pays), inbox: owner ? inbox : [], importLast: parseOne(last), members };
}

// Every EBL charge up to 8 Dec 2026 was billed at ৳124.99 per USD.
export const EBL_RATE_SO_FAR = 124.99;

// Keeps saved EBL expenses exact for everyone in the group, without anyone pressing a button:
// - once: saves ৳124.99 on each EBL expense without a rate, and as the trip rate if none is set;
// - always: an EBL expense from a bank alert with no USD typed gets the exact USD from the card balance.
async function settleEbl(r, meta, entries, inbox) {
  const upd = {};
  if (await r.set('mig:ebl-rate-124.99', '1', { nx: true })) {
    if (!meta.rates.eblBdt) { meta.rates = { ...meta.rates, eblBdt: EBL_RATE_SO_FAR }; await r.set('meta', JSON.stringify(meta)); }
    for (const e of entries) if (e.card === 'ebl' && !e.rate) { e.rate = EBL_RATE_SO_FAR; upd[e.id] = e; }
  }
  const bal = eblBalanceUsd(inbox, meta.rates);
  for (const e of entries) {
    const b = e.card === 'ebl' && !e.chUSD && e.src ? bal.get(e.src) : undefined;
    if (b) { e.chUSD = b.usd; upd[e.id] = e; }
  }
  const ids = Object.keys(upd);
  if (ids.length) await r.hset('entries', Object.fromEntries(ids.map((k) => [k, JSON.stringify(upd[k])])));
  return entries;
}

// When someone joins, past "Everyone" and "Everyone except" expenses keep
// the people who were there: they become "only these people".
export async function freezeEveryone(oldIds) {
  const r = db();
  const entries = parseVals(await r.hgetall('entries'));
  const upd = {};
  for (const e of entries) {
    const mode = e.split?.mode; const ids = e.split?.ids || [];
    if (mode === 'all') upd[e.id] = JSON.stringify({ ...e, split: { mode: 'only', ids: [...oldIds] } });
    if (mode === 'except') upd[e.id] = JSON.stringify({ ...e, split: { mode: 'only', ids: oldIds.filter((x) => !ids.includes(x)) } });
  }
  if (Object.keys(upd).length) await r.hset('entries', upd);
}

const str = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const money = (v, allowNull) => {
  if (allowNull && (v === null || v === undefined || v === '')) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 1e10) fail(400, 'Amounts must be positive numbers');
  return Math.round(n * 100) / 100;
};
const id = (v, what = 'id') => { if (!ID.test(String(v))) fail(400, `Bad ${what}`); return String(v); };

export function cleanEntry(e, meta) {
  if (!e || typeof e !== 'object') fail(400, 'Missing expense');
  const pids = new Set(meta.people.map((p) => p.id));
  const what = str(e.what, 120);
  if (!what) fail(400, 'Say what the expense was for');
  if (!DT.test(e.date)) fail(400, 'Pick a date and time');
  const amt = money(e.amt);
  if (!(amt > 0)) fail(400, 'Enter the amount');
  if (!CURS.includes(e.cur)) fail(400, 'Bad currency');
  const card = CARDS.includes(e.card) ? e.card : 'other';
  const mode = ['all', 'only', 'except'].includes(e.split?.mode) ? e.split.mode : 'all';
  const ids = [...new Set((Array.isArray(e.split?.ids) ? e.split.ids : []).map(String))].filter((x) => pids.has(x));
  if (mode === 'only' && !ids.length) fail(400, 'Pick at least one person');
  let custom = null;
  if (e.custom && typeof e.custom === 'object') {
    custom = {};
    for (const [k, v] of Object.entries(e.custom)) if (pids.has(k)) custom[k] = money(v);
  }
  const payer = pids.has(String(e.payer)) ? String(e.payer) : 'me';
  const r = card === 'ebl' ? money(e.rate, true) : null;
  const rate = r !== null && r > 1 && r < 10000 ? r : null;
  return {
    id: id(e.id), what, note: str(e.note, 300), date: e.date, amt, cur: e.cur, card,
    chUSD: money(e.chUSD, true), chBDT: money(e.chBDT, true),
    payer, split: { mode, ids }, custom, src: e.src ? id(e.src, 'email id') : null, rate,
  };
}

export function cleanPay(p, meta) {
  if (!p || typeof p !== 'object') fail(400, 'Missing payment');
  const pids = new Set(meta.people.map((x) => x.id));
  if (!pids.has(String(p.from)) || !pids.has(String(p.to)) || p.from === p.to) fail(400, 'Pick who paid whom');
  if (!DT.test(p.date)) fail(400, 'Pick a date');
  const amt = money(p.amt);
  if (!(amt > 0)) fail(400, 'Enter the amount');
  if (!CURS.includes(p.cur)) fail(400, 'Bad currency');
  return { id: id(p.id), from: String(p.from), to: String(p.to), amt, cur: p.cur, date: p.date, note: str(p.note, 200) };
}

export function cleanMeta(m, old) {
  const out = structuredClone(old);
  if (Array.isArray(m.people)) {
    const seen = new Set();
    const people = m.people.slice(0, 30).map((p) => ({ id: id(p.id, 'person'), name: str(p.name, 40) || 'Friend' }))
      .filter((p) => !seen.has(p.id) && seen.add(p.id));
    if (!people.some((p) => p.id === 'me')) people.unshift(old.people.find((p) => p.id === 'me') || { id: 'me', name: 'Me' });
    out.people = people;
  }
  if (m.rates) {
    const usdBdt = Number(m.rates.usdBdt); const usdIdr = Number(m.rates.usdIdr);
    const s = m.rates.usdSgd; const usdSgd = s === null || s === undefined || s === '' ? (old.rates?.usdSgd || USD_SGD_DEFAULT) : Number(s);
    if (!(usdBdt > 1 && usdBdt < 10000) || !(usdIdr > 100 && usdIdr < 1e6) || !(usdSgd > 0.5 && usdSgd < 5)) fail(400, 'Check the exchange rates');
    // What EBL bills per USD in BDT (from the card statement). Optional.
    const e = m.rates.eblBdt;
    const eblBdt = e === null || e === undefined || e === '' ? null : Number(e);
    if (eblBdt !== null && !(eblBdt > 1 && eblBdt < 10000)) fail(400, 'Check the EBL bill rate');
    out.rates = { usdBdt, usdIdr, usdSgd, eblBdt };
  }
  if (m.trip) {
    out.trip = {
      name: str(m.trip.name, 60) || 'Trip',
      from: D.test(m.trip.from) ? m.trip.from : '',
      to: D.test(m.trip.to) ? m.trip.to : '',
    };
  }
  // Where friends send money: printed on payment statements. Plain lines, kept short.
  if (typeof m.payTo === 'string') {
    out.payTo = m.payTo.replace(/\r/g, '').split('\n').map((l) => str(l, 120)).filter(Boolean).slice(0, 12).join('\n');
  }
  return out;
}
