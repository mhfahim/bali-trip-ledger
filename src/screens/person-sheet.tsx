import { useState } from 'react';
import { ChevronRight, List } from '@untitledui/icons';
import { useApp } from '@/app-context';
import { Avatar } from '@/components/base/avatar/avatar';
import { Button } from '@/components/base/buttons/button';
import { NativeSelect } from '@/components/base/select/select-native';
import { calc, dayLabel, fmt, initials, parts, shares, val } from '@/lib/money';
import { CARD, Field } from '@/ui/card';
import { SoftTag } from '@/ui/soft-tag';
import { cx } from '@/utils/cx';
import { StatementButton } from '@/ui/statement-button';
import { Sheet } from './modal-shell';

/** Expenses where two people's shares differ. The differences add up exactly to the gap between their shares. */
export function shareGap(S: Parameters<typeof calc>[0], D: 'BDT' | 'USD', a: string, b: string) {
  return S.entries.map((e) => {
    const sh = shares(S, e, val(S, e)[D]);
    const ps = parts(S, e.split);
    return { e, a: sh[a] || 0, b: sh[b] || 0, inA: ps.includes(a), inB: ps.includes(b) };
  }).filter((r) => Math.abs(r.a - r.b) > 0.005).sort((x, y) => Math.abs(y.a - y.b) - Math.abs(x.a - x.b));
}

export function PersonSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { S, D, P, youName, pname, viewEntry, showPerson } = useApp();
  const others = S.meta.people.filter((p) => p.id !== id);
  const [cmp, setCmp] = useState(id !== P ? P : others[0]?.id || '');
  const person = S.meta.people.find((p) => p.id === id);
  if (!person) return null;
  const c = calc(S, D);
  const b = c.bal[id] || 0;
  const rows = cmp ? shareGap(S, D, id, cmp) : [];
  const gap = (c.spent[id] || 0) - (c.spent[cmp] || 0);
  const A = youName(id); const B = youName(cmp);
  const reason = (r: (typeof rows)[number]) => (r.inA && !r.inB ? `${B} not in it` : !r.inA && r.inB ? `${A} not in it` : 'Exact amounts');

  return (
    <Sheet
      wide
      label={`${person.name}: share and balance`}
      onClose={onClose}
      header={
        <div className="flex items-center gap-3" data-testid="person-sheet">
          <Avatar size="lg" initials={initials(person.name)} />
          <div className="min-w-0">
            <h2 className="truncate text-xl font-semibold text-primary">{A}</h2>
            {Math.abs(b) < 0.005 ? <SoftTag dot color="gray">Settled</SoftTag> : b > 0 ? <SoftTag dot color="green">Gets back {fmt(b, D)}</SoftTag> : <SoftTag dot color="orange">Owes {fmt(-b, D)}</SoftTag>}
          </div>
        </div>
      }
      footer={
        <>
          <Button size="md" color="secondary" iconLeading={List} onClick={() => { onClose(); showPerson(id); }}>Show in ledger</Button>
          {id !== P && <StatementButton other={id} />}
          <span className="flex-1" />
          <Button size="md" onClick={onClose}>Done</Button>
        </>
      }
    >
      <div className={cx(CARD, 'grid grid-cols-3 divide-x divide-secondary')}>
        <Field label="Paid">{fmt(c.paid[id] || 0, D)}</Field>
        <Field label="Share">{fmt(c.spent[id] || 0, D)}</Field>
        <Field label="Balance">{b >= 0 ? '+' : '−'}{fmt(Math.abs(b), D)}</Field>
      </div>

      {others.length > 0 && (
        <section className={cx(CARD, 'overflow-hidden')} aria-label="Compare shares" data-testid="compare">
          <div className="flex flex-col gap-3 border-b border-secondary px-4 py-4">
            <div>
              <p className="text-sm font-semibold text-primary">Why shares differ</p>
              <p className="text-sm text-tertiary">Every expense where {A === 'You' ? 'your' : `${A}'s`} share is not the same as the other person's.</p>
            </div>
            <NativeSelect
              aria-label="Compare with" size="sm" value={cmp} onChange={(ev) => setCmp(ev.target.value)}
              options={others.map((p) => ({ label: `Compare with ${youName(p.id)}`, value: p.id }))}
            />
          </div>
          {rows.length === 0 ? (
            <p className="px-4 py-4 text-sm text-tertiary">Same share on every expense.</p>
          ) : (
            <ul className="divide-y divide-secondary">
              {rows.map((r) => {
                const d = r.a - r.b;
                return (
                  <li key={r.e.id}>
                    <button type="button" onClick={() => viewEntry(r.e.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left outline-focus-ring transition duration-100 hover:bg-primary_hover focus-visible:outline-2 focus-visible:-outline-offset-2">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-primary">{r.e.what}</span>
                        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-tertiary">
                          <span>{dayLabel(r.e.date.slice(0, 10))}</span>
                          <SoftTag color={r.inA && !r.inB ? 'orange' : r.inB && !r.inA ? 'blue' : 'purple'}>{reason(r)}</SoftTag>
                        </span>
                      </span>
                      <span className="shrink-0 text-right tabular-nums">
                        <span className={cx('block text-sm font-semibold', d > 0 ? 'text-utility-orange-700' : 'text-utility-blue-700')}>{d > 0 ? '+' : '−'}{fmt(Math.abs(d), D)}</span>
                        <span className="block text-xs text-tertiary">{fmt(r.a, D)} vs {fmt(r.b, D)}</span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-fg-quaternary" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="border-t border-secondary bg-secondary px-4 py-3 text-sm text-secondary" data-testid="gap">
            {Math.abs(gap) < 0.005 ? 'Their shares are the same.' : <>{A === 'You' ? 'Your' : `${A}'s`} share is <b className="font-semibold text-primary tabular-nums">{fmt(Math.abs(gap), D)}</b> {gap > 0 ? 'more' : 'less'} than {B === 'You' ? 'yours' : `${pname(cmp)}'s`}.</>}
          </p>
        </section>
      )}
    </Sheet>
  );
}
