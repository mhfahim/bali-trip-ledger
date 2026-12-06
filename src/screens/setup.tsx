import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Copy01, Key01, Lock01, Mail01, Plane, Trash01, UserPlus01, Users01 } from '@untitledui/icons';
import type { FC } from 'react';
import { toast } from 'sonner';
import { useApp } from '@/app-context';
import { copyText } from '@/lib/copy';
import { Badge } from '@/components/base/badges/badges';
import { Button } from '@/components/base/buttons/button';
import { Input } from '@/components/base/input/input';
import { NativeSelect } from '@/components/base/select/select-native';
import { Avatar } from '@/components/base/avatar/avatar';
import { FeaturedIcon } from '@/components/foundations/featured-icon/featured-icon';
import { api } from '@/lib/api';
import { conv, fmt, initials, uid } from '@/lib/money';
import type { Person, User } from '@/lib/money';
import { num } from '@/lib/view';

function Card({ icon, title, desc, children, footer, onSubmit, id }: { icon: FC<{ className?: string }>; title: string; desc?: ReactNode; children?: ReactNode; footer?: ReactNode; onSubmit?: (e: FormEvent) => void; id?: string }) {
  const body = (
    <>
      <div className="flex items-start gap-4 px-4 pt-5 md:px-6">
        <FeaturedIcon icon={icon} color="gray" theme="modern" size="md" />
        <div className="min-w-0 flex-1">
          <h3 className="text-md font-semibold text-primary">{title}</h3>
          {desc && <div className="mt-1 text-sm text-tertiary">{desc}</div>}
        </div>
      </div>
      {children && <div className="flex flex-col gap-4 px-4 py-5 md:px-6">{children}</div>}
      {footer && <div className="mt-auto flex flex-wrap items-center justify-end gap-3 border-t border-secondary px-4 py-4 md:px-6">{footer}</div>}
    </>
  );
  const cls = 'flex flex-col rounded-xl bg-primary shadow-xs ring-1 ring-secondary';
  return onSubmit ? <form id={id} className={cls} onSubmit={onSubmit} noValidate>{body}</form> : <section id={id} className={cls}>{body}</section>;
}

/** A destructive button that needs a second tap within 3 seconds. */
function ConfirmButton({ children, onConfirm, ...rest }: { children: ReactNode; onConfirm: () => void } & Omit<React.ComponentProps<typeof Button>, 'onClick' | 'children'>) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 3000); return () => clearTimeout(t); }, [armed]);
  return <Button {...(rest as object)} onClick={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}>{armed ? 'Tap again to confirm' : children}</Button>;
}

export function Setup() {
  const { isOwner } = useApp();
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <TripCard />
      <PeopleCard />
      {isOwner && <GmailCard />}
      {isOwner && <LoginsCard />}
      <PasswordCard />
    </div>
  );
}

function TripCard() {
  const { S, op, isOwner } = useApp();
  const t = S.meta.trip; const r = S.meta.rates;
  const [name, setName] = useState(t.name || '');
  const [from, setFrom] = useState(t.from || '');
  const [to, setTo] = useState(t.to || '');
  const [usdBdt, setUsdBdt] = useState(String(r.usdBdt));
  const [usdIdr, setUsdIdr] = useState(String(r.usdIdr));
  const dis = !isOwner;
  const save = (e: FormEvent) => {
    e.preventDefault();
    op([{ t: 'meta.put', m: { trip: { name, from, to }, rates: { usdBdt: num(usdBdt), usdIdr: num(usdIdr) } } }], 'Trip saved');
  };
  return (
    <Card icon={Plane} title="Trip and exchange rates" desc="Rates turn IDR into BDT and USD until you type the exact card charge on an expense." onSubmit={save}
      footer={isOwner ? <Button type="submit" size="sm">Save trip</Button> : undefined}>
      <Input label="Trip name" value={name} onChange={setName} isDisabled={dis} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="First day" type="date" value={from} onChange={setFrom} isDisabled={dis} />
        <Input label="Last day" hint="Optional" type="date" value={to} onChange={setTo} isDisabled={dis} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="1 USD in BDT" inputMode="decimal" value={usdBdt} onChange={setUsdBdt} isDisabled={dis} />
        <Input label="1 USD in IDR" inputMode="decimal" value={usdIdr} onChange={setUsdIdr} isDisabled={dis} />
      </div>
      <p className="text-sm text-tertiary">1,000 IDR ≈ {fmt(conv(S, 1000, 'IDR', 'BDT'), 'BDT')}</p>
    </Card>
  );
}

function PeopleCard() {
  const { S, op, isOwner } = useApp();
  const [draft, setDraft] = useState<Person[]>(() => S.meta.people.map((p) => ({ ...p })));
  const [nw, setNw] = useState('');
  const [err, setErr] = useState('');
  const add = () => { const n = nw.trim(); if (!n) return; setDraft((d) => [...d, { id: 'p' + uid(), name: n }]); setNw(''); };
  const remove = (i: number) => {
    const p = draft[i];
    const used = S.entries.some((x) => x.payer === p.id || (x.split.ids || []).includes(p.id) || (x.custom && p.id in x.custom)) || S.pays.some((x) => x.from === p.id || x.to === p.id);
    if (used && S.meta.people.some((z) => z.id === p.id)) { setErr(`${p.name} is in some expenses. Change those first.`); return; }
    setErr(''); setDraft((d) => d.filter((_, j) => j !== i));
  };
  return (
    <Card icon={Users01} title="People on the trip" desc="“Everyone” splits always use this list, so adding someone later includes them in those splits."
      footer={isOwner ? <Button size="sm" onClick={async () => { setErr(''); await op([{ t: 'meta.put', m: { people: draft } }], 'People saved'); }}>Save people</Button> : undefined}>
      <ul className="flex flex-col gap-3">
        {draft.map((p, i) => (
          <li key={p.id} className="flex items-center gap-3">
            <Avatar size="sm" initials={initials(p.name)} />
            <Input aria-label="Name" size="sm" value={p.name} isDisabled={!isOwner} onChange={(v) => setDraft((d) => d.map((z, j) => (j === i ? { ...z, name: v } : z)))} />
            {isOwner && p.id !== 'me' && <Button size="sm" color="tertiary-destructive" iconLeading={Trash01} aria-label={`Remove ${p.name}`} onClick={() => remove(i)} />}
          </li>
        ))}
      </ul>
      {isOwner && (
        <div className="flex items-center gap-3">
          <Input aria-label="New friend name" placeholder="Add a friend" size="sm" value={nw} onChange={setNw} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
          <Button size="sm" color="secondary" iconLeading={UserPlus01} onClick={add}>Add</Button>
        </div>
      )}
      {err && <p role="alert" className="text-sm text-error-primary">{err}</p>}
    </Card>
  );
}

function GmailCard() {
  const { S } = useApp();
  const [key, setKey] = useState<string | null>(null);
  const [tpl, setTpl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fill = (t: string) => t.replace('{{APP_URL}}', location.origin).replace('{{IMPORT_KEY}}', key || '').replace('{{TRIP_FROM}}', (S.meta.trip.from || '2026-11-30').replace(/-/g, '/'));
  const make = async () => {
    setBusy(true);
    try {
      const t = tpl ?? (await (await fetch('/apps-script.txt')).text());
      setTpl(t); setKey((await api('import-key', {})).key);
    } catch (x) { toast.error((x as Error).message); }
    setBusy(false);
  };
  const last = S.importLast;
  return (
    <Card icon={Mail01} title="Connect Gmail (one time)"
      desc={<>A small script in your own Google account checks only <b className="text-secondary">3Dsecure@ebl-bd.com</b>, <b className="text-secondary">simple@ebl-bd.com</b> and <b className="text-secondary">noreply@thecitybank.com</b> every 10 minutes and sends those card alerts here. Each one shows up in Notifications for you to accept, edit or dismiss.</>}
      footer={key && tpl
        ? <Button size="sm" iconLeading={Copy01} onClick={() => copyText(fill(tpl))}>Copy script</Button>
        : last ? <ConfirmButton size="sm" color="secondary" iconLeading={Key01} isLoading={busy} onConfirm={make}>Make a new script key</ConfirmButton>
          : <Button size="sm" iconLeading={Key01} isLoading={busy} onClick={make}>Create the Gmail script</Button>}>
      <div className="flex items-center gap-2 text-sm">
        {last
          ? <><Badge size="sm" color="success">Connected</Badge><span className="text-tertiary">Last check {new Date(last.at).toLocaleString()}, {last.added} new</span></>
          : <Badge size="sm" color="gray">Not connected yet</Badge>}
      </div>
      {key && tpl && (
        <>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-secondary">
            <li>Open <a className="font-semibold text-brand-secondary underline" href="https://script.google.com/home/projects/create" target="_blank" rel="noopener">script.google.com</a> while logged in to the Gmail that gets the bank alerts.</li>
            <li>Delete what is there, paste the script below, press <b>Save</b>.</li>
            <li>Pick <b>startAutoSync</b> in the toolbar and press <b>Run</b>. Allow access when Google asks.</li>
          </ol>
          <pre className="max-h-64 overflow-auto rounded-lg bg-secondary p-3 text-xs text-secondary ring-1 ring-secondary">{fill(tpl)}</pre>
          <p className="text-sm text-error-primary">This key is shown once. Making a new key stops the old script.</p>
        </>
      )}
    </Card>
  );
}

function LoginsCard() {
  const { S, pname } = useApp();
  const [users, setUsers] = useState<User[] | null>(null);
  const [loadErr, setLoadErr] = useState('');
  const [u, setU] = useState(''); const [n, setN] = useState(''); const [pw, setPw] = useState(''); const [pid, setPid] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api('users').then((r) => setUsers(r.users)).catch((e) => setLoadErr(e.message)); }, []);
  const friends = S.meta.people.filter((p) => p.id !== 'me');

  const add = async (e: FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      setUsers((await api('users', { username: u, name: n, password: pw, pid: pid || null })).users);
      toast.success('Login added. Send them the app link, username and password.');
      setU(''); setN(''); setPw(''); setPid('');
    } catch (x) { setErr((x as Error).message); }
    setBusy(false);
  };
  const patch = async (body: object, msg?: string) => {
    try { setUsers((await api('users', body, 'PATCH')).users); if (msg) toast.success(msg); return true; } catch (x) { toast.error((x as Error).message); return false; }
  };
  const reset = async (username: string) => {
    const next = Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
    if (await patch({ username, password: next })) {
      await copyText(next, true);
      toast.success(`New password for ${username}: ${next} (copied)`, { duration: 15000 });
    }
  };
  const remove = async (username: string) => {
    try { setUsers((await api('users', { username }, 'DELETE')).users); toast.success('Login removed'); } catch (x) { toast.error((x as Error).message); }
  };

  return (
    <Card icon={Lock01} title="Logins" desc="Friends you add can see everything and add or edit expenses. Only you manage people, rates, logins and Gmail. Passwords are stored as bcrypt hashes." onSubmit={add}
      footer={<Button type="submit" size="sm" iconLeading={UserPlus01} isLoading={busy}>Add login</Button>}>
      {loadErr && <p className="text-sm text-error-primary">{loadErr}</p>}
      {!users && !loadErr && <p className="text-sm text-tertiary">Loading…</p>}
      {users && (
        <ul className="divide-y divide-secondary rounded-lg ring-1 ring-secondary">
          {users.map((x) => (
            <li key={x.username} className="flex flex-wrap items-center gap-3 px-3 py-3">
              <Avatar size="sm" initials={initials(x.name)} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-sm font-semibold text-primary">{x.name}{x.role === 'owner' && <Badge size="sm" color="brand">Owner</Badge>}</p>
                <p className="text-sm text-tertiary">{x.username}</p>
              </div>
              {x.role === 'owner' ? (
                <span className="text-sm text-tertiary">{pname('me')}</span>
              ) : (
                <>
                  <NativeSelect aria-label="Person" size="sm" className="w-36" value={x.pid || ''} onChange={(e) => patch({ username: x.username, pid: e.target.value || null }, 'Saved')}
                    options={[{ label: 'None', value: '' }, ...friends.map((p) => ({ label: p.name, value: p.id }))]} />
                  <Button size="sm" color="secondary" onClick={() => reset(x.username)}>New password</Button>
                  <ConfirmButton size="sm" color="tertiary-destructive" onConfirm={() => remove(x.username)}>Remove</ConfirmButton>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="pt-2 text-sm font-semibold text-primary">Add a login</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Username" value={u} onChange={setU} autoComplete="off" />
        <Input label="Name" value={n} onChange={setN} />
        <Input label="Password" hint="8 or more characters" type="password" value={pw} onChange={setPw} autoComplete="new-password" />
        <NativeSelect label="This is" value={pid} onChange={(e) => setPid(e.target.value)} options={[{ label: 'Not on the trip list', value: '' }, ...friends.map((p) => ({ label: p.name, value: p.id }))]} />
      </div>
      {err && <p role="alert" className="text-sm text-error-primary">{err}</p>}
    </Card>
  );
}

function PasswordCard() {
  const [cur, setCur] = useState(''); const [next, setNext] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await api('password', { current: cur, next }); toast.success('Password changed. Other devices are logged out.'); setCur(''); setNext(''); }
    catch (x) { setErr((x as Error).message); }
    setBusy(false);
  };
  return (
    <Card icon={Key01} title="My password" onSubmit={save} footer={<Button type="submit" size="sm" color="secondary" isLoading={busy}>Change password</Button>}>
      <Input label="Current password" type="password" value={cur} onChange={setCur} autoComplete="current-password" />
      <Input label="New password" hint="8 or more characters" type="password" value={next} onChange={setNext} autoComplete="new-password" />
      {err && <p role="alert" className="text-sm text-error-primary">{err}</p>}
    </Card>
  );
}
