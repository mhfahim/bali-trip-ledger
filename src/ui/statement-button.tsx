import { useEffect, useMemo, useState } from 'react';
import { Bank, Download01, File06, Share07 } from '@untitledui/icons';
import type { FormEvent } from 'react';
import { toast } from 'sonner';
import { useApp } from '@/app-context';
import { Button } from '@/components/base/buttons/button';
import { TextArea } from '@/components/base/textarea/textarea';
import { statement } from '@/lib/statement';
import { FormModal } from '@/screens/modal-shell';

const fileName = (trip: string, who: string) => `${trip} statement - ${who}.pdf`.replace(/[\\/:*?"<>|]+/g, '-');

/** Make a person's BDT statement, then share it (phone) or download it. Two taps, so the share sheet always opens. */
export function StatementButton({ other, size = 'md', full }: { other: string; size?: 'sm' | 'md'; full?: boolean }) {
  const { S, P, isOwner, op } = useApp();
  const [asking, setAsking] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const trip = S.meta.trip.name || 'Trip';
  // Any change to what this statement says means the PDF must be made again.
  const key = useMemo(() => JSON.stringify([statement(S, P, other), S.meta.payTo, trip]), [S, P, other, trip]);
  useEffect(() => { setFile(null); }, [key]);
  // Warm up the PDF code and fonts so making it is quick.
  useEffect(() => { import('@/lib/statement-pdf'); }, []);

  // Statements tell friends where to pay the owner: no PDF without the owner's bank details.
  const payTo = isOwner || P === 'me' ? S.meta.payTo : undefined;
  const make = async (details = payTo) => {
    if ((isOwner || P === 'me') && !details?.trim()) { setAsking(true); return; }
    setBusy(true);
    try {
      const { statementPdf } = await import('@/lib/statement-pdf');
      const st = statement(S, P, other);
      const blob = await statementPdf(st, { trip, payTo: details });
      setFile(new File([blob], fileName(trip, st.otherName), { type: 'application/pdf' }));
    } catch (e) {
      toast.error((e as Error).message || 'Could not make the PDF');
    } finally { setBusy(false); }
  };
  const save = () => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const a = document.createElement('a'); a.href = url; a.download = file.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  const share = async () => {
    if (!file) return;
    try { await navigator.share({ files: [file], title: file.name }); } catch (e) {
      if ((e as Error).name !== 'AbortError') save();
    }
  };
  const canShare = !!file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] }) && window.matchMedia('(pointer: coarse)').matches;

  if (!file) {
    return (
      <>
        <Button size={size} color="secondary" iconLeading={File06} isLoading={busy} onClick={() => make()} className={full ? 'w-full' : undefined}>Make PDF</Button>
        {asking && <PayToModal onClose={() => setAsking(false)} onSaved={(d) => { setAsking(false); make(d); }} save={(d) => op([{ t: 'meta.put', m: { payTo: d } }], 'Bank details saved')} />}
      </>
    );
  }
  return (
    <span className={full ? 'flex w-full gap-2' : 'inline-flex gap-2'}>
      {canShare && <Button size={size} iconLeading={Share07} onClick={share} className={full ? 'flex-1' : undefined}>Share</Button>}
      <Button size={size} color={canShare ? 'secondary' : 'primary'} iconLeading={Download01} onClick={save} className={full ? 'flex-1' : undefined}>Download</Button>
    </span>
  );
}

const TEMPLATE = 'Bank Name: \nAccount Name: \nAccount Number: \nBranch District: \nBranch Name: \nRouting Number: ';

/** Asked once: where friends send the money. Saved in the trip, printed on every statement. */
function PayToModal({ onClose, onSaved, save }: { onClose: () => void; onSaved: (d: string) => void; save: (d: string) => Promise<boolean> }) {
  const [v, setV] = useState(TEMPLATE);
  const [busy, setBusy] = useState(false);
  const filled = v.split('\n').filter((l) => { const i = l.indexOf(':'); return (i < 0 ? l : l.slice(i + 1)).trim(); }).length;
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (!filled || busy) return;
    const d = v.split('\n').filter((l) => { const i = l.indexOf(':'); return (i < 0 ? l : l.slice(i + 1)).trim(); }).join('\n');
    setBusy(true); const ok = await save(d); setBusy(false);
    if (ok) onSaved(d);
  };
  return (
    <FormModal title="Where should they pay you?" description="Your bank details go on every statement. You only do this once; change them later in Trip setup." icon={Bank} onClose={onClose} onSubmit={submit}
      footer={<><span className="flex-1" /><Button color="secondary" size="md" onClick={onClose}>Cancel</Button><Button type="submit" size="md" isLoading={busy} isDisabled={!filled}>Save and make PDF</Button></>}>
      <TextArea label="Bank details" aria-label="Bank details" rows={7} value={v} onChange={setV} textAreaClassName="font-mono text-sm" hint="Type after each colon. Lines left empty are skipped." />
    </FormModal>
  );
}
