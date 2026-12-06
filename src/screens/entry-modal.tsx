import { useState } from 'react';
import type { FormEvent } from 'react';
import { Receipt, Trash01 } from '@untitledui/icons';
import { useApp } from '@/app-context';
import { ButtonGroup, ButtonGroupItem } from '@/components/base/button-group/button-group';
import { Button } from '@/components/base/buttons/button';
import { Input } from '@/components/base/input/input';
import { NativeSelect } from '@/components/base/select/select-native';
import { Tag, TagGroup, TagList } from '@/components/base/tags/tags';
import { eblUsdFromBalance, fmt, nowLocal, otherCur, shares, uid, val } from '@/lib/money';
import type { Card, Cur, Entry, SplitMode } from '@/lib/money';
import { num } from '@/lib/view';
import { FormModal } from './modal-shell';

const str = (n: number | null | undefined) => (n === null || n === undefined || Number.isNaN(n) ? '' : String(n));

export function EntryModal({ init, fromMail, onClose }: { init?: Partial<Entry>; fromMail?: boolean; onClose: () => void }) {
  const { S, D, P, op, youName, pname } = useApp();
  const isNew = !init?.id || !S.entries.some((x) => x.id === init.id);
  const base: Entry = { id: uid(), what: '', date: nowLocal(), amt: NaN, cur: 'IDR', card: P === 'me' ? 'ebl' : 'other', chUSD: null, chBDT: null, payer: P, split: { mode: 'all', ids: [] }, custom: null, note: '', src: null };
  const x: Entry = { ...base, ...(init || {}) } as Entry;
  const people = S.meta.people;

  const [what, setWhat] = useState(x.what);
  const [date, setDate] = useState(x.date);
  const [card, setCard] = useState<Card>(x.card);
  const [amt, setAmt] = useState(str(x.amt));
  const [cur, setCur] = useState<Cur>(x.cur);
  const [chUSD, setChUSD] = useState(str(x.chUSD));
  const [chBDT, setChBDT] = useState(str(x.chBDT));
  const [payer, setPayer] = useState(people.some((p) => p.id === x.payer) ? x.payer : 'me');
  const [mode, setMode] = useState<SplitMode>(x.split.mode);
  const [ids, setIds] = useState<string[]>(x.split.ids);
  const [cu, setCu] = useState(!!x.custom);
  const [custom, setCustom] = useState<Record<string, string>>(Object.fromEntries(Object.entries(x.custom || {}).map(([k, v]) => [k, String(v)])));
  const [note, setNote] = useState(x.note || '');
  const [err, setErr] = useState('');
  const fromBal = x.src && card === 'ebl' ? eblUsdFromBalance(S).get(x.src) : undefined;
  const ebl = S.meta.rates.eblBdt;
  const bdtFromRate = card === 'ebl' && ebl && num(chUSD) > 0 ? Math.round(num(chUSD) * ebl * 100) / 100 : null;
  const [busy, setBusy] = useState(false);

  const all = people.map((p) => p.id);
  const ps = mode === 'only' ? all.filter((i) => ids.includes(i)) : mode === 'except' ? all.filter((i) => !ids.includes(i)) : all;
  const showUSD = card === 'ebl' || card === 'other'; const showBDT = true;
  const a = num(amt);
  const draft = {
    amt: a, cur, card, chUSD: showUSD ? num(chUSD) || null : null, chBDT: showBDT ? num(chBDT) || null : null,
    split: { mode, ids }, custom: cu ? Object.fromEntries(ps.map((p) => [p, num(custom[p] || '') || 0])) : null,
  };

  let preview = '';
  if (!ps.length) preview = 'Nobody is in this split yet.';
  else if (a > 0) {
    const v = val(S, draft)[D];
    if (cu) {
      const sum = ps.reduce((s, p) => s + (num(custom[p] || '') || 0), 0);
      const sh = shares(S, draft, v);
      preview = (Math.abs(sum - a) > 0.009 ? `Typed ${fmt(sum, cur)} of ${fmt(a, cur)}. ` : '') + ps.map((p) => `${youName(p)} ${fmt(sh[p] || 0, D)}`).join(', ');
    } else {
      const o = otherCur(D);
      preview = `${ps.length} ${ps.length === 1 ? 'person' : 'people'}, ${fmt(v / ps.length, D)} each (${fmt(val(S, draft)[o] / ps.length, o)})`;
    }
  }

  const save = async (ev: FormEvent) => {
    ev.preventDefault(); if (busy) return;
    if (!what.trim()) return setErr('Say what it was for.');
    if (!date) return setErr('Pick a date and time.');
    if (!(a > 0)) return setErr('Enter the amount.');
    if (!ps.length) return setErr('Pick who shares this.');
    if (cu && !Object.values(draft.custom || {}).some((v) => v > 0)) return setErr('Type at least one exact amount.');
    const e: Entry = {
      id: x.id, what: what.trim(), date: date.slice(0, 16), amt: a, cur, card, chUSD: draft.chUSD, chBDT: draft.chBDT,
      payer, split: { mode, ids: mode === 'all' ? [] : ids }, custom: draft.custom, note: note.trim(), src: x.src,
    };
    setBusy(true);
    const ok = await op([{ t: 'entry.put', e }], isNew ? 'Expense added' : 'Expense saved');
    setBusy(false);
    if (ok) onClose();
  };

  const del = async () => {
    const e = S.entries.find((z) => z.id === x.id);
    onClose();
    if (e) await op([{ t: 'entry.del', id: e.id }], 'Expense deleted', () => op([{ t: 'entry.put', e }], 'Restored'));
  };

  const pick = (keys: 'all' | Set<React.Key>) => setIds(keys === 'all' ? all : [...keys].map(String));

  return (
    <FormModal
      title={fromMail ? 'Add details for this charge' : isNew ? 'Add expense' : 'Edit expense'}
      description={fromMail ? 'Filled in from the bank email. Change anything, then save.' : undefined}
      icon={Receipt}
      onClose={onClose}
      onSubmit={save}
      footer={
        <>
          {!isNew && <Button color="tertiary-destructive" size="md" iconLeading={Trash01} onClick={del}>Delete</Button>}
          <span className="flex-1" />
          <Button color="secondary" size="md" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="md" isLoading={busy}>Save</Button>
        </>
      }
    >
      <Input label="What for" placeholder="Grab to Red Ruby" value={what} onChange={setWhat} maxLength={120} autoFocus />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Date and time" type="datetime-local" value={date} onChange={setDate} />
        <NativeSelect
          label="Paid with" value={card} onChange={(e) => setCard(e.target.value as Card)}
          options={[
            { label: 'EBL card (bills USD)', value: 'ebl' }, { label: 'City Amex (bills BDT)', value: 'city' },
            { label: 'Cash', value: 'cash' }, { label: 'Other card or app', value: 'other' },
          ]}
        />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-4">
        <Input label="Amount" inputMode="decimal" placeholder="70000" value={amt} onChange={setAmt} />
        <NativeSelect label="Currency" value={cur} onChange={(e) => setCur(e.target.value as Cur)} options={['IDR', 'USD', 'BDT'].map((c) => ({ label: c, value: c }))} />
      </div>
      {(showUSD || showBDT) && (
        <div className="grid gap-4 sm:grid-cols-2">
          {showUSD && (
            <Input label="USD charged" inputMode="decimal" value={chUSD} onChange={setChUSD}
              hint={fromBal && !chUSD ? (
                <span>Card balance dropped by {fmt(fromBal.usd, 'USD')}. <button type="button" className="font-semibold text-brand-secondary underline" onClick={() => setChUSD(String(fromBal.usd))}>Use it</button></span>
              ) : 'From the EBL alert, optional'} />
          )}
          {showBDT && (
            <Input label="BDT charged" inputMode="decimal" value={chBDT} onChange={setChBDT} placeholder={bdtFromRate ? String(bdtFromRate) : undefined}
              hint={bdtFromRate && !chBDT ? `${fmt(bdtFromRate, 'BDT')} from ${fmt(num(chUSD), 'USD')} × ${ebl}. Type a figure only to override.` : card === 'city' ? 'As shown in the City app, optional' : card === 'ebl' ? (ebl ? 'Or type the USD charged' : 'From your EBL bill, or set the EBL bill rate in Trip setup') : 'Optional'} />
          )}
        </div>
      )}
      <NativeSelect label="Paid by" value={payer} onChange={(e) => setPayer(e.target.value)} options={people.map((p) => ({ label: youName(p.id), value: p.id }))} />

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1.5 text-sm font-medium text-secondary">Split between</legend>
        <ButtonGroup size="sm" aria-label="Split mode" selectedKeys={[mode]} disallowEmptySelection onSelectionChange={(k) => { const v = [...k][0]; if (v) { setMode(v as SplitMode); setIds([]); } }}>
          <ButtonGroupItem id="all">Everyone</ButtonGroupItem>
          <ButtonGroupItem id="only">Only</ButtonGroupItem>
          <ButtonGroupItem id="except">Everyone except</ButtonGroupItem>
        </ButtonGroup>
        {mode === 'all' ? (
          <p className="text-sm text-tertiary">{people.map((p) => youName(p.id)).join(', ')}</p>
        ) : (
          <TagGroup label={mode === 'only' ? 'Only these people' : 'Leave out'} size="md" selectionMode="multiple" selectedKeys={new Set(ids)} onSelectionChange={pick}>
            <TagList className="flex flex-wrap gap-2">
              {people.map((p) => <Tag key={p.id} id={p.id}>{youName(p.id)}</Tag>)}
            </TagList>
          </TagGroup>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1.5 text-sm font-medium text-secondary">How</legend>
        <ButtonGroup size="sm" aria-label="Split type" selectedKeys={[cu ? 'cu' : 'eq']} disallowEmptySelection onSelectionChange={(k) => setCu([...k][0] === 'cu')}>
          <ButtonGroupItem id="eq">Equal shares</ButtonGroupItem>
          <ButtonGroupItem id="cu">Exact amounts</ButtonGroupItem>
        </ButtonGroup>
        {cu && ps.map((p) => (
          <div key={p} className="grid grid-cols-[minmax(0,1fr)_10rem] items-center gap-3">
            <span className="text-sm font-medium text-secondary">{youName(p)}</span>
            <Input size="sm" inputMode="decimal" placeholder={cur} aria-label={`${pname(p)} amount`} value={custom[p] || ''} onChange={(v) => setCustom((c) => ({ ...c, [p]: v }))} />
          </div>
        ))}
      </fieldset>

      {preview && <p className="rounded-lg bg-secondary px-3 py-2 text-sm text-secondary" data-testid="split-preview">{preview}</p>}
      <Input label="Note" hint="Optional" value={note} onChange={setNote} maxLength={300} />
      {!isNew && x.by && (
        <p className="text-xs text-quaternary">
          Added by {S.members?.find((m) => m.username === x.by)?.name || x.by}
          {x.editedBy && x.editedBy !== x.by ? `, last changed by ${S.members?.find((m) => m.username === x.editedBy)?.name || x.editedBy}` : ''}
        </p>
      )}
      {err && <p role="alert" className="text-sm text-error-primary">{err}</p>}
    </FormModal>
  );
}
