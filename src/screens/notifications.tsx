import { useState } from 'react';
import { AlertTriangle, BellRinging01, CheckCircle, CheckDone01, Edit03, Inbox01, Link01, Trash01, XClose } from '@untitledui/icons';
import { useApp } from '@/app-context';
import { EmptyState } from '@/components/application/empty-state/empty-state';
import { ButtonGroup, ButtonGroupItem } from '@/components/base/button-group/button-group';
import { Button } from '@/components/base/buttons/button';
import { Input } from '@/components/base/input/input';
import { eblUsdFromBalance, exact, fmt, isSolo, matchFor, val } from '@/lib/money';
import type { InboxItem } from '@/lib/money';
import { bankName, convLine, draftFrom, type Quick, when } from '@/lib/view';
import { NativeSelect } from '@/components/base/select/select-native';
import { PeopleChips } from '@/ui/chips';
import { ConfirmButton } from '@/ui/confirm-button';
import { CARD } from '@/ui/card';
import { cx } from '@/utils/cx';
import { SoftTag } from '@/ui/soft-tag';

type Filter = 'new' | 'added' | 'ignored';

// Quick edits survive tab switches and background refreshes.
const QUICK = new Map<string, Quick>();

export function Notifications() {
  const { S, isOwner, op, book, openBook } = useApp();
  const [f, setF] = useState<Filter>('new');
  const [, bump] = useState(0);
  const canNotify = typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default';

  const list = S.inbox.filter((i) => i.status === f).sort((a, b) => ((a.date || '') < (b.date || '') ? 1 : -1));
  const counts = { new: 0, added: 0, ignored: 0 } as Record<Filter, number>;
  S.inbox.forEach((i) => { counts[i.status]++; });
  const last = S.importLast;
  const autoName = S.books.find((b) => b.id === S.auto)?.name;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <ButtonGroup size="sm" aria-label="Show" selectedKeys={[f]} disallowEmptySelection onSelectionChange={(k) => { const v = [...k][0]; if (v) setF(v as Filter); }}>
          <ButtonGroupItem id="new">To review{counts.new ? ` (${counts.new})` : ''}</ButtonGroupItem>
          <ButtonGroupItem id="added">Accepted</ButtonGroupItem>
          <ButtonGroupItem id="ignored">Dismissed</ButtonGroupItem>
        </ButtonGroup>
        <span className="text-sm text-tertiary">
          {last
            ? 'Gmail checked ' + new Date(last.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
            : isOwner ? 'Gmail not connected yet: Settings, Connect Gmail' : 'Gmail not connected yet'}
        </span>
        {f === 'ignored' && list.length > 0 && (
          <ConfirmButton size="sm" color="tertiary-destructive" iconLeading={Trash01} className="sm:ml-auto" onConfirm={() => op([{ t: 'inbox.del', ids: list.map((i) => i.id) }], `Deleted ${list.length} for good`)}>
            Delete all dismissed
          </ConfirmButton>
        )}
        {canNotify && f !== 'ignored' && (
          <Button size="sm" color="secondary" iconLeading={BellRinging01} className="sm:ml-auto" onClick={async () => { try { await Notification.requestPermission(); } catch { /* ignore */ } bump((n) => n + 1); }}>
            Alert me in this browser
          </Button>
        )}
      </div>

      {isOwner && (
        <div className={cx(CARD, 'flex flex-col gap-3 px-4 py-3 md:px-5')} data-testid="auto-card">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="min-w-0 flex-1 basis-52">
              <p className="text-sm font-semibold text-primary">New card purchases</p>
              <p className="text-sm text-tertiary">{autoName ? 'Added by themselves once the bank confirms them. OTPs, bill payments and reversed charges are left out.' : 'Each one waits here until you accept it.'}</p>
            </div>
            <NativeSelect aria-label="Add new purchases to" size="sm" className="w-full sm:w-56" value={S.auto || ''}
              onChange={(e) => { const to = e.target.value; op([{ t: 'auto.set', bid: to }], to ? `New purchases go to ${S.books.find((b) => b.id === to)?.name}` : 'New purchases wait for you'); }}
              options={[...S.books.map((b) => ({ label: `Add to ${b.name}`, value: b.id })), { label: 'Ask me first', value: '' }]} />
          </div>
          {last && (last.v || 1) < 2 && (
            <p className="flex items-start gap-2 rounded-lg bg-utility-yellow-50 px-3 py-2.5 text-sm text-utility-yellow-700" data-testid="old-script">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span className="min-w-0">Your Gmail script is an older one that does not send City Bank reversals. <a href="#setup" className="font-semibold underline">Open Settings</a>, make a new script key and paste the new script over the old one.</span>
            </p>
          )}
        </div>
      )}

      {f === 'new' && list.length > 0 && S.books.length > 1 && (
        <div className={cx(CARD, 'flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:px-5')}>
          <p className="min-w-0 flex-1 basis-52 text-sm text-secondary">Charges you accept below are saved in this book.</p>
          <NativeSelect aria-label="Save accepted charges in" size="sm" className="w-full sm:w-56" value={book} onChange={(e) => openBook(e.target.value)} options={S.books.map((b) => ({ label: b.name, value: b.id }))} />
        </div>
      )}

      {!list.length ? (
        <EmptyState size="sm" className="py-12">
          <EmptyState.Header pattern="circle">
            <EmptyState.FeaturedIcon icon={f === 'new' ? CheckDone01 : Inbox01} color={f === 'new' ? 'success' : 'gray'} theme={f === 'new' ? 'light' : 'modern'} />
          </EmptyState.Header>
          <EmptyState.Content>
            <EmptyState.Title>{f === 'new' ? 'All caught up' : 'Nothing here'}</EmptyState.Title>
            {f === 'new' && (
              <EmptyState.Description>{autoName ? `New purchases go straight into ${autoName}. Cash withdrawals and anything unclear wait here.` : 'New EBL and City Bank charges appear here within about 10 minutes of the bank email.'}</EmptyState.Description>
            )}
          </EmptyState.Content>
        </EmptyState>
      ) : f === 'new' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {list.map((it) => <ReviewCard key={it.id} it={it} onChange={() => bump((n) => n + 1)} />)}
        </div>
      ) : (
        <ul className={cx(CARD, 'divide-y divide-secondary overflow-hidden')}>
          {list.map((it) => <DoneRow key={it.id} it={it} />)}
        </ul>
      )}
    </div>
  );
}

function ReviewCard({ it, onChange }: { it: InboxItem; onChange: () => void }) {
  const { S, D, op, openEntry, youName, pname } = useApp();
  const [busy, setBusy] = useState(false);
  // Who is left out belongs to the book: the people differ from one to the next.
  const qk = `${S.book}:${it.id}`;
  const q = QUICK.get(qk) ?? { what: it.merchant, off: [] };
  const set = (n: Quick) => { QUICK.set(qk, n); onChange(); };
  const m = matchFor(S, it);
  const fromBal = eblUsdFromBalance(S).get(it.id);
  const usd = fromBal?.usd;
  const ebl = S.meta.rates.eblBdt;
  const cv = val(S, { amt: it.amt, cur: it.cur, chUSD: it.bank === 'ebl' ? (it.cur === 'USD' ? it.amt : usd ?? null) : null, chBDT: it.bank === 'city' && it.cur === 'BDT' ? it.amt : null, card: it.bank === 'city' ? 'city' : 'ebl' });
  const inSplit = S.meta.people.filter((p) => !q.off.includes(p.id));
  const fresh = Date.now() - (it.found || 0) < 36e5;

  const accept = async () => {
    if (!inSplit.length) return;
    const e = draftFrom(it, q, usd, S.meta.people.map((p) => p.id), S.meta.rates.eblBdt); setBusy(true);
    const ok = await op([{ t: 'entry.put', e }], `Saved “${e.what}”${S.books.length > 1 ? ` in ${S.meta.trip.name}` : ''}`, () => op([{ t: 'entry.del', id: e.id }], 'Moved back to review'));
    setBusy(false);
    if (ok) QUICK.delete(qk);
  };

  return (
    <article aria-label={`Card charge ${it.merchant}`} data-testid={`note-${it.id}`} className={cx(CARD, 'flex min-w-0 flex-col gap-4 overflow-hidden p-4 md:p-5')}>
      <div className="flex flex-wrap items-center gap-2">
        <SoftTag color="orange" dot>To review</SoftTag>
        <SoftTag color={it.bank === 'city' ? 'purple' : 'blue'}>{bankName(it)}</SoftTag>
        {fresh && <SoftTag color="green">New</SoftTag>}
      </div>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-md font-semibold break-words text-primary">{it.merchant}</p>
          <p className="text-sm text-tertiary">{when(it)}</p>
          {it.avail ? <p className="text-xs text-quaternary">USD {it.avail} left on card</p> : null}
          {usd && fromBal && (
            <p className="mt-1.5 text-sm text-secondary" data-testid="usd-from-balance">
              <b className="font-semibold text-primary">{fmt(usd, 'USD')}</b> charged
              <span className="text-tertiary"> (card balance {fromBal.before.toFixed(2)} to {fromBal.after.toFixed(2)})</span>
              {ebl ? <span className="text-tertiary">, so <b className="font-semibold text-primary">{fmt(val(S, { amt: it.amt, cur: it.cur, chUSD: usd, chBDT: null, card: 'ebl' }).BDT, 'BDT')}</b> at ৳{ebl}</span> : null}
            </p>
          )}
        </div>
        <div className="shrink-0 text-right tabular-nums">
          <p className="text-lg font-semibold text-primary">{fmt(it.amt, it.cur)}</p>
          <p className="text-xs text-tertiary">{convLine(S, it, D)}</p>
        </div>
      </div>

      <Input
        label="What for"
        value={q.what}
        maxLength={120}
        onChange={(v) => set({ ...q, what: v })}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); accept(); } }}
      />

      {!isSolo(S) && <div className="flex flex-col gap-2">
        <p className="text-sm font-medium text-secondary">Who shares it</p>
        <PeopleChips
          label="Who shares it"
          people={S.meta.people.map((p) => ({ id: p.id, name: p.name, label: youName(p.id) }))}
          selected={inSplit.map((p) => p.id)}
          onChange={(on) => set({ ...q, off: S.meta.people.filter((p) => !on.includes(p.id)).map((p) => p.id) })}
        />
        <p className="text-sm text-tertiary">
          {inSplit.length
            ? <>{q.off.length ? 'Everyone except ' + q.off.map(pname).join(', ') : 'Everyone'}, {exact(cv, D) ? '' : '≈ '}{fmt(cv[D] / inSplit.length, D)} each. Paid by {youName('me')}.</>
            : <span className="text-error-primary">Pick at least one person</span>}
        </p>
      </div>}

      {it.kind === 'otp' && (
        <p className="rounded-lg bg-utility-yellow-50 px-3 py-2.5 text-sm text-utility-yellow-700">Only an OTP email came for this one, so it may not have gone through. Check the card statement before you accept it.</p>
      )}
      {it.tx === 'cash' && <p className="text-sm text-tertiary">Cash withdrawal. Accept it only if you don't write down what the cash was spent on.</p>}

      {m && (
        <div className="flex flex-col items-start gap-2 rounded-lg bg-utility-yellow-50 px-3 py-2.5 text-sm text-utility-yellow-700">
          <p className="min-w-0 break-words">You may have typed this already as “{m.what}”.</p>
          <Button size="xs" color="secondary" iconLeading={Link01} onClick={() => op([{ t: 'entry.put', e: { ...m, src: it.id, chUSD: m.chUSD || usd || null } }], `Linked to “${m.what}”`)}>
            It's the same, link them
          </Button>
        </div>
      )}

      <div className="-mx-4 -mb-4 flex items-center gap-1 border-t border-secondary px-3 py-3 md:-mx-5 md:-mb-5 md:px-4">
        <Button size="sm" color="tertiary" iconLeading={XClose} aria-label="Dismiss" onClick={() => op([{ t: 'inbox.set', id: it.id, status: 'ignored' }], 'Dismissed', () => op([{ t: 'inbox.set', id: it.id, status: 'new' }]))} />
        <ConfirmButton size="sm" color="tertiary-destructive" iconLeading={Trash01} aria-label="Delete for good" armedLabel="Delete?" onConfirm={() => op([{ t: 'inbox.del', id: it.id }], 'Deleted for good')} />
        <span className="flex-1" />
        <Button size="sm" color="secondary" iconLeading={Edit03} onClick={() => openEntry(draftFrom(it, q, usd, S.meta.people.map((p) => p.id), S.meta.rates.eblBdt), true)}>Edit</Button>
        <Button size="sm" iconLeading={CheckCircle} isDisabled={!inSplit.length} isLoading={busy} onClick={accept}>Accept</Button>
      </div>
    </article>
  );
}

function DoneRow({ it }: { it: InboxItem }) {
  const { S, D, op, viewEntry, openBook, book } = useApp();
  // Accepted into another book: say which, and offer to open it.
  const other = it.status === 'added' && (it.bid || 'main') !== book ? S.books.find((b) => b.id === (it.bid || 'main')) : undefined;
  const linked = it.eid ? S.entries.find((e) => e.id === it.eid) : undefined;
  const why = it.rev ? (it.status === 'added' ? 'Reversed by the bank. This expense is still in the book, so remove it if it should not count.' : 'Reversed by the bank, so it is not counted')
    : it.tx === 'reversal' ? 'Notice of a reversed charge' : it.tx === 'payment' ? 'Card bill payment, not spending' : it.tx === 'failed' ? 'Did not go through'
      : it.kind === 'otp' && !it.dupOf && it.status === 'ignored' ? 'Only an OTP, no purchase' : '';
  const dup = it.dupOf ? S.inbox.find((o) => o.id === it.dupOf) : undefined;
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-3 px-4 py-3.5">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-primary">
          <span className="min-w-0 break-words">{it.merchant}</span>
          {it.status === 'ignored' ? <SoftTag dot color="gray">Dismissed</SoftTag> : <SoftTag dot color="green">Accepted</SoftTag>}
        </p>
        <p className="text-sm text-tertiary">{bankName(it)}, {when(it)}</p>
        {linked && <p className="text-sm text-tertiary">Saved as “{linked.what}”</p>}
        {other && <p className="text-sm text-tertiary">Saved in {other.name}</p>}
        {why && <p className={cx('text-sm', it.rev && it.status === 'added' ? 'text-error-primary' : 'text-tertiary')}>{why}</p>}
        {dup && <p className="text-sm text-tertiary">Dismissed by itself: same charge as the other EBL email</p>}
      </div>
      <div className="shrink-0 text-right tabular-nums">
        <p className="text-sm font-semibold text-primary">{fmt(it.amt, it.cur)}</p>
        <p className="text-xs text-tertiary">{convLine(S, it, D)}</p>
      </div>
      {it.status === 'ignored' ? (
        <span className="flex w-full flex-wrap items-center justify-end gap-2">
          <ConfirmButton size="sm" color="tertiary-destructive" iconLeading={Trash01} armedLabel="Delete?" onConfirm={() => op([{ t: 'inbox.del', id: it.id }], 'Deleted for good')}>Delete</ConfirmButton>
          {!it.rev && it.tx !== 'reversal' && <Button size="sm" color="secondary" onClick={() => op([{ t: 'inbox.set', id: it.id, status: 'new' }], 'Moved back to review')}>Back to review</Button>}
        </span>
      ) : linked ? (
        <span className="flex w-full justify-end"><Button size="sm" color="secondary" onClick={() => viewEntry(linked.id)}>Open expense</Button></span>
      ) : other ? (
        <span className="flex w-full justify-end"><Button size="sm" color="secondary" onClick={() => openBook(other.id)}>Open {other.name}</Button></span>
      ) : null}
    </li>
  );
}
