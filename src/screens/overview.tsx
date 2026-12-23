import { useMemo, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { ChevronLeft, ChevronRight, UserPlus01 } from '@untitledui/icons';
import { useApp } from '@/app-context';
import { Button } from '@/components/base/buttons/button';
import { catOf, dayLabel, exact, fmt, nowLocal, otherCur, val } from '@/lib/money';
import type { Cat, Entry, Shown, State } from '@/lib/money';
import { CARD } from '@/ui/card';
import { CAT, CatIcon } from '@/ui/cat';
import { cx } from '@/utils/cx';

const pad = (n: number) => String(n).padStart(2, '0');
export const thisMonth = () => nowLocal().slice(0, 7);
const shift = (m: string, by: number) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + by, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
export const monthLabel = (m: string, short = false) => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo - 1, 1).toLocaleDateString('en-GB', short ? { month: 'long' } : { month: 'long', year: 'numeric' }); };
const daysIn = (m: string) => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo, 0).getDate(); };
const sumOf = (S: State, es: Entry[], D: Shown) => es.reduce((t, e) => t + val(S, e)[D], 0);

/** What was spent, on which days and on what. A daily book goes month by month; others show everything. */
export function Overview({ month, setMonth, cf, setCf }: { month: string; setMonth: (m: string) => void; cf: Cat | ''; setCf: (c: Cat | '') => void }) {
  const { S, D, isOwner } = useApp();
  const o = otherCur(D);
  const daily = S.meta.kind === 'daily';
  const today = nowLocal().slice(0, 10); const now = thisMonth();
  const list = useMemo(() => (daily ? S.entries.filter((e) => e.date.startsWith(month)) : S.entries), [S.entries, daily, month]);
  const total = sumOf(S, list, D);
  const est = list.some((e) => !exact(val(S, e), D));

  const dates = S.entries.map((e) => e.date.slice(0, 10)).sort();
  const first = dates[0]?.slice(0, 7) || now; const last = dates[dates.length - 1]?.slice(0, 7) || now;
  const max = last > now ? last : now;
  const span = daily
    ? (month === now ? Number(today.slice(8)) : daysIn(month))
    : dates.length ? Math.round((+new Date(dates[dates.length - 1]) - +new Date(dates[0])) / 864e5) + 1 : 1;
  const prev = daily ? sumOf(S, S.entries.filter((e) => e.date.startsWith(shift(month, -1))), D) : 0;
  const stats: [string, string][] = daily
    ? [
      month === now ? ['Today', fmt(sumOf(S, list.filter((e) => e.date.startsWith(today)), D), D)] : ['Expenses', String(list.length)],
      ['Daily average', fmt(total / span, D)],
      [monthLabel(shift(month, -1), true), prev ? fmt(prev, D) : 'None'],
    ]
    : [['Expenses', String(list.length)], ['Days', String(dates.length ? span : 0)], ['Daily average', fmt(total / span, D)]];

  const cats = useMemo(() => {
    const m = new Map<Cat, { amt: number; n: number }>();
    for (const e of list) { const c = catOf(e); const x = m.get(c) || { amt: 0, n: 0 }; x.amt += val(S, e)[D]; x.n++; m.set(c, x); }
    return [...m].map(([cat, x]) => ({ cat, ...x })).sort((a, b) => b.amt - a.amt);
  }, [list, S, D]);
  const [allCats, setAllCats] = useState(false);
  const shown = allCats ? cats : cats.slice(0, 6);
  const pick = (c: Cat) => {
    setCf(cf === c ? '' : c);
    if (cf !== c) setTimeout(() => document.getElementById('ledger-top')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };

  return (
    <section className="mx-auto grid max-w-6xl gap-4 px-4 pt-6 md:px-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]" data-testid="overview">
      <div className={cx(CARD, 'flex flex-col gap-4 p-5')}>
        <div className="flex min-h-9 items-center justify-between gap-3">
          <p className="text-sm font-medium text-tertiary">{daily ? 'Spent' : 'Total spent'}</p>
          {daily && (
            <div className="flex items-center gap-1">
              <Button size="xs" color="tertiary" iconLeading={ChevronLeft} aria-label="Previous month" isDisabled={month <= first} onClick={() => setMonth(shift(month, -1))} />
              <span className="min-w-28 text-center text-sm font-semibold text-secondary" aria-live="polite" data-testid="month">{monthLabel(month)}</span>
              <Button size="xs" color="tertiary" iconLeading={ChevronRight} aria-label="Next month" isDisabled={month >= max} onClick={() => setMonth(shift(month, 1))} />
            </div>
          )}
        </div>
        <div>
          <p className="text-display-sm font-semibold tracking-tight text-primary" data-testid="spent-total">{est ? '≈ ' : ''}{fmt(total, D)}</p>
          <p className="text-sm text-tertiary">{fmt(sumOf(S, list, o), o)}</p>
        </div>
        {daily && <DayBars month={month} list={list} />}
        <div className="grid grid-cols-3 divide-x divide-secondary border-t border-secondary pt-4">
          {stats.map(([k, v]) => (
            <div key={k} className="min-w-0 px-3 first:pl-0 sm:px-4">
              <p className="truncate text-xs text-tertiary">{k}</p>
              <p className="mt-0.5 truncate text-md font-semibold text-primary">{v}</p>
            </div>
          ))}
        </div>
        {!daily && isOwner && S.meta.people.length <= 1 && (
          <div className="flex flex-wrap items-center gap-3 border-t border-secondary pt-4">
            <p className="min-w-0 flex-1 text-sm text-tertiary">Sharing costs? Add people and Kori works out who owes whom.</p>
            <Button size="sm" color="secondary" iconLeading={UserPlus01} href="#setup">Add people</Button>
          </div>
        )}
      </div>

      <div className={cx(CARD, 'flex flex-col overflow-hidden')} data-testid="categories">
        <div className="flex items-center justify-between gap-3 border-b border-secondary px-5 py-3">
          <p className="text-sm font-semibold text-primary">Where it went</p>
          {cf ? <button type="button" className="text-xs font-semibold text-brand-secondary" onClick={() => setCf('')}>Show all</button> : cats.length > 0 && <p className="text-xs text-tertiary">Tap to filter</p>}
        </div>
        {!cats.length ? <p className="px-5 py-4 text-sm text-tertiary">Your spending by category shows up here.</p> : (
          <ul className="flex flex-col py-1.5">
            {shown.map((c) => (
              <li key={c.cat}>
                <button type="button" aria-pressed={cf === c.cat} onClick={() => pick(c.cat)} className={cx('flex w-full items-center gap-3 px-5 py-2.5 text-left outline-focus-ring transition duration-100 hover:bg-primary_hover focus-visible:outline-2 focus-visible:-outline-offset-2', cf && cf !== c.cat && 'opacity-50')}>
                  <CatIcon cat={c.cat} className="size-5 shrink-0 text-fg-quaternary" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-sm font-medium text-primary">{CAT[c.cat].label}</span>
                      <span className="shrink-0 text-sm font-semibold text-primary tabular-nums">{fmt(c.amt, D)}</span>
                    </span>
                    <span className="mt-1.5 flex items-center gap-3">
                      <span aria-hidden className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-utility-brand-100"><span className="block h-full rounded-full bg-brand-solid" style={{ width: `${total ? Math.max(1.5, (c.amt / total) * 100) : 0}%` }} /></span>
                      <span className="w-9 shrink-0 text-right text-xs text-tertiary tabular-nums">{total ? Math.round((c.amt / total) * 100) : 0}%</span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {cats.length > 6 && <button type="button" className="border-t border-secondary px-5 py-3 text-sm font-semibold text-brand-secondary outline-focus-ring focus-visible:outline-2 focus-visible:-outline-offset-2" onClick={() => setAllCats(!allCats)}>{allCats ? 'Show fewer' : `Show ${cats.length - 6} more`}</button>}
      </div>
    </section>
  );
}

const nice = (n: number) => { if (n <= 0) return 1; const p = 10 ** Math.floor(Math.log10(n)); return [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= n) as number; };

/** One bar per day of the month. Hover, tap or use the arrow keys to read a day; the ledger below lists the same totals. */
function DayBars({ month, list }: { month: string; list: Entry[] }) {
  const { S, D } = useApp();
  const n = daysIn(month);
  const v = useMemo(() => { const a = Array(n).fill(0) as number[]; for (const e of list) a[Number(e.date.slice(8, 10)) - 1] += val(S, e)[D]; return a; }, [list, S, D, n]);
  const [at, setAt] = useState<number | null>(null);
  const top = nice(Math.max(...v));
  const point = (e: PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * n)))); };
  const keys = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (d) { e.preventDefault(); setAt((x) => Math.min(n - 1, Math.max(0, (x ?? (d > 0 ? -1 : n)) + d))); }
    if (e.key === 'Escape') setAt(null);
  };
  const any = v.some((x) => x > 0);
  const best = v.indexOf(Math.max(...v));
  const pct = at === null ? 0 : ((at + 0.5) / n) * 100;
  return (
    <div data-testid="day-bars" className="flex min-h-32 flex-1 flex-col">
      <div
        className="relative min-h-26 flex-1 rounded-sm outline-focus-ring focus-visible:outline-2 focus-visible:outline-offset-4" style={{ touchAction: 'pan-y' }} tabIndex={0} role="img"
        aria-label={any ? `Spending per day in ${monthLabel(month)}. Highest on ${dayLabel(`${month}-${pad(best + 1)}`)}, ${fmt(v[best], D)}.${at !== null ? ` ${dayLabel(`${month}-${pad(at + 1)}`)}: ${fmt(v[at], D)}.` : ''}` : `No spending in ${monthLabel(month)}`}
        onPointerMove={point} onPointerDown={point} onPointerLeave={() => setAt(null)} onKeyDown={keys} onBlur={() => setAt(null)}
      >
        {any && at === null && <span aria-hidden className="absolute -top-px left-0 text-xs text-quaternary tabular-nums">{fmt(top, D)}</span>}
        <div aria-hidden className="absolute inset-x-0 bottom-0 flex items-end border-b border-secondary top-5">
          <span className="absolute inset-x-0 top-0 h-px bg-border-secondary" />
          {v.map((x, i) => (
            <span key={i} className="flex h-full min-w-0 flex-1 items-end justify-center px-px">
              {x > 0 && <span className={cx('relative w-full max-w-4 rounded-t-[4px] bg-brand-solid transition-opacity duration-100', at !== null && at !== i && 'opacity-40')} style={{ height: `${Math.max(2.5, (x / top) * 100)}%` }} />}
            </span>
          ))}
        </div>
        {at !== null && (
          <div aria-hidden className="pointer-events-none absolute bottom-full z-10 -mb-8 rounded-md bg-primary-solid px-2.5 py-1.5 whitespace-nowrap shadow-lg ring-1 ring-white/10" style={{ left: `${pct}%`, transform: `translateX(${-pct}%)` }}>
            <span className="block text-xs font-semibold text-white">{fmt(v[at], D)}</span>
            <span className="block text-xs text-white/70">{dayLabel(`${month}-${pad(at + 1)}`)}</span>
          </div>
        )}
      </div>
      <div aria-hidden className="mt-1.5 flex text-xs text-quaternary tabular-nums">
        {v.map((_, i) => <span key={i} className="flex min-w-0 flex-1 justify-center overflow-visible"><span>{i % 7 === 0 ? i + 1 : ''}</span></span>)}
      </div>
    </div>
  );
}
