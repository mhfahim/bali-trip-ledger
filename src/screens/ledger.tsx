import { useState } from 'react';
import type { KeyboardEvent, MouseEvent } from 'react';
import { ArrowRight, BankNote01, Check, CreditCard02, Edit03, Plus, Receipt, SearchLg, SwitchHorizontal01, XClose } from '@untitledui/icons';
import { useApp } from '@/app-context';
import { EmptyState } from '@/components/application/empty-state/empty-state';
import { Avatar } from '@/components/base/avatar/avatar';
import { Button } from '@/components/base/buttons/button';
import { Input } from '@/components/base/input/input';
import { NativeSelect } from '@/components/base/select/select-native';
import { CARD_LABEL, catOf, conv, isSolo, dayLabel, eblUsdFromBalance, exact, fmt, initials, otherCur, parts, shares, timeLabel, val } from '@/lib/money';
import type { Cat, Entry, Pay } from '@/lib/money';
import { CATS } from '../../lib/cats.js';
import { CAT, CatIcon } from '@/ui/cat';
import { monthLabel } from './overview';
import { num } from '@/lib/view';
import { CARD_TINT, SoftTag } from '@/ui/soft-tag';
import { CARD } from '@/ui/card';
import { cx } from '@/utils/cx';
import { FixBdt } from './fix-bdt';

type Item = { k: 'e'; d: string; e: Entry } | { k: 'p'; d: string; p: Pay };

// Desktop columns: time, what, paid by, split, card, amount, BDT charged.
const COLS = 'md:grid md:grid-cols-[4.5rem_minmax(0,2.4fr)_minmax(0,1fr)_minmax(0,1.3fr)_5.5rem_7.5rem_9rem] md:items-center md:gap-x-3';

// On your own there is no payer or split to show, so the category takes their place.
const SOLO_COLS = 'md:grid md:grid-cols-[4.5rem_minmax(0,2.4fr)_minmax(0,1.3fr)_5.5rem_7.5rem_9rem] md:items-center md:gap-x-3';

export function Ledger({ pf: pfIn, setPf, cf, setCf, month }: { pf: string; setPf: (v: string) => void; cf: Cat | ''; setCf: (c: Cat | '') => void; month: string }) {
  const { S, D, pname, youName, openEntry, op, isOwner } = useApp();
  const [q, setQ] = useState('');
  const solo = isSolo(S);
  const pf = S.meta.people.some((p) => p.id === pfIn) ? pfIn : '';

  const needle = q.trim().toLowerCase();
  const all: Item[] = [...S.entries.map((e) => ({ k: 'e' as const, d: e.date, e })), ...S.pays.map((p) => ({ k: 'p' as const, d: p.date, p }))]
    .sort((a, b) => (a.d < b.d ? 1 : -1));
  const list = all.filter((it) => {
    // A daily book shows the month picked above. A search looks through every month.
    if (month && !needle && !it.d.startsWith(month)) return false;
    if (cf && (it.k !== 'e' || catOf(it.e) !== cf)) return false;
    if (it.k === 'e') {
      if (pf && !parts(S, it.e.split).includes(pf) && it.e.payer !== pf) return false;
      return !needle || `${it.e.what} ${it.e.note} ${pname(it.e.payer)}`.toLowerCase().includes(needle);
    }
    if (pf && it.p.from !== pf && it.p.to !== pf) return false;
    return !needle || `payment ${pname(it.p.from)} ${pname(it.p.to)} ${it.p.note}`.toLowerCase().includes(needle);
  });

  const days: { key: string; total: number; items: Item[] }[] = [];
  for (const it of list) {
    const key = it.d.slice(0, 10);
    let g = days[days.length - 1];
    if (!g || g.key !== key) { g = { key, total: 0, items: [] }; days.push(g); }
    g.items.push(it);
    if (it.k === 'e') { const v = val(S, it.e)[D]; g.total += pf ? shares(S, it.e, v)[pf] || 0 : v; }
  }
  const [fixing, setFixing] = useState(false);
  const missing = S.entries.filter((e) => !val(S, e).xBDT).length;
  // Saved EBL expenses whose exact USD can be read off the card balance.
  const fromBal = eblUsdFromBalance(S);
  const fillable = S.entries.filter((e) => e.card === 'ebl' && !e.chUSD && e.src && fromBal.has(e.src));
  const fill = () => {
    const batch = fillable.slice(0, 50); // the server takes 50 changes at a time
    return op(
      batch.map((e) => ({ t: 'entry.put', e: { ...e, chUSD: fromBal.get(e.src as string)!.usd } })),
      `Exact USD added to ${batch.length} EBL ${batch.length === 1 ? 'expense' : 'expenses'}`,
      () => op(batch.map((e) => ({ t: 'entry.put', e })), 'Undone'),
    );
  };

  return (
    <div className="flex flex-col gap-5" id="ledger-top">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input className="sm:max-w-sm" size="sm" icon={SearchLg} placeholder={solo ? 'Search expenses' : 'Search expenses or people'} aria-label="Search expenses" value={q} onChange={setQ} type="search" />
        {(solo || cf || month) && (
          <NativeSelect
            aria-label="Show one category" size="sm" className="sm:w-48" value={cf} onChange={(e) => setCf(e.target.value as Cat | '')}
            options={[{ label: 'All categories', value: '' }, ...CATS.map((c) => ({ label: CAT[c].label, value: c }))]}
          />
        )}
        {!solo && <NativeSelect
          aria-label="Show one person"
          size="sm"
          className="sm:w-52"
          value={pf}
          onChange={(e) => setPf(e.target.value)}
          options={[{ label: 'Everyone', value: '' }, ...S.meta.people.map((p) => ({ label: `Only ${youName(p.id)}`, value: p.id }))]}
        />}
        <span className="flex flex-wrap items-center gap-3 sm:ml-auto">
          {isOwner && fillable.length > 0 && (
            <Button size="sm" color="secondary" onClick={fill}>Fill exact USD from EBL alerts ({fillable.length})</Button>
          )}
          {missing > 0 && <span className="text-sm text-tertiary">{missing} without an exact BDT yet</span>}
          {isOwner && S.entries.some((e) => e.card === 'ebl' || e.card === 'city') && (
            <Button size="sm" color="secondary" iconLeading={CreditCard02} onClick={() => setFixing(true)}>Fix BDT amounts</Button>
          )}
        </span>
        {fixing && <FixBdt onClose={() => setFixing(false)} />}
      </div>

      {!list.length ? (
        <EmptyState size="sm" className="py-12">
          <EmptyState.Header pattern="circle">
            <EmptyState.FeaturedIcon icon={S.entries.length ? SearchLg : Receipt} color="gray" theme="modern" />
          </EmptyState.Header>
          <EmptyState.Content>
            <EmptyState.Title>{!S.entries.length ? 'No expenses yet' : month && !needle && !cf && !pf ? `Nothing in ${monthLabel(month)} yet` : 'Nothing matches'}</EmptyState.Title>
            <EmptyState.Description>{!S.entries.length ? (solo ? 'Add the first one, or accept a card alert.' : 'Add what you paid. Friends add what they paid from their own login.') : month && !needle && !cf && !pf ? 'Add an expense, or look at another month above.' : 'Try another word or clear the filters.'}</EmptyState.Description>
          </EmptyState.Content>
          {!S.entries.length && (
            <EmptyState.Footer><Button size="md" iconLeading={Plus} onClick={() => openEntry()}>Add expense</Button></EmptyState.Footer>
          )}
        </EmptyState>
      ) : (
        <>
        <div className={cx(CARD, 'overflow-hidden max-md:hidden')}>
          <div className={cx('hidden border-b border-secondary px-4 py-2.5 text-xs font-medium text-tertiary', solo ? SOLO_COLS : COLS)} aria-hidden>
            <span>Time</span><span>What for</span>{solo ? <span>Category</span> : <><span>Paid by</span><span>Split between</span></>}<span>Paid with</span>
            <span className="text-right">{pf ? `${youName(pf)}'s share` : `Amount (${D})`}</span><span className="text-right">BDT charged</span>
          </div>
          {days.map((g) => (
            <section key={g.key} aria-label={dayLabel(g.key)}>
              <h3 className="flex items-baseline justify-between border-b border-secondary bg-secondary px-4 py-2 text-xs font-semibold text-secondary">
                <span>{dayLabel(g.key)}</span>
                <span className="font-medium text-tertiary tabular-nums">{fmt(g.total, D)}{pf ? ` for ${youName(pf)}` : ''}</span>
              </h3>
              <ul className="divide-y divide-secondary border-b border-secondary last:border-b-0">
                {g.items.map((it) => (it.k === 'e' ? <EntryRow key={it.e.id} e={it.e} pf={pf} /> : <PayRow key={it.p.id} p={it.p} />))}
              </ul>
            </section>
          ))}
        </div>
        <div className="flex flex-col gap-6 md:hidden">
          {days.map((g) => (
            <section key={g.key} aria-label={dayLabel(g.key)} className="flex flex-col gap-3">
              <h3 className="flex items-center gap-3 text-sm font-semibold text-secondary">
                <span>{dayLabel(g.key)}</span>
                <span aria-hidden className="h-px flex-1 bg-border-secondary" />
                <span className="font-medium text-tertiary tabular-nums">{fmt(g.total, D)}{pf ? ` for ${youName(pf)}` : ''}</span>
              </h3>
              <ul className="flex flex-col gap-3">
                {g.items.map((it) => (it.k === 'e' ? <EntryCard key={it.e.id} e={it.e} pf={pf} /> : <PayCard key={it.p.id} p={it.p} />))}
              </ul>
            </section>
          ))}
        </div>
        </>
      )}
    </div>
  );
}

function People({ ids }: { ids: string[] }) {
  const { S, youName } = useApp();
  const everyone = ids.length === S.meta.people.length && ids.length > 1;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="flex -space-x-1.5">
        {ids.slice(0, 4).map((id) => <Avatar key={id} size="xs" initials={initials(S.meta.people.find((p) => p.id === id)?.name || '?')} className="ring-2 ring-bg-primary" />)}
      </span>
      <span className="truncate text-sm text-secondary">{everyone ? 'Everyone' : ids.map(youName).join(', ')}</span>
    </span>
  );
}

function Payer({ id }: { id: string }) {
  const { S, youName } = useApp();
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Avatar size="xs" initials={initials(S.meta.people.find((p) => p.id === id)?.name || '?')} />
      <span className="truncate text-sm text-secondary">{youName(id)}</span>
    </span>
  );
}

function EntryRow({ e, pf }: { e: Entry; pf: string }) {
  const { S, D, me, viewEntry, youName } = useApp();
  const solo = isSolo(S);
  const v = val(S, e); const amt = v[D]; const o = otherCur(D);
  const shown = pf ? shares(S, e, amt)[pf] || 0 : amt;
  const sub = pf ? `of ${fmt(amt, D)}` : e.cur !== D ? fmt(e.amt, e.cur) : fmt(v[o], o);
  const ps = parts(S, e.split);
  const adder = e.by && e.by !== me.username ? S.members?.find((m) => m.username === e.by)?.name : null;
  const open = () => viewEntry(e.id);
  const note = [e.custom ? 'exact amounts' : '', e.note, adder ? `added by ${adder}` : ''].filter(Boolean).join(' · ');

  return (
    <li data-testid={`e-${e.id}`} onClick={open} className={cx('cursor-pointer px-4 py-3 transition duration-100 hover:bg-primary_hover', solo ? SOLO_COLS : COLS)}>
      <span className="hidden text-sm text-tertiary tabular-nums md:block">{timeLabel(e.date)}</span>
      <span className="flex min-w-0 items-start justify-between gap-3 md:block">
        <span className="min-w-0">
          <button type="button" onClick={(ev) => { ev.stopPropagation(); open(); }} className="block max-w-full truncate text-left text-sm font-medium text-primary outline-focus-ring focus-visible:outline-2">{e.what}</button>
          {note && <span className="block truncate text-xs text-tertiary">{note}</span>}
          <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-tertiary md:hidden">
            <span className="tabular-nums">{timeLabel(e.date)}</span>
            <SoftTag color={CARD_TINT[e.card]}>{CARD_LABEL[e.card]}</SoftTag>
            <span>paid by {youName(e.payer)}</span>
            <span>· {ps.length === S.meta.people.length && ps.length > 1 ? 'everyone' : `${ps.length} ${ps.length === 1 ? 'person' : 'people'}`}</span>
          </span>
        </span>
        <span className="shrink-0 text-right md:hidden">
          <span className="block text-sm font-semibold text-primary tabular-nums">{exact(v, D) ? '' : '≈ '}{fmt(shown, D)}</span>
          <span className="block text-xs text-tertiary tabular-nums">{sub}</span>
        </span>
      </span>
      {solo ? (
        <span className="hidden min-w-0 items-center gap-2 text-sm text-secondary md:flex"><CatIcon cat={catOf(e)} className="size-4 shrink-0 text-fg-quaternary" /><span className="truncate">{CAT[catOf(e)].label}</span></span>
      ) : (
        <>
          <span className="hidden md:block"><Payer id={e.payer} /></span>
          <span className="hidden md:block"><People ids={ps} /></span>
        </>
      )}
      <span className="hidden md:block"><SoftTag color={CARD_TINT[e.card]}>{CARD_LABEL[e.card]}</SoftTag></span>
      <span className="hidden text-right md:block">
        <span className="block text-sm font-semibold text-primary tabular-nums">{exact(v, D) ? '' : '≈ '}{fmt(shown, D)}</span>
        <span className="block text-xs text-tertiary tabular-nums">{sub}</span>
      </span>
      <span className={cx('mt-2 flex justify-end md:mt-0', ((e.cur === 'BDT' && !e.chBDT) || (D === 'BDT' && e.chBDT)) && 'max-md:hidden')} onClick={(ev: MouseEvent) => ev.stopPropagation()}>
        <BdtCell e={e} />
      </span>
    </li>
  );
}

/** Type the BDT that actually left the account, right in the ledger. */
function BdtCell({ e }: { e: Entry }) {
  const { S, op } = useApp();
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState('');
  const [busy, setBusy] = useState(false);
  const est = val(S, e).BDT;

  if (e.cur === 'BDT' && !e.chBDT) return <span className="text-sm text-tertiary tabular-nums">{fmt(e.amt, 'BDT')}</span>;

  const save = async () => {
    const n = v.trim() === '' ? null : num(v);
    if (n !== null && !(n > 0)) return;
    setBusy(true);
    const ok = await op([{ t: 'entry.put', e: { ...e, chBDT: n } }], n ? `${e.what}: ${fmt(n, 'BDT')} saved` : 'BDT charge removed');
    setBusy(false);
    if (ok) setEditing(false);
  };
  const key = (ev: KeyboardEvent) => {
    if (ev.key === 'Enter') { ev.preventDefault(); save(); }
    if (ev.key === 'Escape') { ev.preventDefault(); setEditing(false); }
  };

  if (editing) {
    return (
      <span className="flex items-center gap-1">
        <Input size="sm" aria-label={`BDT charged for ${e.what}`} inputMode="decimal" placeholder={String(Math.round(est))} value={v} onChange={setV} onKeyDown={key} autoFocus wrapperClassName="w-24" />
        <Button size="xs" color="secondary" iconLeading={Check} aria-label="Save BDT" isLoading={busy} onClick={save} />
        <Button size="xs" color="tertiary" iconLeading={XClose} aria-label="Cancel" onClick={() => setEditing(false)} />
      </span>
    );
  }
  const viaRate = !e.chBDT ? val(S, e).viaRate : undefined;
  if (viaRate) {
    return (
      <button type="button" onClick={() => { setV(''); setEditing(true); }} className="flex flex-col items-end rounded-md px-1.5 py-0.5 text-right outline-focus-ring hover:bg-primary_hover focus-visible:outline-2" aria-label={`Change BDT charged for ${e.what}`}>
        <span className="text-sm font-medium text-primary tabular-nums">{fmt(est, 'BDT')}</span>
        <span className="text-xs text-tertiary tabular-nums">{fmt(e.chUSD as number, 'USD')} × {viaRate}</span>
      </button>
    );
  }
  if (e.chBDT) {
    return (
      <button type="button" onClick={() => { setV(String(e.chBDT)); setEditing(true); }} className="group flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-sm font-medium text-primary tabular-nums outline-focus-ring hover:bg-primary_hover focus-visible:outline-2" aria-label={`Change BDT charged for ${e.what}`}>
        {fmt(e.chBDT, 'BDT')}
        <Edit03 className="size-3.5 text-fg-quaternary opacity-0 transition group-hover:opacity-100" aria-hidden />
      </button>
    );
  }
  return (
    <button type="button" onClick={() => { setV(''); setEditing(true); }} className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-sm text-tertiary outline-focus-ring hover:bg-primary_hover hover:text-secondary focus-visible:outline-2" aria-label={`Add BDT charged for ${e.what}`}>
      <Plus className="size-3.5" aria-hidden /> Add BDT
    </button>
  );
}

function PayRow({ p }: { p: Pay }) {
  const { S, D, P, pname, youName, openPay } = useApp();
  return (
    <li data-testid={`p-${p.id}`} onClick={() => openPay({ ...p })} className={cx('cursor-pointer px-4 py-3 transition duration-100 hover:bg-primary_hover', COLS)}>
      <span className="hidden text-sm text-tertiary tabular-nums md:block">{timeLabel(p.date)}</span>
      <span className="flex min-w-0 items-start justify-between gap-3 md:block">
        <span className="min-w-0">
          <button type="button" onClick={(ev) => { ev.stopPropagation(); openPay({ ...p }); }} className="block max-w-full truncate text-left text-sm font-medium text-primary outline-focus-ring focus-visible:outline-2">
            {youName(p.from)} paid {p.to === P ? 'you' : pname(p.to)}
          </button>
          {p.note && <span className="block truncate text-xs text-tertiary">{p.note}</span>}
          <span className="mt-1.5 flex items-center gap-2 text-xs text-tertiary md:hidden"><span className="tabular-nums">{timeLabel(p.date)}</span><SoftTag color="green">Payment</SoftTag></span>
        </span>
        <span className="shrink-0 text-right md:hidden">
          <span className="block text-sm font-semibold text-primary tabular-nums">{fmt(conv(S, p.amt, p.cur, D), D)}</span>
        </span>
      </span>
      <span className="hidden md:block"><Payer id={p.from} /></span>
      <span className="hidden md:block"><People ids={[p.to]} /></span>
      <span className="hidden md:block"><SoftTag color="green">Payment</SoftTag></span>
      <span className="hidden text-right md:block">
        <span className="block text-sm font-semibold text-primary tabular-nums">{fmt(conv(S, p.amt, p.cur, D), D)}</span>
        {p.cur !== D && <span className="block text-xs text-tertiary tabular-nums">{fmt(p.amt, p.cur)}</span>}
      </span>
      <span className="hidden md:block" />
    </li>
  );
}

const CARD_ICON = {
  ebl: 'bg-utility-blue-50 text-utility-blue-600 ring-utility-blue-200',
  city: 'bg-utility-purple-50 text-utility-purple-600 ring-utility-purple-200',
  cash: 'bg-utility-yellow-50 text-utility-yellow-600 ring-utility-yellow-200',
  other: 'bg-utility-neutral-50 text-utility-neutral-600 ring-utility-neutral-200',
} as const;

/** Mobile ledger item, in the Untitled UI card pattern: icon and heading, details, then a footer action. */
function EntryCard({ e, pf }: { e: Entry; pf: string }) {
  const { S, D, viewEntry, youName } = useApp();
  const v = val(S, e); const amt = v[D]; const o = otherCur(D);
  const shown = pf ? shares(S, e, amt)[pf] || 0 : amt;
  const ps = parts(S, e.split);
  const everyone = ps.length === S.meta.people.length && ps.length > 1;
  const Icon = e.card === 'cash' ? BankNote01 : CreditCard02;
  if (isSolo(S)) {
    const cat = catOf(e);
    return (
      <li data-testid={`m-${e.id}`} className={cx(CARD, 'overflow-hidden')}>
        <button type="button" onClick={() => viewEntry(e.id)} aria-label={`${e.what}, ${fmt(amt, D)}. View details`} className="flex w-full items-center gap-3 px-4 py-3.5 text-left outline-focus-ring transition duration-100 active:bg-primary_hover focus-visible:outline-2 focus-visible:-outline-offset-2">
          <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-utility-brand-50 text-utility-brand-600 ring-1 ring-utility-brand-200 ring-inset"><CatIcon cat={cat} className="size-5" /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-md font-medium text-primary">{e.what}</span>
            <span className="block truncate text-sm text-tertiary">{timeLabel(e.date)} · {CARD_LABEL[e.card]}{e.note ? ` · ${e.note}` : ''}</span>
          </span>
          <span className="shrink-0 text-right tabular-nums">
            <span className="block text-md font-semibold text-primary">{exact(v, D) ? '' : '≈ '}{fmt(amt, D)}</span>
            <span className="block text-xs text-tertiary">{e.cur !== D ? fmt(e.amt, e.cur) : fmt(v[o], o)}</span>
          </span>
        </button>
      </li>
    );
  }
  return (
    <li data-testid={`m-${e.id}`} className={cx(CARD, 'overflow-hidden')}>
      <button type="button" onClick={() => viewEntry(e.id)} aria-label={`${e.what}, ${fmt(shown, D)}. View details`} className="flex w-full flex-col text-left outline-focus-ring transition duration-100 active:bg-primary_hover focus-visible:outline-2 focus-visible:-outline-offset-2">
        <span className="flex w-full items-start gap-3 px-4 pt-4 pb-3">
          <span aria-hidden className={cx('flex size-10 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset', CARD_ICON[e.card])}><Icon className="size-5" /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-md font-medium text-primary">{e.what}</span>
            <span className="block truncate text-sm text-tertiary">{timeLabel(e.date)} · {CARD_LABEL[e.card]} · paid by {youName(e.payer)}</span>
          </span>
          <span className="shrink-0 text-right tabular-nums">
            <span className="block text-md font-semibold text-primary">{exact(v, D) ? '' : '≈ '}{fmt(shown, D)}</span>
            <span className="block text-xs text-tertiary">{pf ? `of ${fmt(amt, D)}` : e.cur !== D ? fmt(e.amt, e.cur) : fmt(v[o], o)}</span>
          </span>
        </span>
        <span className="flex w-full items-center gap-2 px-4 pb-4">
          <span className="flex -space-x-1.5">
            {ps.slice(0, 5).map((id) => <Avatar key={id} size="xs" initials={initials(S.meta.people.find((p) => p.id === id)?.name || '?')} className="ring-2 ring-bg-primary_alt" />)}
          </span>
          <span className="min-w-0 flex-1 truncate text-sm text-secondary">{everyone ? 'Everyone' : ps.map(youName).join(', ')}</span>
          {v.xBDT ? <SoftTag dot color="green">Exact</SoftTag> : <SoftTag dot color="gray">Estimate</SoftTag>}
        </span>
        <span className="flex w-full items-center justify-between gap-3 border-t border-secondary px-4 py-3">
          <span className="truncate text-xs text-tertiary">{e.chBDT ? `BDT charged ${fmt(e.chBDT, 'BDT')}` : v.viaRate ? `${fmt(e.chUSD as number, 'USD')} × ${v.viaRate}` : e.cur === 'BDT' ? 'Paid in BDT' : 'No exact BDT yet'}{e.note ? ` · ${e.note}` : ''}</span>
          <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-brand-secondary">View details <ArrowRight className="size-4" aria-hidden /></span>
        </span>
      </button>
    </li>
  );
}

function PayCard({ p }: { p: Pay }) {
  const { S, D, P, pname, youName, openPay } = useApp();
  return (
    <li data-testid={`mp-${p.id}`} className={cx(CARD, 'overflow-hidden')}>
      <button type="button" onClick={() => openPay({ ...p })} className="flex w-full items-center gap-3 px-4 py-4 text-left outline-focus-ring active:bg-primary_hover focus-visible:outline-2 focus-visible:-outline-offset-2">
        <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-utility-green-50 text-utility-green-600 ring-1 ring-utility-green-200 ring-inset"><SwitchHorizontal01 className="size-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-md font-medium text-primary">{youName(p.from)} paid {p.to === P ? 'you' : pname(p.to)}</span>
          <span className="block truncate text-sm text-tertiary">{timeLabel(p.date)} · Payment{p.note ? ` · ${p.note}` : ''}</span>
        </span>
        <span className="shrink-0 text-md font-semibold text-utility-green-700 tabular-nums">{fmt(conv(S, p.amt, p.cur, D), D)}</span>
      </button>
    </li>
  );
}
