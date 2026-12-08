import { useMemo, useState } from 'react';
import { CreditCard02 } from '@untitledui/icons';
import { useApp } from '@/app-context';
import type { Op } from '@/app-context';
import { FeaturedIcon } from '@/components/foundations/featured-icon/featured-icon';
import { Button } from '@/components/base/buttons/button';
import { Input } from '@/components/base/input/input';
import { TextArea } from '@/components/base/textarea/textarea';
import { dayLabel, eblUsdFromBalance, fmt, timeLabel, val } from '@/lib/money';
import type { Entry } from '@/lib/money';
import { matchCity, parseCharges } from '@/lib/fix';
import { num } from '@/lib/view';
import { SoftTag } from '@/ui/soft-tag';
import { Panel } from '@/ui/card';
import { Sheet } from './modal-shell';

const CHUNK = 50; // the server takes 50 changes per request

/** Owner tool: put the bill rate on every EBL expense, and paste the BDT the City app shows for Amex charges. */
export function FixBdt({ onClose }: { onClose: () => void }) {
  return (
    <Sheet
      label="Fix BDT amounts"
      wide
      onClose={onClose}
      header={
        <div className="flex items-start gap-4">
          <FeaturedIcon icon={CreditCard02} color="brand" theme="light" size="md" className="max-sm:hidden" />
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-primary">Fix BDT amounts</h2>
            <p className="mt-1 text-sm text-tertiary">Set what each card really charged in taka. You can undo each step.</p>
          </div>
        </div>
      }
      footer={<><span className="flex-1" /><Button color="secondary" size="md" onClick={onClose}>Done</Button></>}
    >
      <EblRate />
      <CityPaste />
    </Sheet>
  );
}

function useSaveAll() {
  const { op } = useApp();
  return async (next: Entry[], prev: Entry[], msg: string, extra: Op[] = []) => {
    const put = (es: Entry[]) => es.map((e): Op => ({ t: 'entry.put', e }));
    const undo = async () => {
      for (let i = 0; i < prev.length; i += CHUNK) await op(put(prev.slice(i, i + CHUNK)), i + CHUNK >= prev.length ? 'Undone' : undefined);
    };
    let ok = true;
    for (let i = 0; i < Math.max(next.length, 1) && ok; i += CHUNK) {
      const ops = [...(i === 0 ? extra : []), ...put(next.slice(i, i + CHUNK))];
      if (!ops.length) break;
      const last = i + CHUNK >= next.length;
      ok = await op(ops, last ? msg : undefined, last ? undo : undefined);
    }
    return ok;
  };
}

function EblRate() {
  const { S } = useApp();
  const save = useSaveAll();
  const [rate, setRate] = useState(String(S.meta.rates.eblBdt || 124.99));
  const [busy, setBusy] = useState(false);
  const r = num(rate);
  const okRate = r > 1 && r < 10000;
  const fromBal = eblUsdFromBalance(S);
  const ebl = S.entries.filter((e) => e.card === 'ebl');
  const next = okRate
    ? ebl
      .map((e) => ({ ...e, rate: e.rate || r, chUSD: e.chUSD || (e.src && fromBal.get(e.src)?.usd) || null }))
      .filter((n, i) => n.rate !== ebl[i].rate || n.chUSD !== ebl[i].chUSD)
    : [];
  const prev = next.map((n) => ebl.find((e) => e.id === n.id)!);
  const before = prev.reduce((s, e) => s + val(S, e).BDT, 0);
  const after = next.reduce((s, e) => s + val(S, e).BDT, 0);
  const typed = ebl.filter((e) => e.chBDT).length;
  const noUsd = next.filter((e) => !e.chUSD).length;

  const apply = async () => {
    setBusy(true);
    // New EBL expenses start from the trip rate, so fill it in if it was never set.
    const extra: Op[] = S.meta.rates.eblBdt ? [] : [{ t: 'meta.put', m: { rates: { ...S.meta.rates, eblBdt: r } } }];
    await save(next, prev, `Bill rate ৳${r} saved on ${next.length} EBL ${next.length === 1 ? 'expense' : 'expenses'}`, extra);
    setBusy(false);
  };

  return (
    <Panel
      data-testid="fix-ebl"
      title="EBL card"
      sub="EBL bills the USD charge in taka at its rate on the day. This saves the rate on EBL expenses that don't have one yet. A saved rate is never changed here: edit that expense instead."
      footer={<Button size="sm" isDisabled={!next.length} isLoading={busy} onClick={apply}>{next.length ? `Apply to ${next.length} ${next.length === 1 ? 'expense' : 'expenses'}` : 'Nothing to change'}</Button>}
    >
      <div className="flex flex-col gap-3 px-4 py-4 md:px-5">
        <Input label="EBL bill rate, ৳ per $" inputMode="decimal" value={rate} onChange={setRate} isInvalid={!!rate.trim() && !okRate} wrapperClassName="max-w-48" />
        {!next.length && ebl.length > 0 && <p className="text-sm text-secondary" data-testid="fix-ebl-sum">All {ebl.length} EBL expenses have a bill rate saved.</p>}
        {next.length > 0 && (
          <p className="text-sm text-secondary" data-testid="fix-ebl-sum">
            {next.length} of {ebl.length} EBL expenses: <b className="font-semibold text-primary tabular-nums">{fmt(before, 'BDT')}</b> becomes <b className="font-semibold text-primary tabular-nums">{fmt(after, 'BDT')}</b>.
          </p>
        )}
        {(typed > 0 || noUsd > 0) && (
          <p className="text-xs text-tertiary">
            {typed > 0 && `${typed} with a BDT amount you typed keep that amount. `}
            {noUsd > 0 && `${noUsd} without the exact USD use an estimated USD times this rate.`}
          </p>
        )}
      </div>
    </Panel>
  );
}

function CityPaste() {
  const { S } = useApp();
  const save = useSaveAll();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const year = Number((S.meta.trip.from || '').slice(0, 4)) || new Date().getFullYear();
  const { ok, bad } = useMemo(() => parseCharges(text, year), [text, year]);
  const res = useMemo(() => matchCity(S, ok), [S, ok]);
  const upd = res.flatMap((m) => (m.k === 'update' ? [{ prev: m.e, next: { ...m.e, card: 'city' as const, chBDT: m.c.bdt } }] : []));

  const apply = async () => {
    setBusy(true);
    const done = await save(upd.map((u) => u.next), upd.map((u) => u.prev), `BDT saved on ${upd.length} City Amex ${upd.length === 1 ? 'expense' : 'expenses'}`);
    setBusy(false);
    if (done) setText('');
  };

  return (
    <Panel
      data-testid="fix-city"
      title="City Amex"
      sub="City bills in taka. Paste the amounts from the City app, one charge per line: date and time, merchant, BDT. A line without a date is matched by merchant."
      footer={<Button size="sm" isDisabled={!upd.length} isLoading={busy} onClick={apply}>{upd.length ? `Save ${upd.length} BDT ${upd.length === 1 ? 'amount' : 'amounts'}` : 'Nothing to save'}</Button>}
    >
      <div className="flex flex-col gap-4 px-4 py-4 md:px-5">
        <TextArea label="From the City app" placeholder={'2026-12-08 11:23, TRIP.COM, 28742.97\n08 Dec 9:50 PM, CIRCLE K, 231.21'} rows={5} value={text} onChange={setText} textAreaClassName="font-mono text-sm" />
        {(res.length > 0 || bad.length > 0) && (
          <ul className="flex flex-col divide-y divide-secondary overflow-hidden rounded-lg border border-secondary" data-testid="fix-city-list">
            {res.map((m, i) => (
              <li key={i} className="flex items-start gap-3 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-primary">{m.k === 'update' || m.k === 'same' ? m.e.what : m.c.hint || 'No merchant'}</p>
                  <p className="truncate text-xs text-tertiary">
                    {m.k === 'update' || m.k === 'same' ? `${dayLabel(m.e.date.slice(0, 10))}, ${timeLabel(m.e.date)}` : m.c.date ? `${dayLabel(m.c.date.slice(0, 10))}, ${timeLabel(m.c.date)}` : 'No date'}
                    {m.k === 'update' && ` · was ${val(S, m.e).xBDT ? '' : '≈ '}${fmt(val(S, m.e).BDT, 'BDT')}`}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="text-sm font-semibold text-primary tabular-nums">{fmt(m.c.bdt, 'BDT')}</span>
                  {m.k === 'update' ? <SoftTag dot color="green">Will save</SoftTag>
                    : m.k === 'same' ? <SoftTag color="gray">Already saved</SoftTag>
                    : m.k === 'many' ? <SoftTag dot color="orange">{m.n} could match</SoftTag>
                    : <SoftTag dot color="orange">No match</SoftTag>}
                </div>
              </li>
            ))}
            {bad.map((b, i) => (
              <li key={`b${i}`} className="flex items-center gap-3 px-3 py-2.5">
                <span className="min-w-0 flex-1 truncate text-sm text-tertiary">{b}</span>
                <SoftTag dot color="red">Can't read</SoftTag>
              </li>
            ))}
          </ul>
        )}
        {res.some((m) => m.k === 'none' || m.k === 'many') && (
          <p className="text-xs text-tertiary">Unmatched lines are skipped. Accept the charge in Notifications first, or add the date and time to the line.</p>
        )}
      </div>
    </Panel>
  );
}
