import { useState } from 'react';
import type { FormEvent } from 'react';
import { BankNote01, Trash01 } from '@untitledui/icons';
import { useApp } from '@/app-context';
import { Button } from '@/components/base/buttons/button';
import { Input } from '@/components/base/input/input';
import { NativeSelect } from '@/components/base/select/select-native';
import { bookCurs, calc, nowLocal, uid } from '@/lib/money';
import type { Cur, Pay } from '@/lib/money';
import { num } from '@/lib/view';
import { FormModal } from './modal-shell';

export function PayModal({ init, withPerson, onClose }: { init?: Pay; withPerson?: string; onClose: () => void }) {
  const { S, D, P, op, youName } = useApp();
  const isNew = !init?.id || !S.pays.some((z) => z.id === init.id);
  const people = S.meta.people;

  // A new payment with a person in mind starts from what is owed between you two.
  const start = (() => {
    if (init) return { from: init.from, to: init.to, amt: String(init.amt) };
    const other = withPerson || people.find((z) => z.id !== P)?.id || P;
    if (!withPerson) return { from: other, to: P, amt: '' };
    const n = calc(S, D).net(P, other);
    if (n > 0) return { from: other, to: P, amt: String(Math.round(n * 100) / 100) };
    return { from: P, to: other, amt: n < 0 ? String(Math.round(-n * 100) / 100) : '' };
  })();

  const [from, setFrom] = useState(start.from);
  const [to, setTo] = useState(start.to);
  const [amt, setAmt] = useState(start.amt);
  const [cur, setCur] = useState<Cur>(init?.cur ?? D);
  const [date, setDate] = useState(init?.date ?? nowLocal());
  const [note, setNote] = useState(init?.note ?? '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const opts = people.map((z) => ({ label: youName(z.id), value: z.id }));

  const save = async (ev: FormEvent) => {
    ev.preventDefault(); if (busy) return;
    const p: Pay = { id: init?.id || uid(), from, to, amt: num(amt), cur, date: date.slice(0, 16), note: note.trim() };
    if (p.from === p.to) return setErr('Pick two different people.');
    if (!(p.amt > 0)) return setErr('Enter the amount.');
    setBusy(true);
    const ok = await op([{ t: 'pay.put', p }], 'Payment saved');
    setBusy(false);
    if (ok) onClose();
  };
  const del = async () => {
    const x = S.pays.find((z) => z.id === init?.id);
    onClose();
    if (x) await op([{ t: 'pay.del', id: x.id }], 'Payment deleted', () => op([{ t: 'pay.put', p: x }], 'Restored'));
  };

  return (
    <FormModal
      title={isNew ? 'Record a payment' : 'Edit payment'}
      description="Money a friend paid you back, or you paid them."
      icon={BankNote01}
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
      <div className="grid gap-4 sm:grid-cols-2">
        <NativeSelect label="Who paid" value={from} onChange={(e) => setFrom(e.target.value)} options={opts} />
        <NativeSelect label="To" value={to} onChange={(e) => setTo(e.target.value)} options={opts} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-4">
        <Input label="Amount" inputMode="decimal" value={amt} onChange={setAmt} autoFocus />
        <NativeSelect label="Currency" value={cur} onChange={(e) => setCur(e.target.value as Cur)} options={[...new Set<Cur>(['BDT', 'USD', ...bookCurs(S), cur])].map((c) => ({ label: c, value: c }))} />
      </div>
      <Input label="Date" type="datetime-local" value={date} onChange={setDate} />
      <Input label="Note" hint="Optional" placeholder="bKash" value={note} onChange={setNote} maxLength={200} />
      {err && <p role="alert" className="text-sm text-error-primary">{err}</p>}
    </FormModal>
  );
}
