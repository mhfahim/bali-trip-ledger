import { useMemo, useState } from 'react';
import { CreditCard02 } from '@untitledui/icons';
import { useApp } from '@/app-context';
import type { Op } from '@/app-context';
import { FeaturedIcon } from '@/components/foundations/featured-icon/featured-icon';
import { Button } from '@/components/base/buttons/button';
import { NativeSelect } from '@/components/base/select/select-native';
import { TextArea } from '@/components/base/textarea/textarea';
import { dayLabel, eblUsdFromBalance, fmt, timeLabel, val } from '@/lib/money';
import type { Entry } from '@/lib/money';
import { matchCity, parseCharges } from '@/lib/fix';
import { SoftTag } from '@/ui/soft-tag';
import { Panel } from '@/ui/card';
import { Sheet } from './modal-shell';

const CHUNK = 50; // the server takes 50 changes per request

/** Owner tool: put the bill rate on every EBL expense, and paste the BDT the City app shows for Amex charges. */
export function FixBdt({ onClose }: { onClose: () => void }) {
  const { openEntry } = useApp();
  const onOpen = (e: Entry) => { onClose(); openEntry(e); };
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
      <EblRate onOpen={onOpen} />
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

function EblRate({ onOpen }: { onOpen: (e: Entry) => void }) {
  const { S } = useApp();
  const save = useSaveAll();
  const [busy, setBusy] = useState(false);
  const r = S.meta.rates.eblBdt || 0;
  const fromBal = eblUsdFromBalance(S);
  const ebl = [...S.entries.filter((e) => e.card === 'ebl')].sort((a, b) => (a.date < b.date ? 1 : -1));
  const bal = (e: Entry) => (e.src ? fromBal.get(e.src) : undefined);
  // Fill what is missing: a bill rate, and the USD the card balance proves.
  const fill = ebl
    .map((e) => ({ prev: e, next: { ...e, rate: e.rate || r || null, chUSD: e.chUSD || bal(e)?.usd || null } }))
    .filter((x) => x.next.rate !== x.prev.rate || x.next.chUSD !== x.prev.chUSD);
  // A saved USD that the card balance contradicts.
  const off = ebl.filter((e) => e.chUSD && bal(e) && Math.abs((e.chUSD as number) - bal(e)!.usd) > 0.004);
  const est = ebl.filter((e) => !val(S, e).xBDT);
  const exactN = ebl.length - est.length;

  const apply = async (rows: { prev: Entry; next: Entry }[], msg: string) => {
    setBusy(true);
    await save(rows.map((x) => x.next), rows.map((x) => x.prev), msg);
    setBusy(false);
  };

  return (
    <Panel data-testid="fix-ebl" title="EBL card" sub={`Exact BDT = USD charged × bill rate. The USD is read from the drop in your card balance between two EBL alerts, and only used when it fits the card's rate for every other charge.${r ? ` New EBL expenses get ৳${r}.` : ''}`}>
      <div className="flex flex-col gap-4 px-4 py-4 md:px-5">
        <p className="text-sm text-secondary" data-testid="fix-ebl-sum">
          <b className="font-semibold text-primary">{exactN} of {ebl.length}</b> EBL expenses are exact.
          {est.length > 0 ? ` ${est.length} still need the USD charged.` : ''}
        </p>
        {fill.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-secondary p-3">
            <span className="min-w-0 flex-1 text-sm text-secondary">{fill.length} can be filled in now from the card balance and bill rate.</span>
            <Button size="sm" isLoading={busy} onClick={() => apply(fill, `Filled in ${fill.length} EBL ${fill.length === 1 ? 'expense' : 'expenses'}`)}>Fill in</Button>
          </div>
        )}
        {off.length > 0 && (
          <div className="flex flex-col gap-2 rounded-lg border border-warning p-3" data-testid="fix-ebl-off">
            <p className="text-sm font-medium text-primary">The card balance disagrees with the saved USD</p>
            <ul className="flex flex-col gap-1">
              {off.map((e) => <li key={e.id} className="text-sm text-secondary"><b className="font-medium text-primary">{e.what}</b>, {dayLabel(e.date.slice(0, 10))}: saved {fmt(e.chUSD as number, 'USD')}, balance dropped {fmt(bal(e)!.usd, 'USD')}</li>)}
            </ul>
            <Button size="sm" color="secondary" className="self-start" isLoading={busy} onClick={() => apply(off.map((e) => ({ prev: e, next: { ...e, chUSD: bal(e)!.usd } })), 'USD set from the card balance')}>Use the card balance</Button>
          </div>
        )}
        {est.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-tertiary">No alert before them, a deleted alert, or a drop that doesn't fit the card rate. Type the USD from your EBL statement:</p>
            <ul className="flex flex-col divide-y divide-secondary overflow-hidden rounded-lg border border-secondary" data-testid="fix-ebl-est">
              {est.map((e) => (
                <li key={e.id}>
                  <button type="button" onClick={() => onOpen(e)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left outline-focus-ring hover:bg-primary_hover focus-visible:outline-2 focus-visible:-outline-offset-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-primary">{e.what}</span>
                      <span className="block truncate text-xs text-tertiary">{dayLabel(e.date.slice(0, 10))}, {timeLabel(e.date)} · {fmt(e.amt, e.cur)}</span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold text-brand-secondary">Add USD</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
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
  // Lines the matcher can't place: pick the expense by hand.
  const [pick, setPick] = useState<Record<number, string>>({});
  const onText = (v: string) => { setText(v); setPick({}); };
  const taken = new Set([...res.flatMap((m) => (m.k === 'update' || m.k === 'same' ? [m.e.id] : [])), ...Object.values(pick).filter(Boolean)]);
  const byId = new Map(S.entries.map((e) => [e.id, e]));
  const pool = [...S.entries].sort((a, b) => (a.card === 'city') === (b.card === 'city') ? (a.date < b.date ? 1 : -1) : a.card === 'city' ? -1 : 1);
  const target = (m: (typeof res)[number], i: number) => (m.k === 'update' ? m.e : m.k === 'same' ? undefined : byId.get(pick[i] || ''));
  const upd = res.flatMap((m, i) => {
    const e = target(m, i);
    return e && !(e.chBDT === m.c.bdt && e.card === 'city') ? [{ prev: e, next: { ...e, card: 'city' as const, chBDT: m.c.bdt } }] : [];
  });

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
        <TextArea label="From the City app" placeholder={'2026-12-08 11:23, TRIP.COM, 28742.97\n08 Dec 9:50 PM, CIRCLE K, 231.21'} rows={5} value={text} onChange={onText} textAreaClassName="font-mono text-sm" />
        {(res.length > 0 || bad.length > 0) && (
          <ul className="flex flex-col divide-y divide-secondary overflow-hidden rounded-lg border border-secondary" data-testid="fix-city-list">
            {res.map((m, i) => (
              <li key={i} className="flex flex-wrap items-start gap-x-3 gap-y-2 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-primary">{m.k === 'update' || m.k === 'same' ? m.e.what : m.c.hint || 'No merchant'}</p>
                  <p className="truncate text-xs text-tertiary">
                    {m.k === 'update' || m.k === 'same' ? `${dayLabel(m.e.date.slice(0, 10))}, ${timeLabel(m.e.date)}` : m.c.date ? `${dayLabel(m.c.date.slice(0, 10))}, ${timeLabel(m.c.date)}` : 'No date'}
                    {m.k === 'update' && ` · was ${val(S, m.e).xBDT ? '' : '≈ '}${fmt(val(S, m.e).BDT, 'BDT')}`}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="text-sm font-semibold text-primary tabular-nums">{fmt(m.c.bdt, 'BDT')}</span>
                  {m.k === 'update' || pick[i] ? <SoftTag dot color="green">Will save</SoftTag>
                    : m.k === 'same' ? <SoftTag color="gray">Already saved</SoftTag>
                    : m.k === 'many' ? <SoftTag dot color="orange">{m.n} could match</SoftTag>
                    : <SoftTag dot color="orange">No match</SoftTag>}
                </div>
                {(m.k === 'none' || m.k === 'many') && (
                  <NativeSelect
                    className="basis-full"
                    size="sm"
                    aria-label={`Which expense is ${m.c.hint || 'this charge'}`}
                    value={pick[i] || ''}
                    onChange={(ev) => setPick((p) => ({ ...p, [i]: ev.target.value }))}
                    options={[
                      { label: 'Pick the expense, or skip this line', value: '' },
                      ...pool.filter((e) => e.id === pick[i] || !taken.has(e.id)).map((e) => ({
                        label: `${e.what} · ${dayLabel(e.date.slice(0, 10))} ${timeLabel(e.date)} · ${fmt(e.amt, e.cur)}`, value: e.id,
                      })),
                    ]}
                  />
                )}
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
          <p className="text-xs text-tertiary">Pick the expense for each orange line, or leave it to skip that line.</p>
        )}
      </div>
    </Panel>
  );
}
