import type { Entry, InboxItem, Shown, State } from './money';
import { calc, conv, dayLabel, fmt, nowLocal, otherCur, settleUp, timeLabel, uid, bookCurs } from './money';
import { perUsd } from '../../lib/currency.js';
import { splitFrom } from '@/ui/chips';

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

export function convLine(S: State, it: InboxItem, _D?: Shown) {
  if (it.cur === 'BDT' || it.cur === 'USD') {
    const to = it.cur === 'USD' ? 'BDT' : 'USD';
    return '≈ ' + fmt(conv(S, it.amt, it.cur, to), to);
  }
  return '≈ ' + fmt(conv(S, it.amt, it.cur, 'BDT'), 'BDT') + ', ' + fmt(conv(S, it.amt, it.cur, 'USD'), 'USD');
}

/** Quick edits made on a notification card before accepting it. */
export interface Quick { what: string; off: string[] }

export function draftFrom(it: InboxItem, q: Quick, usd?: number, all: string[] = [], rate?: number | null): Entry {
  const card = it.bank === 'city' ? 'city' : 'ebl';
  return {
    rate: card === 'ebl' && rate && rate > 0 ? rate : null,
    id: uid(), what: q.what.trim() || it.merchant, date: it.date || nowLocal(), amt: it.amt, cur: it.cur, card,
    chUSD: card === 'ebl' ? (it.cur === 'USD' ? it.amt : usd ?? null) : null,
    chBDT: card === 'city' && it.cur === 'BDT' ? it.amt : null,
    payer: 'me', split: q.off.length ? splitFrom(all, all.filter((id) => !q.off.includes(id))) : { mode: 'all', ids: [] }, custom: null, note: '', src: it.id,
  };
}

export function summary(S: State, D: Shown, me: string) {
  const o = otherCur(D); const c = calc(S, D); const c2 = calc(S, o); const pn = (id: string) => pnameOf(S, id);
  const lines = [(S.meta.trip.name || 'Kori') + ' balances, ' + new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })];
  const plan = settleUp(c.bal);
  lines.push('', plan.length ? 'Settle up:' : 'Everyone is even.');
  for (const t of plan) {
    lines.push(`- ${pn(t.from)} pays ${pn(t.to)} ${fmt(t.amt, D)} (${fmt(conv(S, t.amt, D, o), o)})`);
  }
  lines.push('', 'Paid / share / balance:');
  for (const p of S.meta.people) {
    const b = c.bal[p.id] || 0;
    lines.push(`- ${p.name}${p.id === me ? ' (me)' : ''}: paid ${fmt(c.paid[p.id] || 0, D)}, share ${fmt(c.spent[p.id] || 0, D)}, ${Math.abs(b) < 0.005 ? 'settled' : b > 0 ? 'gets back ' + fmt(b, D) : 'owes ' + fmt(-b, D)}`);
  }
  lines.push('', `Total spent ${fmt(c.total, D)}, ${S.entries.length} expenses`);
  if (c.est) lines.push(`(Some amounts converted at 1 USD = ${bookCurs(S).filter((x) => x !== 'USD').map((x) => `${perUsd(S.meta.rates, x)} ${x}`).join(', ')})`);
  return lines.join('\n');
}

export const num = (s: string) => { const n = parseFloat(String(s).replace(/,/g, '')); return Number.isFinite(n) ? n : NaN; };
