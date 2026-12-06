import type { Entry, InboxItem, Shown, State } from './money';
import { calc, conv, dayLabel, fmt, nowLocal, otherCur, shares, timeLabel, uid, val } from './money';

export const pnameOf = (S: State, id: string) => S.meta.people.find((p) => p.id === id)?.name ?? 'Removed person';

export function splitText(S: State, e: Entry, P: string, youName: (id: string) => string) {
  const names = (e.split.ids || []).map((i) => pnameOf(S, i));
  let t = e.split.mode === 'only' ? names.join(', ') : e.split.mode === 'except' ? 'Everyone except ' + names.join(', ') : 'Everyone';
  if (e.custom) t += ', exact amounts';
  if (e.payer !== 'me' || P !== 'me') t += ', paid by ' + youName(e.payer);
  return t;
}

export const bankName = (it: InboxItem) => (it.bank === 'city' ? 'City Amex' : it.kind === 'otp' ? 'EBL card, online payment' : 'EBL card');
export const when = (it: InboxItem) => (it.date ? dayLabel(it.date.slice(0, 10)) + ', ' + timeLabel(it.date) : 'no date');

export function convLine(S: State, it: InboxItem, D: Shown) {
  const o = otherCur(D);
  return it.cur === 'BDT' || it.cur === 'USD'
    ? fmt(conv(S, it.amt, it.cur, o), o)
    : '≈ ' + fmt(conv(S, it.amt, it.cur, 'BDT'), 'BDT') + ', ' + fmt(conv(S, it.amt, it.cur, 'USD'), 'USD');
}

/** Quick edits made on a notification card before accepting it. */
export interface Quick { what: string; off: string[] }

export function draftFrom(it: InboxItem, q: Quick): Entry {
  const card = it.bank === 'city' ? 'city' : 'ebl';
  return {
    id: uid(), what: q.what.trim() || it.merchant, date: it.date || nowLocal(), amt: it.amt, cur: it.cur, card,
    chUSD: card === 'ebl' && it.cur === 'USD' ? it.amt : null,
    chBDT: card === 'city' && it.cur === 'BDT' ? it.amt : null,
    payer: 'me', split: q.off.length ? { mode: 'except', ids: [...q.off] } : { mode: 'all', ids: [] }, custom: null, note: '', src: it.id,
  };
}

export function summary(S: State, D: Shown, me: string) {
  const o = otherCur(D); const c = calc(S, D); const c2 = calc(S, o); const pn = (id: string) => pnameOf(S, id);
  const lines = [(S.meta.trip.name || 'Trip') + ' balances, ' + new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })];
  for (const p of S.meta.people) {
    if (p.id === me) continue;
    const n = c.net(me, p.id);
    if (Math.abs(n) < 0.005) { lines.push(`\n${p.name}: settled`); continue; }
    lines.push(`\n${n > 0 ? p.name + ' owes ' + pn(me) : pn(me) + ' owes ' + p.name} ${fmt(Math.abs(n), D)} (${fmt(Math.abs(c2.net(me, p.id)), o)})`);
    for (const e of [...S.entries].sort((a, b) => (a.date > b.date ? 1 : -1))) {
      const sh = shares(S, e, val(S, e)[D]);
      if (sh[p.id] && e.payer === me) lines.push(`- ${dayLabel(e.date.slice(0, 10))}, ${e.what}: ${fmt(sh[p.id], D)}`);
      if (sh[me] && e.payer === p.id) lines.push(`- ${dayLabel(e.date.slice(0, 10))}, ${e.what} (paid by ${p.name}): -${fmt(sh[me], D)}`);
    }
    for (const x of S.pays) {
      if ((x.from === p.id && x.to === me) || (x.from === me && x.to === p.id)) lines.push(`- ${dayLabel(x.date.slice(0, 10))}, payment ${x.from === p.id ? 'received' : 'sent'}: ${fmt(x.amt, x.cur)}`);
    }
  }
  if (c.est) lines.push(`\n(Some amounts converted at 1 USD = ${S.meta.rates.usdBdt} BDT, ${S.meta.rates.usdIdr} IDR)`);
  return lines.join('\n');
}

export const num = (s: string) => { const n = parseFloat(String(s).replace(/,/g, '')); return Number.isFinite(n) ? n : NaN; };
