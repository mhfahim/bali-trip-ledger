import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Toaster, toast } from 'sonner';
import { Bell01, Copy01, LogOut01, Plane, Plus, Wallet02 } from '@untitledui/icons';
import type { Key } from 'react-aria-components';
import { Ctx, useApp, type AppCtx, type Op } from '@/app-context';
import { Avatar } from '@/components/base/avatar/avatar';
import { Badge } from '@/components/base/badges/badges';
import { ButtonGroup, ButtonGroupItem } from '@/components/base/button-group/button-group';
import { Button } from '@/components/base/buttons/button';
import { Tab, TabList, TabPanel, Tabs } from '@/components/application/tabs/tabs';
import { FeaturedIcon } from '@/components/foundations/featured-icon/featured-icon';
import { LoadingIndicator } from '@/components/application/loading-indicator/loading-indicator';
import { api, ApiError } from '@/lib/api';
import { calc, emptyState, fmt, initials, otherCur } from '@/lib/money';
import type { Entry, InboxItem, Pay, Shown, State, User } from '@/lib/money';
import { pnameOf, summary } from '@/lib/view';
import { copyText } from '@/lib/copy';
import { AuthScreen } from '@/screens/auth';
import { EntryModal } from '@/screens/entry-modal';
import { Ledger } from '@/screens/ledger';
import { Notifications } from '@/screens/notifications';
import { PayModal } from '@/screens/pay-modal';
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

export function App() {
  const [boot, setBoot] = useState<{ user: User | null; setup: boolean; error?: string } | null>(null);

  useEffect(() => {
    api('session')
      .then((s) => setBoot({ user: s.user, setup: !!s.setup }))
      .catch((e) => setBoot({ user: null, setup: false, error: e.message }));
  }, []);

  return (
    <>
      {!boot ? (
        <div className="flex min-h-dvh items-center justify-center"><LoadingIndicator type="line-simple" size="md" label="Loading" /></div>
      ) : boot.user ? (
        <Shell me={boot.user} onLogout={() => setBoot({ user: null, setup: false })} />
      ) : (
        <AuthScreen key={boot.setup ? 's' : 'l'} mode={boot.setup ? 'setup' : 'login'} initialError={boot.error} onEnter={(u) => setBoot({ user: u, setup: false })} />
      )}
      <Toaster position="bottom-center" theme="system" closeButton toastOptions={{ duration: 4000 }} />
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
  const [status, setStatus] = useState('');
  const knownNew = useRef<Set<string> | null>(null);
  const viewRef = useRef(view); viewRef.current = view;
  const modalOpen = useRef(false); modalOpen.current = !!entry || !!pay;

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
      openEntry: (e?: Partial<Entry>, fromMail?: boolean) => setEntry({ e, fromMail }),
      openPay: (p?: Pay, withPerson?: string) => setPay({ p, withPerson }),
      showPerson: (id: string) => {
        setPf(id); goto('ledger');
        setTimeout(() => document.getElementById('ledger-top')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [S, me, D, op, refresh, P, isOwner]);

  return (
    <Ctx.Provider value={ctx}>
      <div className="min-h-dvh bg-primary">
        <Header tripName={tripName} newCount={newCount} onBell={() => goto('notifications')} onLogout={() => logout()} />
        <Balances />
        <main className="mx-auto max-w-6xl px-4 pb-16 md:px-8">
          <Tabs selectedKey={view} onSelectionChange={(k: Key) => goto(k as View)}>
            <TabList
              type="underline"
              size="md"
              aria-label="Sections"
              className="mt-6 overflow-x-auto scrollbar-hide"
              items={[
                { id: 'ledger', label: 'Ledger' },
                { id: 'notifications', label: 'Notifications', badge: newCount || undefined },
                { id: 'setup', label: 'Trip setup' },
              ]}
            >
              {(item) => <Tab {...item} />}
            </TabList>
            <TabPanel id="ledger" className="pt-6">
              {loaded ? <Ledger pf={pf} setPf={setPf} /> : <Loading />}
            </TabPanel>
            <TabPanel id="notifications" className="pt-6">
              {loaded ? <Notifications /> : <Loading />}
            </TabPanel>
            <TabPanel id="setup" className="pt-6">
              {loaded ? <Setup /> : <Loading />}
            </TabPanel>
          </Tabs>
          <p className="mt-8 text-sm text-quaternary" aria-live="polite">{status}</p>
        </main>
      </div>
      {entry && <EntryModal key={entry.e?.id || 'new'} init={entry.e} fromMail={entry.fromMail} onClose={() => setEntry(null)} />}
      {pay && <PayModal init={pay.p} withPerson={pay.withPerson} onClose={() => setPay(null)} />}
    </Ctx.Provider>
  );
}

const Loading = () => (
  <div className="flex justify-center py-16"><LoadingIndicator type="line-simple" size="sm" /></div>
);

function Header({ tripName, newCount, onBell, onLogout }: { tripName: string; newCount: number; onBell: () => void; onLogout: () => void }) {
  const { D, setD, me, isOwner, openEntry } = useApp();
  return (
    <header className="sticky top-0 z-30 border-b border-secondary bg-primary/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 md:px-8">
        <FeaturedIcon icon={Plane} color="brand" theme="light" size="md" className="max-sm:hidden" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-md font-semibold text-primary">{tripName}</p>
          <p className="truncate text-xs text-tertiary">Logged in as {me.name}{isOwner ? ' (owner)' : ''}</p>
        </div>
        <ButtonGroup size="sm" aria-label="Show amounts in" selectedKeys={[D]} disallowEmptySelection onSelectionChange={(k) => { const v = [...k][0]; if (v) setD(v as Shown); }}>
          <ButtonGroupItem id="BDT">BDT</ButtonGroupItem>
          <ButtonGroupItem id="USD">USD</ButtonGroupItem>
        </ButtonGroup>
        <div className="relative">
          <Button color="tertiary" size="sm" iconLeading={Bell01} aria-label={newCount ? `${newCount} card charges to review` : 'Notifications'} onClick={onBell} />
          {newCount > 0 && (
            <span className="pointer-events-none absolute -top-1 -right-1 flex min-w-5 items-center justify-center rounded-full bg-error-solid px-1.5 text-xs font-semibold text-white">{newCount}</span>
          )}
        </div>
        <Button size="sm" iconLeading={Plus} onClick={() => openEntry()} className="max-sm:hidden">Add expense</Button>
        <Button size="sm" iconLeading={Plus} onClick={() => openEntry()} aria-label="Add expense" className="sm:hidden" />
        <Button color="tertiary" size="sm" iconLeading={LogOut01} aria-label="Log out" onClick={onLogout} />
      </div>
    </header>
  );
}


function Balances() {
  const { S, D, P, pname, openPay, showPerson } = useApp();
  const o = otherCur(D);
  const c = calc(S, D); const c2 = calc(S, o);
  let owed = 0; let owe = 0;
  const friends = S.meta.people.filter((p) => p.id !== P).map((p) => {
    const n = c.net(P, p.id); const n2 = c2.net(P, p.id);
    if (n > 0.005) owed += n; else owe -= n;
    return { p, n, n2 };
  });
  const youAreOwed = owed >= owe;
  const est = c.est ? '≈ ' : '';

  return (
    <section className="border-b border-secondary bg-secondary">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 md:px-8 md:py-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex flex-col gap-4 rounded-2xl bg-brand-section p-5 text-primary_on-brand shadow-lg md:p-6">
          <div className="flex items-center gap-2 text-sm font-medium text-tertiary_on-brand">
            <Wallet02 className="size-4" aria-hidden />
            {youAreOwed ? 'Friends owe you' : 'You owe friends'}
          </div>
          <p className="text-display-md font-semibold tracking-tight text-primary_on-brand tabular-nums" data-testid="owed-total">
            {est}{fmt(Math.max(owed, owe), D)}
          </p>
          <p className="text-sm text-tertiary_on-brand">
            {youAreOwed && owe > 0.005 && <>You owe <b className="text-primary_on-brand">{fmt(owe, D)}</b>, </>}
            {!youAreOwed && owed > 0.005 && <>Friends owe you <b className="text-primary_on-brand">{fmt(owed, D)}</b>, </>}
            trip spend <b className="text-primary_on-brand">{fmt(c.total, D)}</b>, your share <b className="text-primary_on-brand">{fmt(c.spent[P] || 0, D)}</b>
          </p>
          <div className="mt-auto flex flex-wrap gap-2 pt-2">
            <Button color="secondary" size="sm" iconLeading={Copy01} onClick={() => copyText(summary(S, D, P))}>Copy summary</Button>
            <Button color="secondary" size="sm" onClick={() => openPay()}>Record a payment</Button>
          </div>
          {c.est && <p className="text-xs text-tertiary_on-brand">≈ Some amounts use the exchange rates in Trip setup until you type the exact card charge.</p>}
        </div>

        <ul className="grid content-start gap-3 sm:grid-cols-2">
          {friends.length === 0 && (
            <li className="rounded-xl bg-primary p-4 text-sm text-tertiary ring-1 ring-secondary">Add your friends in Trip setup.</li>
          )}
          {friends.map(({ p, n, n2 }) => {
            const settled = Math.abs(n) < 0.005;
            return (
              <li key={p.id}>
                <PersonCard
                  name={p.name}
                  sub={`spent ${fmt(c.spent[p.id] || 0, D)}`}
                  amount={settled ? '' : fmt(Math.abs(n), D)}
                  amount2={settled ? '' : fmt(Math.abs(n2), o)}
                  badge={settled ? <Badge size="sm" color="gray">Settled</Badge> : n > 0 ? <Badge size="sm" color="success">Owes you</Badge> : <Badge size="sm" color="warning">You owe</Badge>}
                  onPress={() => showPerson(p.id)}
                />
              </li>
            );
          })}
          <li>
            <PersonCard
              name={pname(P)}
              sub="your own share of spending"
              amount={fmt(c.spent[P] || 0, D)}
              amount2={fmt(calc(S, o).spent[P] || 0, o)}
              badge={<Badge size="sm" color="brand">You</Badge>}
              onPress={() => showPerson(P)}
              muted
            />
          </li>
        </ul>
      </div>
    </section>
  );
}

function PersonCard({ name, sub, amount, amount2, badge, onPress, muted }: { name: string; sub: string; amount: string; amount2: string; badge: React.ReactNode; onPress: () => void; muted?: boolean }) {
  return (
    <button
      type="button"
      onClick={onPress}
      data-person={name}
      className={cx(
        'flex w-full items-center gap-3 rounded-xl bg-primary p-4 text-left shadow-xs ring-1 ring-secondary transition duration-100 ease-linear ring-inset outline-focus-ring hover:bg-primary_hover focus-visible:outline-2 focus-visible:outline-offset-2',
        muted && 'bg-primary/70',
      )}
    >
      <Avatar size="md" initials={initials(name)} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-semibold text-primary">{name}</span>
          {badge}
        </span>
        <span className="block truncate text-sm text-tertiary">{sub}</span>
      </span>
      <span className="text-right tabular-nums">
        <span className="block text-md font-semibold text-primary">{amount}</span>
        <span className="block text-xs text-tertiary">{amount2}</span>
      </span>
    </button>
  );
}
