import { CreditCard02, Edit03, InfoCircle, Trash01, User01 } from '@untitledui/icons';
import { useApp } from '@/app-context';
import { Avatar } from '@/components/base/avatar/avatar';
import { Button } from '@/components/base/buttons/button';
import { CARD_LABEL, dayLabel, exact, fmt, catOf, initials, isSolo, otherCur, parts, shares, timeLabel, val } from '@/lib/money';
import { CAT } from '@/ui/cat';
import { ConfirmButton } from '@/ui/confirm-button';
import { CARD, Field } from '@/ui/card';
import { CARD_TINT, SoftTag } from '@/ui/soft-tag';
import { cx } from '@/utils/cx';
import { Sheet } from './modal-shell';

const CARD_NAME = { ebl: 'EBL card', city: 'City Amex', cash: 'Cash', other: 'Other card or app' } as const;

/** What one expense is, who paid, and who owes what. Opens on tap; Edit is a separate step. */
export function ExpenseSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { S, D, P, me, op, youName, openEntry, viewPerson } = useApp();
  const e = S.entries.find((x) => x.id === id);
  if (!e) return null;
  const v = val(S, e); const o = otherCur(D);
  const ps = parts(S, e.split);
  const sh = shares(S, e, v[D]); const sh2 = shares(S, e, v[o]);
  const who = (u?: string) => (u === me.username ? 'you' : S.members?.find((m) => m.username === u)?.name || u);
  const solo = isSolo(S);
  const everyone = ps.length === S.meta.people.length && ps.length > 1;
  const edit = () => { onClose(); openEntry(structuredClone(e)); };
  const del = async () => { onClose(); await op([{ t: 'entry.del', id: e.id }], 'Expense deleted', () => op([{ t: 'entry.put', e }], 'Restored')); };
  const charged = e.chBDT ? fmt(e.chBDT, 'BDT') : v.viaRate ? `${fmt(v.BDT, 'BDT')} (${fmt(e.chUSD as number, 'USD')} × ${v.viaRate})` : e.chUSD ? fmt(e.chUSD, 'USD') : e.cur === 'BDT' ? fmt(e.amt, 'BDT') : 'Not typed yet';

  return (
    <Sheet
      label={`Expense: ${e.what}`}
      onClose={onClose}
      header={
        <div className="flex flex-col gap-3" data-testid="expense-sheet">
          <p className="text-sm text-tertiary">Expense · {dayLabel(e.date.slice(0, 10))}, {timeLabel(e.date)}</p>
          <h2 className="text-xl font-semibold text-primary">{e.what}</h2>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-display-xs font-semibold text-primary tabular-nums">{exact(v, D) ? '' : '≈ '}{fmt(v[D], D)}</p>
              <p className="text-sm text-tertiary tabular-nums">{e.cur !== D ? fmt(e.amt, e.cur) + ' · ' : ''}{exact(v, o) ? '' : '≈ '}{fmt(v[o], o)}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <SoftTag color={CARD_TINT[e.card]}>{CARD_LABEL[e.card]}</SoftTag>
              {v.xBDT ? <SoftTag dot color="green">Exact BDT</SoftTag> : <SoftTag dot color="orange">Estimated BDT</SoftTag>}
              <SoftTag color="gray">{CAT[catOf(e)].label}</SoftTag>
              {e.src && <SoftTag color="gray">From bank alert</SoftTag>}
            </div>
          </div>
        </div>
      }
      footer={
        <>
          <ConfirmButton size="md" color="tertiary-destructive" iconLeading={Trash01} onConfirm={del}>Delete</ConfirmButton>
          <span className="flex-1" />
          <Button size="md" color="secondary" onClick={onClose} className="max-sm:hidden">Close</Button>
          <Button size="md" iconLeading={Edit03} onClick={edit}>Edit</Button>
        </>
      }
    >
      <div className={cx(CARD, 'grid grid-cols-2 divide-secondary [&>*:nth-child(odd)]:border-r [&>*:nth-child(odd)]:border-secondary [&>*:nth-child(n+3)]:border-t [&>*:nth-child(n+3)]:border-secondary')}>
        <Field label="Paid by" icon={<User01 className="size-3.5" aria-hidden />}>{youName(e.payer)}</Field>
        <Field label="Paid with" icon={<CreditCard02 className="size-3.5" aria-hidden />}>{CARD_NAME[e.card]}</Field>
        <Field label="Amount">{fmt(e.amt, e.cur)}</Field>
        <Field label="Charged to card">{charged}</Field>
      </div>

      {!v.xBDT && e.card !== 'cash' && (
        <div className="flex items-start gap-3 rounded-xl border border-secondary bg-secondary px-4 py-3">
          <InfoCircle className="mt-0.5 size-4 shrink-0 text-fg-quaternary" aria-hidden />
          <p className="flex-1 text-sm text-secondary">
            This BDT figure uses the rate in Settings. {e.card === 'ebl' ? 'Add the USD charged (with the EBL bill rate) or the BDT charged' : 'Add the BDT charged'} to make it exact.
          </p>
          <Button size="xs" color="secondary" onClick={edit}>Add</Button>
        </div>
      )}

      {!solo && <section className={cx(CARD, 'overflow-hidden')} aria-label="Split">
        <div className="flex items-baseline justify-between gap-3 border-b border-secondary px-4 py-3">
          <p className="text-sm font-semibold text-primary">Split between</p>
          <p className="text-xs text-tertiary">{everyone ? 'Everyone' : `${ps.length} ${ps.length === 1 ? 'person' : 'people'}`} · {e.custom ? 'exact amounts' : 'equal shares'}</p>
        </div>
        <ul className="divide-y divide-secondary">
          {ps.map((p) => (
            <li key={p}>
              <button type="button" onClick={() => viewPerson(p)} className="flex w-full items-center gap-3 px-4 py-3 text-left outline-focus-ring transition duration-100 hover:bg-primary_hover focus-visible:outline-2 focus-visible:-outline-offset-2">
                <Avatar size="sm" initials={initials(S.meta.people.find((x) => x.id === p)?.name || '?')} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-primary">{youName(p)}</span>
                  {p === e.payer && <span className="block text-xs text-tertiary">Paid this</span>}
                </span>
                <span className="text-right tabular-nums">
                  <span className="block text-sm font-semibold text-primary">{fmt(sh[p] || 0, D)}</span>
                  <span className="block text-xs text-tertiary">{fmt(sh2[p] || 0, o)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {P !== e.payer && ps.includes(P) && (
          <p className="border-t border-secondary bg-secondary px-4 py-3 text-sm text-secondary">
            You owe {youName(e.payer)} <b className="font-semibold text-primary tabular-nums">{fmt(sh[P] || 0, D)}</b> for this.
          </p>
        )}
      </section>}

      {e.note && (
        <div>
          <p className="text-sm font-medium text-secondary">Note</p>
          <p className="mt-1 text-sm text-tertiary">{e.note}</p>
        </div>
      )}
      {e.by && (
        <p className="text-xs text-quaternary">
          Added by {who(e.by)}{e.editedBy && e.editedBy !== e.by ? `, last changed by ${who(e.editedBy)}` : ''}
        </p>
      )}
    </Sheet>
  );
}
