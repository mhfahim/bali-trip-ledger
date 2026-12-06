import { useState } from 'react';
import { BankNote01, Receipt, SearchLg } from '@untitledui/icons';
import { useApp } from '@/app-context';
import { EmptyState } from '@/components/application/empty-state/empty-state';
import { Badge } from '@/components/base/badges/badges';
import { Button } from '@/components/base/buttons/button';
import { Input } from '@/components/base/input/input';
import { NativeSelect } from '@/components/base/select/select-native';
import { CARD_LABEL, conv, dayLabel, exact, fmt, otherCur, parts, shares, timeLabel, val } from '@/lib/money';
import type { Entry, Pay } from '@/lib/money';
import { splitText } from '@/lib/view';

type Item = { k: 'e'; d: string; e: Entry } | { k: 'p'; d: string; p: Pay };

export function Ledger({ pf: pfIn, setPf }: { pf: string; setPf: (v: string) => void }) {
  const { S, D, P, pname, youName, openEntry, openPay } = useApp();
  const [q, setQ] = useState('');
  const o = otherCur(D);
  const pf = S.meta.people.some((p) => p.id === pfIn) ? pfIn : '';

  const needle = q.trim().toLowerCase();
  const all: Item[] = [...S.entries.map((e) => ({ k: 'e' as const, d: e.date, e })), ...S.pays.map((p) => ({ k: 'p' as const, d: p.date, p }))]
    .sort((a, b) => (a.d < b.d ? 1 : -1));
  const list = all.filter((it) => {
    if (it.k === 'e') {
      if (pf && !parts(S, it.e.split).includes(pf) && it.e.payer !== pf) return false;
      return !needle || `${it.e.what} ${it.e.note}`.toLowerCase().includes(needle);
    }
    if (pf && it.p.from !== pf && it.p.to !== pf) return false;
    return !needle || `payment ${pname(it.p.from)} ${it.p.note}`.toLowerCase().includes(needle);
  });

  const days: { key: string; total: number; items: Item[] }[] = [];
  for (const it of list) {
    const key = it.d.slice(0, 10);
    let g = days[days.length - 1];
    if (!g || g.key !== key) { g = { key, total: 0, items: [] }; days.push(g); }
    g.items.push(it);
    if (it.k === 'e') { const v = val(S, it.e)[D]; g.total += pf ? shares(S, it.e, v)[pf] || 0 : v; }
  }

  return (
    <div className="flex flex-col gap-6" id="ledger-top">
      <div className="flex flex-col gap-3 sm:flex-row">
        <Input className="sm:max-w-sm" icon={SearchLg} placeholder="Search expenses" aria-label="Search expenses" value={q} onChange={setQ} type="search" />
        <NativeSelect
          aria-label="Show one person"
          className="sm:w-56"
          value={pf}
          onChange={(e) => setPf(e.target.value)}
          options={[{ label: 'Everyone', value: '' }, ...S.meta.people.map((p) => ({ label: `Only ${youName(p.id)}`, value: p.id }))]}
        />
      </div>

      {!list.length ? (
        <EmptyState size="sm" className="py-12">
          <EmptyState.Header pattern="circle">
            <EmptyState.FeaturedIcon icon={S.entries.length ? SearchLg : Receipt} color="gray" theme="modern" />
          </EmptyState.Header>
          <EmptyState.Content>
            <EmptyState.Title>{S.entries.length ? 'Nothing matches' : 'No expenses yet'}</EmptyState.Title>
            <EmptyState.Description>
              {S.entries.length ? 'Try another word or show everyone.' : 'Add one, or review the card charges in Notifications.'}
            </EmptyState.Description>
          </EmptyState.Content>
          {!S.entries.length && (
            <EmptyState.Footer>
              <Button size="md" onClick={() => openEntry()}>Add expense</Button>
            </EmptyState.Footer>
          )}
        </EmptyState>
      ) : (
        days.map((g) => (
          <section key={g.key} aria-label={dayLabel(g.key)}>
            <h3 className="mb-2 flex items-baseline justify-between px-1 text-sm font-semibold text-secondary">
              <span>{dayLabel(g.key)}</span>
              <span className="font-medium text-tertiary tabular-nums">{fmt(g.total, D)}{pf ? ` for ${youName(pf)}` : ''}</span>
            </h3>
            <ul className="divide-y divide-secondary overflow-hidden rounded-xl bg-primary shadow-xs ring-1 ring-secondary">
              {g.items.map((it) => {
                if (it.k === 'e') {
                  const e = it.e; const v = val(S, e); const amt = v[D]; const sh = pf ? shares(S, e, amt)[pf] || 0 : null;
                  const orig = e.cur !== D ? fmt(e.amt, e.cur) : fmt(v[o], o);
                  return (
                    <li key={e.id}>
                      <Row
                        testid={`e-${e.id}`}
                        time={timeLabel(e.date)}
                        title={e.what}
                        badge={<Badge size="sm" type="color" color={e.card === 'city' ? 'blue' : e.card === 'ebl' ? 'brand' : 'gray'}>{CARD_LABEL[e.card] || 'Other'}</Badge>}
                        sub={splitText(S, e, P, youName) + (e.note ? `, ${e.note}` : '')}
                        amount={(exact(v, D) ? '' : '≈ ') + fmt(pf ? (sh as number) : amt, D)}
                        amount2={pf ? `of ${fmt(amt, D)}` : orig}
                        onPress={() => openEntry(structuredClone(e))}
                      />
                    </li>
                  );
                }
                const p = it.p;
                return (
                  <li key={p.id}>
                    <Row
                      testid={`p-${p.id}`}
                      time={timeLabel(p.date)}
                      title={`${youName(p.from)} paid ${p.to === P ? 'you' : pname(p.to)}`}
                      badge={<Badge size="sm" type="color" color="success"><span className="flex items-center gap-1"><BankNote01 className="size-3" aria-hidden />Payment</span></Badge>}
                      sub={p.note}
                      amount={fmt(conv(S, p.amt, p.cur, D), D)}
                      amount2={p.cur !== D ? fmt(p.amt, p.cur) : ''}
                      onPress={() => openPay({ ...p })}
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

function Row({ time, title, badge, sub, amount, amount2, onPress, testid }: { time: string; title: string; badge: React.ReactNode; sub: string; amount: string; amount2: string; onPress: () => void; testid: string }) {
  return (
    <button
      type="button"
      onClick={onPress}
      data-testid={testid}
      className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-4 px-4 py-3.5 text-left transition duration-100 ease-linear outline-focus-ring hover:bg-primary_hover focus-visible:outline-2 focus-visible:-outline-offset-2"
    >
      <span className="w-18 pt-0.5 text-sm whitespace-nowrap text-quaternary tabular-nums">{time}</span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-primary">{title}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-tertiary">
          {badge}
          {sub && <span className="min-w-0">{sub}</span>}
        </span>
      </span>
      <span className="text-right tabular-nums">
        <span className="block text-sm font-semibold text-primary">{amount}</span>
        <span className="block text-xs text-tertiary">{amount2}</span>
      </span>
    </button>
  );
}
