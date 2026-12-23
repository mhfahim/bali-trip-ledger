import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Copy01, File06, Key01, Link01, Lock01, Mail01, LogOut01, Phone01, Share04, SunSetting01, Trash01, UserPlus01, Users01, XClose } from '@untitledui/icons';
import type { FC } from 'react';
import { toast } from 'sonner';
import { useApp } from '@/app-context';
import { copyText } from '@/lib/copy';
import { Button } from '@/components/base/buttons/button';
import { Input } from '@/components/base/input/input';
import { TextArea } from '@/components/base/textarea/textarea';
import { StatementsList } from '@/ui/statements-list';
import { NativeSelect } from '@/components/base/select/select-native';
import { Avatar } from '@/components/base/avatar/avatar';
import { FeaturedIcon } from '@/components/foundations/featured-icon/featured-icon';
import { api } from '@/lib/api';
import { bookCurs, conv, fmt, initials, isSolo, uid } from '@/lib/money';
import type { Cur, Person, User } from '@/lib/money';
import { CURS, perUsd } from '../../lib/currency.js';
import { promptInstall, useInstall } from '@/lib/install';
import { KIND } from '@/ui/book-switcher';
import { InstallSteps } from '@/ui/install';
import { curOptions } from './book-modal';
import { num } from '@/lib/view';
import { ConfirmButton } from '@/ui/confirm-button';
import { SoftTag } from '@/ui/soft-tag';
import { CARD } from '@/ui/card';
import { cx } from '@/utils/cx';
import { ChoiceChips } from '@/ui/chips';
import { useTheme, type ThemePref } from '@/lib/theme';

function Card({ icon, title, desc, children, footer, onSubmit, id }: { icon: FC<{ className?: string }>; title: string; desc?: ReactNode; children?: ReactNode; footer?: ReactNode; onSubmit?: (e: FormEvent) => void; id?: string }) {
  const body = (
    <>
      <div className={cx('flex items-start gap-4 px-4 pt-5 md:px-6', !children && 'pb-5')}>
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
  const cls = cx(CARD, 'flex flex-col');
  return onSubmit ? <form id={id} className={cls} onSubmit={onSubmit} noValidate>{body}</form> : <section id={id} className={cls}>{body}</section>;
}

export function Setup() {
  const { S, isOwner, book } = useApp();
  const group = 'grid gap-6 lg:grid-cols-2';
  const h = 'text-lg font-semibold text-primary';
  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-4" aria-label="This book">
        <h2 className={h}>{S.meta.trip.name || 'This book'}</h2>
        <div className={group}>
          <BookCard />
          <PeopleCard />
          {!isSolo(S) && <StatementsCard />}
          {isOwner && <InviteCard />}
          {isOwner && book !== 'main' && <DeleteCard />}
        </div>
      </section>
      <section className="flex flex-col gap-4" aria-label="Kori">
        <h2 className={h}>Kori</h2>
        <div className={group}>
          <InstallCard />
          {isOwner && <GmailCard />}
          {isOwner && <LoginsCard />}
          <PasswordCard />
          <AppearanceCard />
        </div>
      </section>
    </div>
  );
}

function InstallCard() {
  const way = useInstall();
  return (
    <Card icon={Phone01} title="Kori on your phone" desc="Its own icon, full screen, and it opens without a connection."
      footer={way === 'prompt' ? <Button size="sm" onClick={promptInstall}>Install</Button> : undefined}>
      <InstallSteps />
    </Card>
  );
}

function DeleteCard() {
  const { S, deleteBook } = useApp();
  const n = S.entries.length;
  return (
    <Card icon={Trash01} title="Delete this book" desc={`Removes ${S.meta.trip.name} and ${n === 1 ? 'its 1 expense' : `its ${n} expenses`} for everyone in it. This can't be undone. Card alerts saved here go back to review.`}
      footer={<ConfirmButton size="sm" color="secondary-destructive" iconLeading={Trash01} armedLabel="Tap again to delete" onConfirm={deleteBook}>Delete book</ConfirmButton>} />
  );
}

function BookCard() {
  const { S, op, isOwner } = useApp();
  const t = S.meta.trip; const r = S.meta.rates;
  const [name, setName] = useState(t.name || '');
  const [from, setFrom] = useState(t.from || '');
  const [to, setTo] = useState(t.to || '');
  const [curs, setCurs] = useState<Cur[]>(() => bookCurs(S).filter((c) => c !== 'USD'));
  const [rate, setRate] = useState<Partial<Record<Cur, string>>>(() => Object.fromEntries(CURS.map((c) => [c, String(perUsd(r, c))])));
  const kind = S.meta.kind;
  const [eblBdt, setEblBdt] = useState(r.eblBdt ? String(r.eblBdt) : '');
  const dis = !isOwner;
  const save = (e: FormEvent) => {
    e.preventDefault();
    const n = (c: Cur) => num(rate[c] || '');
    const more = Object.fromEntries(curs.filter((c) => !['BDT', 'IDR', 'SGD'].includes(c)).map((c) => [c, n(c) || 0]));
    op([{ t: 'meta.put', m: { trip: { name, from, to }, curs: [...curs, 'USD'], rates: { usdBdt: n('BDT'), usdIdr: n('IDR'), usdSgd: n('SGD'), more, eblBdt: eblBdt.trim() ? num(eblBdt) : null } } }], 'Saved');
  };
  return (
    <Card icon={KIND[kind].icon} title="Name and exchange rates" desc="Rates turn other currencies into BDT and USD until you type the exact card charge on an expense." onSubmit={save}
      footer={isOwner ? <Button type="submit" size="sm">Save</Button> : undefined}>
      <Input label="Book name" value={name} onChange={setName} isDisabled={dis} />
      {kind !== 'daily' && <div className="grid gap-4 sm:grid-cols-2">
        <Input label="First day" type="date" value={from} onChange={setFrom} isDisabled={dis} />
        <Input label="Last day" hint="Optional" type="date" value={to} onChange={setTo} isDisabled={dis} />
      </div>}
      <div className="grid gap-4 sm:grid-cols-2">
        {curs.map((c) => (
          <div key={c} className="flex items-end gap-1">
            <Input label={`1 USD in ${c}`} inputMode="decimal" value={rate[c] || ''} onChange={(v) => setRate((x) => ({ ...x, [c]: v }))} isDisabled={dis} />
            {isOwner && c !== 'BDT' && <Button size="sm" color="tertiary" iconLeading={XClose} aria-label={`Stop using ${c}`} onClick={() => setCurs((x) => x.filter((y) => y !== c))} />}
          </div>
        ))}
        {isOwner && (
          <NativeSelect label="Add a currency" value="" onChange={(e) => { const c = e.target.value as Cur; if (c) setCurs((x) => [...x, c]); }}
            options={[{ label: 'Pick one', value: '' }, ...curOptions(CURS.filter((c) => c !== 'USD' && !curs.includes(c)))]} />
        )}
        <Input label="EBL card bill rate: 1 USD in BDT" placeholder="125" hint="From your EBL card bill. New EBL expenses start with this rate. Saved ones keep their own, so changing it later leaves them alone." inputMode="decimal" value={eblBdt} onChange={setEblBdt} isDisabled={dis} />
      </div>
      <p className="text-sm text-tertiary">A currency you add starts with a rough rate, so check it once.{curs.length > 1 && ` With the saved rates, ${curs.filter((c) => c !== 'BDT').slice(0, 3).map((c) => { const a = perUsd(r, c) > 500 ? 10000 : 100; return `${fmt(a, c)} ≈ ${fmt(conv(S, a, c, 'BDT'), 'BDT')}`; }).join(' · ')}.`}</p>
    </Card>
  );
}

function StatementsCard() {
  const { S, op, isOwner } = useApp();
  const [payTo, setPayTo] = useState(S.meta.payTo || '');
  const save = (e: FormEvent) => { e.preventDefault(); op([{ t: 'meta.put', m: { payTo } }], 'Payment details saved'); };
  return (
    <Card id="statements" icon={File06} title="Payment statements" onSubmit={isOwner ? save : undefined}
      desc="A PDF for each friend with every expense between you two and what they owe, in BDT only. Share it on WhatsApp or save it."
      footer={isOwner ? <Button type="submit" size="sm" color="secondary">Save payment details</Button> : undefined}>
      <StatementsList className="flex flex-col divide-y divide-secondary overflow-hidden rounded-lg border border-secondary" />
      {isOwner && (
        <TextArea label="Pay to (printed on statements)" rows={6} value={payTo} onChange={setPayTo} textAreaClassName="font-mono text-sm"
          placeholder={'Bank Name: \nAccount Name: \nAccount Number: \nBranch Name: \nRouting Number: '}
          hint="One detail per line, as Label: value. Shown only on statements where someone owes you." />
      )}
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
    <Card icon={Users01} title="People" desc="Just you? Leave it as it is. With others, new expenses split between everyone here. Someone added later is not put into earlier expenses; edit an expense to include them."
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

function InviteCard() {
  const { S, book } = useApp();
  const at = `invite?book=${book}`;
  const [code, setCode] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api(at).then((r) => setCode(r.code)).catch(() => setCode(null)); }, []);
  const link = code ? `${location.origin}/#join=${code}` : '';
  const make = async () => { setBusy(true); try { setCode((await api(at, {})).code); } catch (x) { toast.error((x as Error).message); } setBusy(false); };
  const stop = async () => { try { setCode((await api(at, {}, 'DELETE')).code); toast.success('Invite link stopped'); } catch (x) { toast.error((x as Error).message); } };
  const share = async () => {
    const text = `Join ${S.meta.trip.name || 'our book'} on Kori and add what you pay:`;
    if (navigator.share) { try { await navigator.share({ title: 'Kori', text, url: link }); return; } catch { /* cancelled */ } }
    copyText(link);
  };
  const joined = new Set((S.members || []).map((m) => m.pid).filter(Boolean));
  const waiting = S.meta.people.filter((p) => !joined.has(p.id));
  return (
    <Card icon={Link01} title="Invite friends" desc="This link opens this book only; your other books stay private. Each friend picks their name, makes a login (or uses the one they have) and adds what they paid."
      footer={code ? (
        <>
          <ConfirmButton size="sm" color="tertiary-destructive" onConfirm={stop}>Stop this link</ConfirmButton>
          <span className="flex-1" />
          <Button size="sm" color="secondary" iconLeading={Copy01} onClick={() => copyText(link)}>Copy link</Button>
          <Button size="sm" iconLeading={Share04} onClick={share}>Share</Button>
        </>
      ) : <Button size="sm" iconLeading={Link01} isLoading={busy || code === undefined} onClick={make}>Create invite link</Button>}>
      {code && <Input aria-label="Invite link" value={link} isReadOnly size="sm" data-testid="invite-link" />}
      <div className="flex flex-wrap items-center gap-2 text-sm text-tertiary">
        {waiting.length ? <>No login yet: {waiting.map((p) => <SoftTag key={p.id} color="orange">{p.name}</SoftTag>)}</> : <SoftTag dot color="green">Everyone on the list has a login</SoftTag>}
      </div>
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
          ? <><SoftTag dot color="green">Connected</SoftTag><span className="text-tertiary">Last check {new Date(last.at).toLocaleString()}, {last.added} new</span></>
          : <SoftTag dot color="gray">Not connected yet</SoftTag>}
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
  const { S, pname, book } = useApp();
  const [users, setUsers] = useState<(User & { member?: boolean })[] | null>(null);
  const [loadErr, setLoadErr] = useState('');
  const [u, setU] = useState(''); const [n, setN] = useState(''); const [pw, setPw] = useState(''); const [pid, setPid] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api(`users?book=${book}`).then((r) => setUsers(r.users)).catch((e) => setLoadErr(e.message)); }, []);
  const friends = S.meta.people.filter((p) => p.id !== 'me');

  const add = async (e: FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      setUsers((await api('users', { book, username: u, name: n, password: pw, pid: pid || null })).users);
      toast.success('Login added. Send them the app link, username and password.');
      setU(''); setN(''); setPw(''); setPid('');
    } catch (x) { setErr((x as Error).message); }
    setBusy(false);
  };
  const patch = async (body: object, msg?: string) => {
    try { setUsers((await api('users', { book, ...body }, 'PATCH')).users); if (msg) toast.success(msg); return true; } catch (x) { toast.error((x as Error).message); return false; }
  };
  const reset = async (username: string) => {
    const next = Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
    if (await patch({ username, password: next })) {
      await copyText(next, true);
      toast.success(`New password for ${username}: ${next} (copied)`, { duration: 15000 });
    }
  };
  const remove = async (username: string) => {
    try { setUsers((await api('users', { book, username }, 'DELETE')).users); toast.success('Login removed'); } catch (x) { toast.error((x as Error).message); }
  };

  return (
    <Card icon={Lock01} title="Logins" desc="Friends see only the books they are in, and can add or edit expenses there. The menu next to a name sets who they are in the book you have open. Only you manage people, rates, logins and Gmail." onSubmit={add}
      footer={<Button type="submit" size="sm" iconLeading={UserPlus01} isLoading={busy}>Add login</Button>}>
      {loadErr && <p className="text-sm text-error-primary">{loadErr}</p>}
      {!users && !loadErr && <p className="text-sm text-tertiary">Loading…</p>}
      {users && (
        <ul className="divide-y divide-secondary rounded-lg ring-1 ring-secondary">
          {users.map((x) => (
            <li key={x.username} className="flex flex-wrap items-center gap-3 px-3 py-3">
              <Avatar size="sm" initials={initials(x.name)} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-sm font-semibold text-primary">{x.name}{x.role === 'owner' && <SoftTag color="blue">Owner</SoftTag>}</p>
                <p className="text-sm text-tertiary">{x.username}</p>
              </div>
              {x.role === 'owner' ? (
                <span className="text-sm text-tertiary">{pname('me')}</span>
              ) : (
                <>
                  <NativeSelect aria-label="Person" size="sm" className="w-36" value={!x.member ? '-' : x.pid || ''} onChange={(e) => patch({ username: x.username, pid: e.target.value === '-' ? false : e.target.value || null }, 'Saved')}
                    options={[{ label: 'Not in this book', value: '-' }, { label: 'In it, no name', value: '' }, ...friends.map((p) => ({ label: p.name, value: p.id }))]} />
                  <Button size="sm" color="secondary" onClick={() => reset(x.username)}>New password</Button>
                  <ConfirmButton size="sm" color="tertiary-destructive" onConfirm={() => remove(x.username)}>Delete</ConfirmButton>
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
        <NativeSelect label="This is" value={pid} onChange={(e) => setPid(e.target.value)} options={[{ label: 'Not on the list', value: '' }, ...friends.map((p) => ({ label: p.name, value: p.id }))]} />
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

function AppearanceCard() {
  const { pref, setPref } = useTheme();
  const { logout } = useApp();
  return (
    <Card icon={SunSetting01} title="Appearance" desc="Light or dark, just for this device. System follows your phone or computer setting."
      footer={<Button size="sm" color="secondary" iconLeading={LogOut01} onClick={logout}>Log out</Button>}>
      <ChoiceChips<ThemePref> label="Appearance" value={pref} onChange={setPref}
        options={[{ id: 'system', label: 'System' }, { id: 'light', label: 'Light' }, { id: 'dark', label: 'Dark' }]} />
    </Card>
  );
}
