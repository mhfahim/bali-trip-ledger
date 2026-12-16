import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Toaster, toast } from 'sonner';
import { ArrowRight, BankNote01, Bell01, Copy01, File06, Home02, LogOut01, Moon01, Plane, Plus, Settings01, Sun, Users01 } from '@untitledui/icons';
import type { Key } from 'react-aria-components';
import { Ctx, useApp, type AppCtx, type Op } from '@/app-context';
import { Avatar } from '@/components/base/avatar/avatar';
import { ButtonGroup, ButtonGroupItem } from '@/components/base/button-group/button-group';
import { Button } from '@/components/base/buttons/button';
import { Tab, TabList, TabPanel, Tabs } from '@/components/application/tabs/tabs';
import { LoadingIndicator } from '@/components/application/loading-indicator/loading-indicator';
import { api, ApiError } from '@/lib/api';
import { calc, emptyState, fmt, initials, nowLocal, otherCur, settleUp } from '@/lib/money';
import { SoftTag } from '@/ui/soft-tag';
import { StatementsList } from '@/ui/statements-list';
import type { Entry, InboxItem, Pay, Shown, State, User } from '@/lib/money';
import { pnameOf, summary } from '@/lib/view';
import { copyText } from '@/lib/copy';
import { useTheme } from '@/lib/theme';
import { AuthScreen } from '@/screens/auth';
import { JoinScreen } from '@/screens/join';
import { EntryModal } from '@/screens/entry-modal';
import { Ledger } from '@/screens/ledger';
import { Notifications } from '@/screens/notifications';
import { PayModal } from '@/screens/pay-modal';
import { ExpenseSheet } from '@/screens/expense-sheet';
import { PersonSheet } from '@/screens/person-sheet';
import { CARD } from '@/ui/card';
import { Setup } from '@/screens/setup';
import { cx } from '@/utils/cx';

const VIEWS = ['ledger', 'notifications', 'setup'] as const;
type View = (typeof VIEWS)[number];
const viewFromHash = (): View => {
  const h = location.hash.slice(1);
  return (VIEWS as readonly string[]).includes(h) ? (h as View) : 'ledger';
};
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

const joinCode = () => { const m = location.hash.match(/^#join=([A-Za-z0-9_-]{10,80})$/); return m ? m[1] : null; };

export function App() {
  const [boot, setBoot] = useState<{ user: User | null; setup: boolean; error?: string } | null>(null);
  const [join, setJoin] = useState(joinCode);

  useEffect(() => {
    api('session')
      .then((s) => setBoot({ user: s.user, setup: !!s.setup }))
      .catch((e) => setBoot({ user: null, setup: false, error: e.message }));
  }, []);

  return (
    <>
      {!boot ? (
        <div className="flex min-h-dvh items-center justify-center"><LoadingIndicator type="line-simple" size="md" label="Loading" /></div>
      ) : join && !boot.user ? (
        <JoinScreen code={join} onEnter={(u) => { setJoin(null); setBoot({ user: u, setup: false }); }} onLogin={() => { history.replaceState(null, '', location.pathname); setJoin(null); }} />
      ) : boot.user ? (
        <Shell me={boot.user} onLogout={() => setBoot({ user: null, setup: false })} />
      ) : (
        <AuthScreen key={boot.setup ? 's' : 'l'} mode={boot.setup ? 'setup' : 'login'} initialError={boot.error} onEnter={(u) => setBoot({ user: u, setup: false })} />
      )}
      <Toaster position="bottom-center" theme="system" closeButton mobileOffset={{ bottom: 104 }} toastOptions={{ duration: 4000 }} />
    </>
  );
}

function Shell({ me, onLogout }: { me: User; onLogout: () => void }) {
  const [S, setS] = useState<State>(emptyState);
  const [loaded, setLoaded] = useState(false);
  const [D, setDState] = useState<Shown>(store.get('cur') === 'USD' ? 'USD' : 'BDT');
  const [view, setView] = useState<View>(viewFromHash);
  const [pf, setPf] = useState('');
  const [entry, setEntry] = useState<{ e?: Partial<Entry>; fromMail?: boolean } | null>(null);
  const [pay, setPay] = useState<{ p?: Pay; withPerson?: string } | null>(null);
  const [sheet, setSheet] = useState<{ k: 'e' | 'p'; id: string } | null>(null);
  const [status, setStatus] = useState('');
  const knownNew = useRef<Set<string> | null>(null);
  const viewRef = useRef(view); viewRef.current = view;
  const modalOpen = useRef(false); modalOpen.current = !!entry || !!pay || !!sheet;

  const P = me.pid || 'me';
  const isOwner = me.role === 'owner';
  const setD = (d: Shown) => { setDState(d); store.set('cur', d); };

  const goto = (v: View) => { if (location.hash.slice(1) !== v) location.hash = v; setView(v); };

  const announce = useCallback((list: InboxItem[]) => {
    const one = list[0];
    const msg = list.length === 1 ? `New card charge: ${one.merchant}, ${fmt(one.amt, one.cur)}` : `${list.length} new card charges to review`;
    if (viewRef.current !== 'notifications') toast(msg, { action: { label: 'Review', onClick: () => goto('notifications') }, duration: 8000 });
    try {
      if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
        const n = new Notification(list.length === 1 ? 'New card charge' : `${list.length} new card charges`, {
          body: list.map((i) => `${i.merchant}, ${fmt(i.amt, i.cur)}`).join('\n'), tag: 'card-charges',
        });
        n.onclick = () => { window.focus(); goto('notifications'); };
      }
    } catch { /* notifications unsupported */ }
  }, []);

  const apply = useCallback((st: State) => {
    const fresh = st.inbox.filter((i) => i.status === 'new');
    if (knownNew.current) {
      const added = fresh.filter((i) => !knownNew.current!.has(i.id));
      if (added.length) announce(added);
    }
    knownNew.current = new Set(fresh.map((i) => i.id));
    setS(st); setLoaded(true);
  }, [announce]);

  const logout = useCallback(async (call = true) => {
    if (call) { try { await api('logout', {}); } catch { /* already gone */ } }
    onLogout();
  }, [onLogout]);

  const refresh = useCallback(async () => {
    try {
      apply(await api<State>('state'));
      setStatus('Up to date ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return logout(false);
      setStatus('Could not refresh: ' + (e as Error).message);
    }
  }, [apply, logout]);

  const op = useCallback(async (ops: Op[], okMsg?: string, undo?: () => void) => {
    setStatus('Saving…');
    try {
      apply(await api<State>('ops', { ops }));
      setStatus('Saved');
      if (okMsg) toast.success(okMsg, undo ? { action: { label: 'Undo', onClick: undo }, duration: 7000 } : undefined);
      return true;
    } catch (e) {
      setStatus('');
      if (e instanceof ApiError && e.status === 401) { logout(false); return false; }
      toast.error((e as Error).message);
      return false;
    }
  }, [apply, logout]);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    const onHash = () => setView(viewFromHash());
    const onVis = () => { if (!document.hidden) refresh(); };
    window.addEventListener('hashchange', onHash);
    document.addEventListener('visibilitychange', onVis);
    const t = setInterval(() => { if (!modalOpen.current && viewRef.current !== 'setup') refresh(); }, 20000);
    return () => { window.removeEventListener('hashchange', onHash); document.removeEventListener('visibilitychange', onVis); clearInterval(t); };
  }, [refresh]);
  useEffect(() => { if (view === 'notifications') refresh(); }, [view, refresh]);

  const newCount = S.inbox.filter((i) => i.status === 'new').length;
  const tripName = S.meta.trip.name || 'Trip';
  useEffect(() => { document.title = (newCount ? `(${newCount}) ` : '') + tripName + ' ledger'; }, [newCount, tripName]);

  const ctx: AppCtx = useMemo(() => {
    const pname = (id: string) => pnameOf(S, id);
    return {
      S, me, D, setD, op, refresh, P, isOwner, pname,
      youName: (id: string) => (id === P ? 'You' : pname(id)),
      openEntry: (e?: Partial<Entry>, fromMail?: boolean) => { setSheet(null); setEntry({ e, fromMail }); },
      viewEntry: (id: string) => setSheet({ k: 'e', id }),
      viewPerson: (id: string) => setSheet({ k: 'p', id }),
      logout: () => { logout(); },
      openPay: (p?: Pay, withPerson?: string) => setPay({ p, withPerson }),
      showPerson: (id: string) => {
        setPf(id); goto('ledger');
        setTimeout(() => document.getElementById('ledger-top')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [S, me, D, op, refresh, P, isOwner, logout]);

  return (
    <Ctx.Provider value={ctx}>
      <div className="min-h-dvh overflow-x-clip bg-secondary_alt">
        <Header tripName={tripName} newCount={newCount} onBell={() => goto('notifications')} onLogout={() => logout()} />
        <Balances />
        <main className="mx-auto max-w-6xl px-4 pb-16 max-sm:pb-36 md:px-8">
          <Tabs selectedKey={!isOwner && view === 'notifications' ? 'ledger' : view} onSelectionChange={(k: Key) => goto(k as View)}>
            <TabList
              type="underline"
              size="md"
              aria-label="Sections"
              className="mt-6 overflow-x-auto scrollbar-hide max-sm:hidden"
              items={[
                { id: 'ledger', label: 'Ledger' },
                ...(isOwner ? [{ id: 'notifications', label: 'Notifications', badge: newCount || undefined }] : []),
                { id: 'setup', label: isOwner ? 'Trip setup' : 'Group' },
              ]}
            >
              {(item) => <Tab {...item} />}
            </TabList>
            <TabPanel id="ledger" className="pt-6">
              {loaded ? <Ledger pf={pf} setPf={setPf} /> : <Loading />}
            </TabPanel>
            {isOwner && (
              <TabPanel id="notifications" className="pt-6">
                {loaded ? <Notifications /> : <Loading />}
              </TabPanel>
            )}
            <TabPanel id="setup" className="pt-6">
              {loaded ? <Setup /> : <Loading />}
            </TabPanel>
          </Tabs>
          <p className="mt-8 text-sm text-quaternary" aria-live="polite">{status}</p>
        </main>
        <MobileNav view={!isOwner && view === 'notifications' ? 'ledger' : view} newCount={newCount} onGo={goto} />
      </div>
      {entry && <EntryModal key={entry.e?.id || 'new'} init={entry.e} fromMail={entry.fromMail} onClose={() => setEntry(null)} />}
      {sheet?.k === 'e' && <ExpenseSheet key={sheet.id} id={sheet.id} onClose={() => setSheet(null)} />}
      {sheet?.k === 'p' && <PersonSheet key={sheet.id} id={sheet.id} onClose={() => setSheet(null)} />}
      {pay && <PayModal init={pay.p} withPerson={pay.withPerson} onClose={() => setPay(null)} />}
    </Ctx.Provider>
  );
}

/** Phone navigation: a floating app bar at the bottom, with Add expense as its main button. */
function MobileNav({ view, newCount, onGo }: { view: View; newCount: number; onGo: (v: View) => void }) {
  const { isOwner, openEntry } = useApp();
  const items: { id: View; label: string; icon: typeof Home02; badge?: number }[] = [
    { id: 'ledger', label: 'Home', icon: Home02 },
    ...(isOwner ? [{ id: 'notifications' as View, label: 'Alerts', icon: Bell01, badge: newCount }] : []),
    { id: 'setup', label: isOwner ? 'Setup' : 'Group', icon: isOwner ? Settings01 : Users01 },
  ];
  return (
    <nav aria-label="Sections" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(14px,env(safe-area-inset-bottom))] sm:hidden">
      <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-primary bg-primary/95 p-1.5 shadow-xl backdrop-blur-md dark:bg-tertiary/95">
        {items.map((it) => {
          const on = view === it.id;
          return (
            <button
              key={it.id} type="button" aria-current={on ? 'page' : undefined}
              aria-label={it.badge ? `${it.label}, ${it.badge} new` : it.label}
              onClick={() => { onGo(it.id); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
              className={cx(
                'relative flex size-12 items-center justify-center rounded-full outline-focus-ring transition duration-100 focus-visible:outline-2',
                on ? 'bg-tertiary dark:bg-quaternary' : 'active:bg-primary_hover dark:active:bg-quaternary',
              )}
            >
              <it.icon aria-hidden className={cx('size-6', on ? 'text-fg-brand-primary' : 'text-fg-quaternary')} />
              {!!it.badge && <span aria-hidden className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-error-solid px-1 text-[10px] leading-4 font-semibold text-white">{it.badge}</span>}
            </button>
          );
        })}
        <button type="button" aria-label="Add expense" onClick={() => openEntry()} className="ml-1 flex size-12 items-center justify-center rounded-full bg-linear-to-br from-brand-500 to-brand-700 text-white shadow-xs-skeuomorphic ring-1 ring-black/10 outline-focus-ring ring-inset focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-95">
          <Plus aria-hidden className="size-6" />
        </button>
      </div>
    </nav>
  );
}

const Loading = () => (
  <div className="flex justify-center py-16"><LoadingIndicator type="line-simple" size="sm" /></div>
);

function Header({ tripName, newCount, onBell, onLogout }: { tripName: string; newCount: number; onBell: () => void; onLogout: () => void }) {
  const { D, setD, me, isOwner, openEntry } = useApp();
  const { dark, setPref } = useTheme();
  return (
    <header className="sticky top-0 z-30 border-b border-secondary bg-primary/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 md:px-8">
        <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-linear-to-br from-brand-500 to-brand-700 text-white shadow-xs-skeuomorphic ring-1 ring-black/10 ring-inset"><Plane className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-md font-semibold text-primary">{tripName}</p>
          <p className="truncate text-xs text-tertiary">Logged in as {me.name}{isOwner ? ' (owner)' : ''}</p>
        </div>
        <ButtonGroup size="sm" aria-label="Show amounts in" selectedKeys={[D]} disallowEmptySelection onSelectionChange={(k) => { const v = [...k][0]; if (v) setD(v as Shown); }}>
          <ButtonGroupItem id="BDT">BDT</ButtonGroupItem>
          <ButtonGroupItem id="USD">USD</ButtonGroupItem>
        </ButtonGroup>
        <Button color="tertiary" size="sm" iconLeading={dark ? Sun : Moon01} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => setPref(dark ? 'light' : 'dark')} className="max-sm:hidden" />
        {isOwner && <div className="relative max-sm:hidden">
          <Button color="tertiary" size="sm" iconLeading={Bell01} aria-label={newCount ? `${newCount} card charges to review` : 'Notifications'} onClick={onBell} />
          {newCount > 0 && (
            <span className="pointer-events-none absolute -top-1 -right-1 flex min-w-5 items-center justify-center rounded-full bg-error-solid px-1.5 text-xs font-semibold text-white">{newCount}</span>
          )}
        </div>}
        <Button size="sm" iconLeading={Plus} onClick={() => openEntry()} className="max-sm:hidden">Add expense</Button>
        <Button color="tertiary" size="sm" iconLeading={LogOut01} aria-label="Log out" onClick={onLogout} className="max-sm:hidden" />
      </div>
    </header>
  );
}


function Balances() {
  const { S, D, P, pname, youName, openPay, viewPerson } = useApp();
  const o = otherCur(D);
  const c = calc(S, D); const c2 = calc(S, o);
  const mine = c.bal[P] || 0;
  const plan = settleUp(c.bal);
  const est = c.est ? '≈ ' : '';
  const people = S.meta.people;
  const stat = (label: string, v: number) => (
    <div className="min-w-0 px-4 first:pl-0">
      <p className="text-xs text-tertiary">{label}</p>
      <p className="mt-0.5 truncate text-md font-semibold text-primary tabular-nums">{fmt(v, D)}</p>
    </div>
  );

  return (
    <section className="mx-auto grid max-w-6xl gap-4 px-4 pt-6 md:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="flex flex-col gap-4">
        <div className={cx(CARD, 'flex flex-col gap-4 p-5')}>
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium text-tertiary">Your balance</p>
            {Math.abs(mine) < 0.005 ? <SoftTag dot color="gray">Settled</SoftTag>
              : mine > 0 ? <SoftTag dot color="green">You get back</SoftTag> : <SoftTag dot color="orange">You owe</SoftTag>}
          </div>
          <div>
            <p className="text-display-sm font-semibold tracking-tight text-primary tabular-nums" data-testid="owed-total">{est}{fmt(Math.abs(mine), D)}</p>
            <p className="text-sm text-tertiary tabular-nums">{fmt(Math.abs(c2.bal[P] || 0), o)}</p>
          </div>
          <div className="grid grid-cols-3 divide-x divide-secondary border-t border-secondary pt-4">
            {stat('Trip spend', c.total)}
            {stat('You paid', c.paid[P] || 0)}
            {stat('Your share', c.spent[P] || 0)}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button color="secondary" size="sm" iconLeading={Copy01} onClick={() => copyText(summary(S, D, P))}>Copy summary</Button>
            <Button color="secondary" size="sm" iconLeading={BankNote01} onClick={() => openPay()}>Record a payment</Button>
          </div>
          {c.est && <p className="text-xs text-quaternary">≈ Some amounts use the exchange rates in Trip setup until the exact BDT or USD charge is typed in.</p>}
        </div>

        <div className={cx(CARD, 'overflow-hidden')} data-testid="settle-up">
          <div className="flex items-center justify-between border-b border-secondary px-5 py-3">
            <p className="text-sm font-semibold text-primary">Settle up</p>
            <p className="text-xs text-tertiary">{plan.length ? `${plan.length} ${plan.length === 1 ? 'transfer' : 'transfers'} settles everyone` : ''}</p>
          </div>
          {plan.length === 0 ? (
            <p className="px-5 py-4 text-sm text-tertiary">Everyone is even.</p>
          ) : (
            <ul className="divide-y divide-secondary">
              {plan.map((t) => {
                return (
                  <li key={t.from + t.to} className="flex items-center gap-3 px-5 py-3">
                    <span aria-hidden className="flex shrink-0 items-center gap-1">
                      <Avatar size="xs" initials={initials(pname(t.from))} />
                      <ArrowRight className="size-3.5 text-fg-quaternary" />
                      <Avatar size="xs" initials={initials(pname(t.to))} />
                    </span>
                    <span className="min-w-0 flex-1 text-sm text-secondary">
                      <b className="font-semibold text-primary">{youName(t.from)}</b> {t.from === P ? 'pay' : 'pays'} <b className="font-semibold text-primary">{t.to === P ? 'you' : pname(t.to)}</b>
                    </span>
                    <span className="text-sm font-semibold text-primary tabular-nums">{fmt(t.amt, D)}</span>
                    <Button size="xs" color="secondary" onClick={() => openPay({ id: '', from: t.from, to: t.to, amt: Math.round(t.amt * 100) / 100, cur: D, date: nowLocal(), note: '' })}>Record</Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className={cx(CARD, 'overflow-hidden')} data-testid="home-statements">
          <div className="flex items-start justify-between gap-3 border-b border-secondary px-5 py-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-primary">Payment statements</p>
              <p className="text-xs text-tertiary">A PDF of what each friend owes you, in BDT</p>
            </div>
            <File06 className="mt-0.5 size-5 shrink-0 text-fg-quaternary" aria-hidden />
          </div>
          <StatementsList />
          {P === 'me' && !S.meta.payTo && (
            <p className="border-t border-secondary bg-secondary px-5 py-3 text-xs text-secondary">
              Your bank details aren't on the PDFs yet. <a href="#setup" onClick={() => setTimeout(() => document.getElementById('statements')?.scrollIntoView({ behavior: 'smooth' }), 300)} className="font-semibold text-brand-secondary underline">Add them in Trip setup</a>
            </p>
          )}
        </div>
      </div>

      <div className={cx(CARD, 'overflow-hidden')} data-testid="group">
        <div className="flex items-center justify-between border-b border-secondary px-5 py-3">
          <p className="text-sm font-semibold text-primary">Group balances</p>
          <p className="text-xs text-tertiary"><span className="max-sm:hidden">{people.length} people · </span>tap a name for details</p>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-secondary text-left text-xs text-tertiary">
              <th className="px-5 py-2 font-medium">Person</th>
              <th className="px-3 py-2 text-right font-medium max-sm:hidden">Paid</th>
              <th className="px-3 py-2 text-right font-medium">Share</th>
              <th className="px-5 py-2 text-right font-medium">Balance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-secondary">
            {people.length <= 1 && (
              <tr><td colSpan={4} className="px-5 py-4 text-tertiary">Add your friends in Trip setup, or send them the invite link.</td></tr>
            )}
            {people.map((p) => {
              const b = c.bal[p.id] || 0;
              return (
                <tr key={p.id} className="cursor-pointer transition duration-100 hover:bg-primary_hover" onClick={() => viewPerson(p.id)} data-person={p.name}>
                  <td className="px-5 py-3">
                    <button type="button" className="flex items-center gap-2.5 text-left outline-focus-ring focus-visible:outline-2" onClick={(e) => { e.stopPropagation(); viewPerson(p.id); }}>
                      <Avatar size="xs" initials={initials(p.name)} />
                      <span className="font-medium text-primary">{p.name}</span>
                      {p.id === P && <span className="text-xs text-quaternary">you</span>}
                    </button>
                  </td>
                  <td className="px-3 py-3 text-right text-secondary tabular-nums max-sm:hidden">{fmt(c.paid[p.id] || 0, D)}</td>
                  <td className="px-3 py-3 text-right text-secondary tabular-nums">{fmt(c.spent[p.id] || 0, D)}</td>
                  <td className="px-5 py-3 text-right">
                    {Math.abs(b) < 0.005 ? <SoftTag color="gray">settled</SoftTag>
                      : b > 0 ? <SoftTag color="green">gets {fmt(b, D)}</SoftTag> : <SoftTag color="orange">owes {fmt(-b, D)}</SoftTag>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
