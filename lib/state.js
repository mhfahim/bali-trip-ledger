import { db, parseOne, parseVals } from './db.js';
import { fail } from './http.js';

export const CURS = ['IDR', 'USD', 'BDT'];
export const CARDS = ['ebl', 'city', 'cash', 'other'];
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const DT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const D = /^\d{4}-\d{2}-\d{2}$/;

export function defaultMeta(ownerName = 'Me') {
  return {
    people: [{ id: 'me', name: ownerName }],
    rates: { usdBdt: 122, usdIdr: 16700 },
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
  const [meta, entries, pays, inbox, last, users] = await Promise.all([
    loadMeta(), r.hgetall('entries'), r.hgetall('pays'), owner ? r.hgetall('inbox') : null, r.get('import_last'), r.hgetall('users'),
  ]);
  const members = parseVals(users).map((u) => ({ username: u.username, name: u.name, pid: u.pid || null, role: u.role }));
  return { meta, entries: parseVals(entries), pays: parseVals(pays), inbox: owner ? parseVals(inbox) : [], importLast: parseOne(last), members };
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
    if (!(usdBdt > 1 && usdBdt < 10000) || !(usdIdr > 100 && usdIdr < 1e6)) fail(400, 'Check the exchange rates');
    // What EBL bills per USD in BDT (from the card statement). Optional.
    const e = m.rates.eblBdt;
    const eblBdt = e === null || e === undefined || e === '' ? null : Number(e);
    if (eblBdt !== null && !(eblBdt > 1 && eblBdt < 10000)) fail(400, 'Check the EBL bill rate');
    out.rates = { usdBdt, usdIdr, eblBdt };
  }
  if (m.trip) {
    out.trip = {
      name: str(m.trip.name, 60) || 'Trip',
      from: D.test(m.trip.from) ? m.trip.from : '',
      to: D.test(m.trip.to) ? m.trip.to : '',
    };
  }
  return out;
}
