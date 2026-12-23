import { useState } from 'react';
import type { FormEvent } from 'react';
import { Receipt, Trash01 } from '@untitledui/icons';
import { useApp } from '@/app-context';
import { Button } from '@/components/base/buttons/button';
import { Input } from '@/components/base/input/input';
import { NativeSelect } from '@/components/base/select/select-native';
import { bookCurs, eblUsdFromBalance, isSolo, fmt, nowLocal, otherCur, parts, shares, uid, val } from '@/lib/money';
import type { Card, Cat, Cur, Entry, State } from '@/lib/money';
import { guessCat } from '../../lib/cats.js';
import { CAT_OPTIONS } from '@/ui/cat';
import { num } from '@/lib/view';
import { ChoiceChips, PeopleChips, splitFrom } from '@/ui/chips';
import { cx } from '@/utils/cx';
import { FormModal } from './modal-shell';

// A new expense starts with the currency and card of the last one you saved in this book.
const last = (S: State): { cur: Cur; card?: Card } => {
  const fall = S.meta.cur || (S.meta.kind === 'trip' ? 'IDR' : 'BDT');
  try {
    const x = JSON.parse(localStorage.getItem(`last:${S.book}`) || '{}');
    const cur = x.cur || (S.book === 'main' && localStorage.getItem('lastCur'));
    return { cur: bookCurs(S).includes(cur) ? cur : fall, card: x.card };
  } catch { return { cur: fall }; }
};

const str = (n: number | null | undefined) => (n === null || n === undefined || Number.isNaN(n) ? '' : String(n));

export function EntryModal({ init, fromMail, onClose }: { init?: Partial<Entry>; fromMail?: boolean; onClose: () => void }) {
  const { S, D, P, me, op, youName, pname } = useApp();
  const isNew = !init?.id || !S.entries.some((x) => x.id === init.id);
  const solo = isSolo(S);
  const [prev] = useState(() => last(S));
  const base: Entry = { id: uid(), what: '', date: nowLocal(), amt: NaN, cur: prev.cur, card: prev.card || (P !== 'me' ? 'other' : S.meta.kind === 'trip' ? 'ebl' : 'cash'), chUSD: null, chBDT: null, payer: P, split: { mode: 'all', ids: [] }, custom: null, note: '', src: null };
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
  const [sel, setSel] = useState<string[]>(() => parts(S, x.split));
  const [cu, setCu] = useState(!!x.custom);
  const [custom, setCustom] = useState<Record<string, string>>(Object.fromEntries(Object.entries(x.custom || {}).map(([k, v]) => [k, String(v)])));
  // The category follows the text until someone picks one.
  const [cat, setCat] = useState<Cat | null>(x.cat ?? null);
  const [note, setNote] = useState(x.note || '');
  const [err, setErr] = useState('');
  const fromBal = x.src && card === 'ebl' ? eblUsdFromBalance(S).get(x.src) : undefined;
  // EBL bills at the rate of the day: keep this expense's own rate, new ones start from the trip's.
  const [rate, setRate] = useState(str(x.rate ?? S.meta.rates.eblBdt));
  const ebl = card === 'ebl' && num(rate) > 1 ? num(rate) : null;
  const bdtFromRate = ebl && num(chUSD) > 0 ? Math.round(num(chUSD) * ebl * 100) / 100 : null;
  const [busy, setBusy] = useState(false);

  const all = people.map((p) => p.id);
  const ps = all.filter((i) => sel.includes(i));
  const split = splitFrom(all, ps);
  const showUSD = card === 'ebl' || card === 'other'; const showBDT = true;
  // Paid in taka: nothing to convert, so no charge fields unless one is already saved.
  const charges = cur !== 'BDT' || !!chUSD || !!chBDT;
  const a = num(amt);
  const draft = {
    amt: a, cur, card, chUSD: showUSD ? num(chUSD) || null : null, chBDT: showBDT ? num(chBDT) || null : null, rate: ebl,
    split, custom: cu ? Object.fromEntries(ps.map((p) => [p, num(custom[p] || '') || 0])) : null,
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
    if (card === 'ebl' && rate.trim() && !ebl) return setErr('Check the EBL bill rate.');
    const e: Entry = {
      id: x.id, what: what.trim(), date: date.slice(0, 16), amt: a, cur, card, chUSD: draft.chUSD, chBDT: draft.chBDT, rate: draft.rate,
      payer, split, custom: draft.custom, note: note.trim(), src: x.src, cat,
    };
    setBusy(true);
    try { localStorage.setItem(`last:${S.book}`, JSON.stringify({ cur, card })); } catch { /* private mode */ }
    const ok = await op([{ t: 'entry.put', e }], isNew ? 'Expense added' : 'Expense saved');
    setBusy(false);
    if (ok) onClose();
  };

  const del = async () => {
    const e = S.entries.find((z) => z.id === x.id);
    onClose();
    if (e) await op([{ t: 'entry.del', id: e.id }], 'Expense deleted', () => op([{ t: 'entry.put', e }], 'Restored'));
  };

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
      <Input label="What for" placeholder={S.meta.kind === 'trip' ? 'Taxi to the hotel' : 'Lunch, groceries, rent'} value={what} onChange={setWhat} maxLength={120} autoFocus={isNew && !fromMail && window.matchMedia('(pointer: fine)').matches} />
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
        <Input label="Amount" inputMode="decimal" placeholder="0" value={amt} onChange={setAmt} />
        <NativeSelect label="Currency" value={cur} onChange={(e) => setCur(e.target.value as Cur)} options={[...new Set([...bookCurs(S), x.cur])].map((c) => ({ label: c, value: c }))} />
      </div>
      {charges && (
        <div className={cx('grid gap-4', card === 'ebl' ? 'grid-cols-2 sm:grid-cols-3' : 'sm:grid-cols-2')}>
          {showUSD && (
            <Input label="USD charged" inputMode="decimal" value={chUSD} onChange={setChUSD}
              hint={fromBal && !chUSD ? (
                <span>Card balance dropped by {fmt(fromBal.usd, 'USD')}. <button type="button" className="font-semibold text-brand-secondary underline" onClick={() => setChUSD(String(fromBal.usd))}>Use it</button></span>
              ) : 'From the EBL alert, optional'} />
          )}
          {card === 'ebl' && (
            <Input label="Bill rate, ৳ per $" inputMode="decimal" placeholder="124.99" value={rate} onChange={setRate} hint="What EBL billed this at" />
          )}
          {showBDT && (
            <Input className={card === 'ebl' ? 'max-sm:col-span-2' : undefined} label="BDT charged" inputMode="decimal" value={chBDT} onChange={setChBDT} placeholder={bdtFromRate ? String(bdtFromRate) : undefined}
              hint={bdtFromRate && !chBDT ? `${fmt(bdtFromRate, 'BDT')} from ${fmt(num(chUSD), 'USD')} × ${ebl}. Type a figure only to override.` : card === 'city' ? 'As shown in the City app, optional' : card === 'ebl' ? (ebl ? 'Or type the USD charged' : 'From your EBL bill, or type the bill rate') : 'Optional'} />
          )}
        </div>
      )}
      <div className={cx('grid gap-4', !solo && 'grid-cols-2')}>
        {!solo && <NativeSelect label="Paid by" value={payer} onChange={(e) => setPayer(e.target.value)} options={people.map((p) => ({ label: youName(p.id), value: p.id }))} />}
        <NativeSelect label="Category" value={cat ?? guessCat(what)} onChange={(e) => setCat(e.target.value as Cat)} options={CAT_OPTIONS} />
      </div>

      {!solo && <fieldset className="flex flex-col gap-3">
        <legend className="mb-1.5 text-sm font-medium text-secondary">Split between</legend>
        <PeopleChips label="Split between" people={people.map((p) => ({ id: p.id, name: p.name, label: youName(p.id) }))} selected={sel} onChange={setSel} />
        <p className="text-xs text-tertiary">
          {split.mode === 'all' ? 'Everyone' : split.mode === 'except' ? `Everyone except ${split.ids.map(pname).join(', ')}` : ps.length ? `Only ${ps.map(youName).join(', ')}` : 'Tap a name to add them'}
        </p>
      </fieldset>}

      {!solo && <fieldset className="flex flex-col gap-3">
        <legend className="mb-1.5 text-sm font-medium text-secondary">How</legend>
        <ChoiceChips label="How" value={cu ? 'cu' : 'eq'} onChange={(v) => setCu(v === 'cu')} options={[{ id: 'eq', label: 'Equal shares' }, { id: 'cu', label: 'Exact amounts' }]} />
        {cu && ps.map((p) => (
          <div key={p} className="grid grid-cols-[minmax(0,1fr)_10rem] items-center gap-3">
            <span className="text-sm font-medium text-secondary">{youName(p)}</span>
            <Input size="sm" inputMode="decimal" placeholder={cur} aria-label={`${pname(p)} amount`} value={custom[p] || ''} onChange={(v) => setCustom((c) => ({ ...c, [p]: v }))} />
          </div>
        ))}
      </fieldset>}

      {preview && !solo && <p className="rounded-lg bg-secondary px-3 py-2 text-sm text-secondary" data-testid="split-preview">{preview}</p>}
      <Input label="Note" hint="Optional" value={note} onChange={setNote} maxLength={300} />
      {!isNew && x.by && (
        <p className="text-xs text-quaternary">
          Added by {x.by === me.username ? 'you' : S.members?.find((m) => m.username === x.by)?.name || x.by}
          {x.editedBy && x.editedBy !== x.by ? `, last changed by ${S.members?.find((m) => m.username === x.editedBy)?.name || x.editedBy}` : ''}
        </p>
      )}
      {err && <p role="alert" className="text-sm text-error-primary">{err}</p>}
    </FormModal>
  );
}
