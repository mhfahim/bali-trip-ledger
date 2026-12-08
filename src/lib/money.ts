export type Cur = 'IDR' | 'USD' | 'BDT';
export type Shown = 'BDT' | 'USD';
export type Card = 'ebl' | 'city' | 'cash' | 'other';
export type SplitMode = 'all' | 'only' | 'except';

export interface Person { id: string; name: string }
export interface Entry {
  id: string; what: string; note: string; date: string; amt: number; cur: Cur; card: Card;
  chUSD: number | null; chBDT: number | null; payer: string;
  split: { mode: SplitMode; ids: string[] }; custom: Record<string, number> | null; src: string | null;
  /** EBL only: the bill rate (BDT per USD) this charge was billed at. Saved per expense so a later rate change leaves it alone. */
  rate?: number | null;
  by?: string; editedBy?: string; at?: number;
}
export interface Pay { id: string; from: string; to: string; amt: number; cur: Cur; date: string; note: string; by?: string }
export interface Member { username: string; name: string; pid: string | null; role: 'owner' | 'editor' }
export interface InboxItem {
  id: string; bank: 'ebl' | 'city'; kind: 'otp' | 'alert'; cur: Cur; amt: number; merchant: string;
  date: string | null; avail: number | null; status: 'new' | 'added' | 'ignored'; eid: string | null; dupOf?: string | null; found?: number;
}
export interface Meta { people: Person[]; rates: { usdBdt: number; usdIdr: number; eblBdt?: number | null }; trip: { name?: string; from?: string; to?: string } }
export interface State { meta: Meta; entries: Entry[]; pays: Pay[]; inbox: InboxItem[]; importLast: { at: number; added: number } | null; members?: Member[] }
export interface User { username: string; name: string; role: 'owner' | 'editor'; pid: string | null; created?: number }

export const emptyState: State = { meta: { people: [], rates: { usdBdt: 122, usdIdr: 16700 }, trip: {} }, entries: [], pays: [], inbox: [], importLast: null };
export const CARD_LABEL: Record<Card, string> = { ebl: 'EBL', city: 'City Amex', cash: 'Cash', other: 'Other' };

export const otherCur = (d: Shown): Shown => (d === 'BDT' ? 'USD' : 'BDT');

export function conv(S: State, a: number, from: Cur, to: Cur) {
  const r = S.meta.rates;
  const usd = from === 'USD' ? a : from === 'BDT' ? a / r.usdBdt : a / r.usdIdr;
  return to === 'USD' ? usd : to === 'BDT' ? usd * r.usdBdt : usd * r.usdIdr;
}

type Val = { BDT: number; USD: number; xBDT: boolean; xUSD: boolean; viaRate?: number };
/** The EBL bill rate for an expense: its own saved rate, else the trip's current one. */
export function eblRate(S: State, e: { card?: Card; rate?: number | null }) {
  if (e.card !== 'ebl') return undefined;
  const r = e.rate && e.rate > 0 ? e.rate : S.meta.rates.eblBdt;
  return r && r > 0 ? r : undefined;
}

export function val(S: State, e: Pick<Entry, 'amt' | 'cur' | 'chUSD' | 'chBDT'> & { card?: Card; rate?: number | null }): Val {
  let BDT: number | undefined; let USD: number | undefined; let xBDT = false; let xUSD = false; let viaRate: number | undefined;
  if (e.chBDT && e.chBDT > 0) { BDT = e.chBDT; xBDT = true; }
  if (e.chUSD && e.chUSD > 0) { USD = e.chUSD; xUSD = true; }
  // EBL bills the USD charge in BDT at its own rate: exact USD × bill rate is exact BDT.
  const ebl = eblRate(S, e);
  if (BDT === undefined && USD !== undefined && ebl) { BDT = Math.round(USD * ebl * 100) / 100; xBDT = true; viaRate = ebl; }
  if (e.cur === 'BDT' && BDT === undefined) { BDT = e.amt; xBDT = true; }
  if (e.cur === 'USD' && USD === undefined) { USD = e.amt; xUSD = true; }
  // Without the exact USD, an EBL charge is still billed at its rate: estimate USD, then use that rate.
  if (BDT === undefined && ebl) BDT = Math.round((USD ?? conv(S, e.amt, e.cur, 'USD')) * ebl * 100) / 100;
  if (BDT === undefined) BDT = USD !== undefined ? conv(S, USD, 'USD', 'BDT') : conv(S, e.amt, e.cur, 'BDT');
  if (USD === undefined) USD = conv(S, BDT, 'BDT', 'USD');
  return { BDT, USD, xBDT, xUSD, viaRate };
}
export const exact = (v: Val, d: Shown) => (d === 'BDT' ? v.xBDT : v.xUSD);

export function fmt(n: number, c: Cur) {
  const a = Math.abs(n);
  const dec = c === 'IDR' || (c === 'BDT' && a >= 100) ? 0 : 2;
  const s = a.toLocaleString(c === 'BDT' ? 'en-IN' : 'en-US', { minimumFractionDigits: c === 'BDT' ? 0 : dec, maximumFractionDigits: dec });
  return (n < -0.004 ? '-' : '') + (c === 'BDT' ? '৳' : c === 'USD' ? '$' : 'Rp ') + s;
}

export function parts(S: State, split: Entry['split']) {
  const all = S.meta.people.map((p) => p.id);
  if (split.mode === 'only') return split.ids.filter((i) => all.includes(i));
  if (split.mode === 'except') return all.filter((i) => !split.ids.includes(i));
  return all;
}

export function shares(S: State, e: Pick<Entry, 'split' | 'custom'>, amount: number) {
  const ps = parts(S, e.split); const w: Record<string, number> = {};
  if (!ps.length) return w;
  if (e.custom) {
    let tot = 0;
    ps.forEach((p) => { w[p] = +(e.custom as Record<string, number>)[p] || 0; tot += w[p]; });
    if (tot > 0) { ps.forEach((p) => { w[p] = (amount * w[p]) / tot; }); return w; }
  }
  ps.forEach((p) => { w[p] = amount / ps.length; });
  return w;
}

export function calc(S: State, cur: Shown) {
  const debt: Record<string, Record<string, number>> = {}; const spent: Record<string, number> = {};
  let total = 0; let est = false;
  const add = (a: string, b: string, x: number) => { (debt[a] ||= {})[b] = (debt[a][b] || 0) + x; };
  for (const e of S.entries) {
    const v = val(S, e); const amt = v[cur]; if (!exact(v, cur)) est = true; total += amt;
    const sh = shares(S, e, amt);
    for (const p in sh) { spent[p] = (spent[p] || 0) + sh[p]; if (p !== e.payer) add(p, e.payer, sh[p]); }
  }
  for (const p of S.pays) { if (p.cur !== cur) est = true; add(p.from, p.to, -conv(S, p.amt, p.cur, cur)); }
  const net = (a: string, b: string) => ((debt[b] || {})[a] || 0) - ((debt[a] || {})[b] || 0); // > 0: b owes a
  // Group view, the same for everyone: what each person paid, their share,
  // and their balance (> 0: the group owes them, < 0: they owe the group).
  const paid: Record<string, number> = {}; const bal: Record<string, number> = {};
  for (const e of S.entries) {
    const amt = val(S, e)[cur]; paid[e.payer] = (paid[e.payer] || 0) + amt; bal[e.payer] = (bal[e.payer] || 0) + amt;
    const sh = shares(S, e, amt);
    for (const p in sh) bal[p] = (bal[p] || 0) - sh[p];
  }
  for (const p of S.pays) { const a = conv(S, p.amt, p.cur, cur); bal[p.from] = (bal[p.from] || 0) + a; bal[p.to] = (bal[p.to] || 0) - a; }
  return { spent, total, est, net, paid, bal };
}

/** Fewest transfers that settle the group: biggest debtor pays biggest creditor, repeat. */
export function settleUp(bal: Record<string, number>) {
  const eps = 0.005;
  const cred = Object.entries(bal).filter(([, v]) => v > eps).map(([id, v]) => ({ id, v })).sort((a, b) => b.v - a.v);
  const debt = Object.entries(bal).filter(([, v]) => v < -eps).map(([id, v]) => ({ id, v: -v })).sort((a, b) => b.v - a.v);
  const out: { from: string; to: string; amt: number }[] = [];
  let i = 0; let j = 0;
  while (i < debt.length && j < cred.length) {
    const x = Math.min(debt[i].v, cred[j].v);
    if (x > eps) out.push({ from: debt[i].id, to: cred[j].id, amt: x });
    debt[i].v -= x; cred[j].v -= x;
    if (debt[i].v <= eps) i++;
    if (cred[j].v <= eps) j++;
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, '0');
export const nowLocal = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const dayLabel = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); };
export const timeLabel = (dt: string) => { const [H, M] = dt.slice(11, 16).split(':').map(Number); return ((H % 12) || 12) + ':' + pad(M) + ' ' + (H < 12 ? 'AM' : 'PM'); };
export const hoursApart = (a: string, b: string) => Math.abs(+new Date(a) - +new Date(b)) / 36e5;
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const initials = (name: string) => name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?';

export function matchFor(S: State, it: InboxItem) {
  if (!it.date) return undefined;
  const b = conv(S, it.amt, it.cur, 'BDT');
  return S.entries.find((e) => !e.src && Math.abs(val(S, e).BDT - b) / b < 0.03 && hoursApart(e.date, it.date as string) < 48);
}

/**
 * EBL alerts carry the card's available USD balance. The drop from one alert
 * to the next is the exact USD charged. Kept only when it is close to what
 * the trip rate expects, so a bill payment or a missing email in between
 * never produces a wrong number.
 */
export function eblUsdFromBalance(S: State) {
  const out = new Map<string, { usd: number; before: number; after: number }>();
  const alerts = S.inbox
    .filter((i) => i.bank === 'ebl' && typeof i.avail === 'number' && i.avail > 0 && i.date)
    .sort((a, b) => ((a.date as string) < (b.date as string) ? -1 : (a.date as string) > (b.date as string) ? 1 : (a.found || 0) - (b.found || 0)));
  for (let k = 1; k < alerts.length; k++) {
    const prev = alerts[k - 1]; const it = alerts[k];
    const usd = Math.round(((prev.avail as number) - (it.avail as number)) * 100) / 100;
    const expect = conv(S, it.amt, it.cur, 'USD');
    if (usd > 0 && expect > 0 && usd / expect > 0.8 && usd / expect < 1.3) out.set(it.id, { usd, before: prev.avail as number, after: it.avail as number });
  }
  // An OTP mail and its alert are one charge: share the figure both ways.
  for (const i of S.inbox) {
    if (!i.dupOf) continue;
    if (out.has(i.id) && !out.has(i.dupOf)) out.set(i.dupOf, out.get(i.id)!);
    else if (out.has(i.dupOf) && !out.has(i.id)) out.set(i.id, out.get(i.dupOf)!);
  }
  return out;
}
