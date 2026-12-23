import { useState } from 'react';
import type { FormEvent } from 'react';
import { BookOpen01 } from '@untitledui/icons';
import { Button } from '@/components/base/buttons/button';
import { Input } from '@/components/base/input/input';
import { NativeSelect } from '@/components/base/select/select-native';
import { CURRENCIES, CURS } from '../../lib/currency.js';
import type { Cur, Kind } from '@/lib/money';
import { ChoiceChips } from '@/ui/chips';
import { KIND } from '@/ui/book-switcher';
import { FormModal } from './modal-shell';

export const curOptions = (cs: Cur[]) => cs.map((c) => ({ label: `${c}, ${CURRENCIES[c].name}`, value: c }));

export function BookModal({ onClose, onCreate }: { onClose: () => void; onCreate: (b: { name: string; kind: Kind; cur: Cur }) => Promise<boolean> }) {
  const [kind, setKind] = useState<Kind>('trip');
  const [name, setName] = useState('');
  const [cur, setCur] = useState<Cur>('BDT');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault(); if (busy) return;
    if (!name.trim()) return setErr('Give it a name.');
    setBusy(true); const ok = await onCreate({ name: name.trim(), kind, cur }); setBusy(false);
    if (ok) onClose();
  };
  return (
    <FormModal title="New book" description="A separate place for one kind of spending, with its own people and rates." icon={BookOpen01} onClose={onClose} onSubmit={save}
      footer={<><span className="flex-1" /><Button color="secondary" size="md" onClick={onClose}>Cancel</Button><Button type="submit" size="md" isLoading={busy}>Create book</Button></>}>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium text-secondary">What is it for?</p>
        <ChoiceChips<Kind> label="What is it for?" value={kind} onChange={setKind} options={(Object.keys(KIND) as Kind[]).map((k) => ({ id: k, label: KIND[k].label }))} />
        <p className="text-sm text-tertiary">{KIND[kind].hint}</p>
      </div>
      <Input label="Name" placeholder={KIND[kind].name} value={name} onChange={setName} maxLength={60} />
      <NativeSelect label={kind === 'trip' ? 'Currency you will spend there' : 'Main currency'} value={cur} onChange={(e) => setCur(e.target.value as Cur)} options={curOptions(CURS)} hint="You can add more currencies in Settings." />
      <p className="text-sm text-tertiary">Only you can see it until you invite someone.</p>
      {err && <p role="alert" className="text-sm text-error-primary">{err}</p>}
    </FormModal>
  );
}
