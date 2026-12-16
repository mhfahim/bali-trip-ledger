import { conv, parts, shares, val } from './money';
import { pnameOf } from './view';
import type { State } from './money';

/** One line of a statement. Every amount is BDT, rounded to the paisa, and positive. */
export interface StLine {
  key: string; date: string; what: string; note: string;
  /** owe: their share of something `me` paid. back: my share of something they paid. paid / sent: money already moved. */
  kind: 'owe' | 'back' | 'paid' | 'sent';
  detail: string; amount: number; estimate: boolean;
}

export interface Statement {
  me: string; other: string; meName: string; otherName: string;
  owe: StLine[]; back: StLine[]; paid: StLine[]; sent: StLine[];
  /** Sums of the rounded lines, so the PDF always adds up. */
  tOwe: number; tBack: number; tPaid: number; tSent: number;
  /** > 0: `other` pays `me`. < 0: `me` pays `other`. */
  due: number;
  from: string | null; to: string | null; estimates: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const sum = (ls: StLine[]) => r2(ls.reduce((s, l) => s + l.amount, 0));

/** Everything between two people: what one paid for the other, what was paid back, and what is left. */
export function statement(S: State, me: string, other: string): Statement {
  const name = (id: string) => pnameOf(S, id);
  const everyone = S.meta.people.length;
  const splitText = (ids: string[], custom: boolean) => {
    if (custom) return 'Exact amounts per person';
    if (ids.length === everyone && everyone > 2) return `Split equally between all ${everyone}`;
    if (ids.length === 1) return `For ${name(ids[0])} only`;
    if (ids.length === 2) return `Split equally between ${name(ids[0])} and ${name(ids[1])}`;
    return `Split equally between ${ids.length}: ${ids.map(name).join(', ')}`;
  };
  const owe: StLine[] = []; const back: StLine[] = []; const paid: StLine[] = []; const sent: StLine[] = [];
  for (const e of S.entries) {
    if (e.payer !== me && e.payer !== other) continue;
    const ps = parts(S, e.split);
    const v = val(S, e);
    const sh = shares(S, e, v.BDT);
    const who = e.payer === me ? other : me;
    if (!ps.includes(who) || !(sh[who] > 0)) continue;
    const line: StLine = {
      key: e.id, date: e.date, what: e.what, note: e.note || '', kind: e.payer === me ? 'owe' : 'back',
      detail: `Paid by ${name(e.payer)} · ${splitText(ps, !!e.custom)}`, amount: r2(sh[who]), estimate: !v.xBDT,
    };
    (line.kind === 'owe' ? owe : back).push(line);
  }
  for (const p of S.pays) {
    const fromOther = p.from === other && p.to === me; const fromMe = p.from === me && p.to === other;
    if (!fromOther && !fromMe) continue;
    const line: StLine = {
      key: p.id, date: p.date.length === 10 ? p.date + 'T00:00' : p.date, what: p.note || (fromOther ? `Payment from ${name(other)}` : `Payment to ${name(other)}`), note: '',
      kind: fromOther ? 'paid' : 'sent', detail: `${name(p.from)} paid ${name(p.to)}`,
      amount: r2(conv(S, p.amt, p.cur, 'BDT')), estimate: p.cur !== 'BDT',
    };
    (fromOther ? paid : sent).push(line);
  }
  const byDate = (a: StLine, b: StLine) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  [owe, back, paid, sent].forEach((l) => l.sort(byDate));
  const tOwe = sum(owe); const tBack = sum(back); const tPaid = sum(paid); const tSent = sum(sent);
  const all = [...owe, ...back, ...paid, ...sent].map((l) => l.date).sort();
  return {
    me, other, meName: name(me), otherName: name(other), owe, back, paid, sent, tOwe, tBack, tPaid, tSent,
    due: r2(tOwe + tSent - tBack - tPaid),
    from: all[0] || null, to: all[all.length - 1] || null,
    estimates: [...owe, ...back, ...paid, ...sent].filter((l) => l.estimate).length,
  };
}

export const bdt = (n: number) => 'BDT ' + Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
