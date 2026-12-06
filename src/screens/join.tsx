import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Users01 } from '@untitledui/icons';
import { Button } from '@/components/base/buttons/button';
import { Input } from '@/components/base/input/input';
import { RadioButton, RadioGroup } from '@/components/base/radio-buttons/radio-buttons';
import { FeaturedIcon } from '@/components/foundations/featured-icon/featured-icon';
import { LoadingIndicator } from '@/components/application/loading-indicator/loading-indicator';
import { api } from '@/lib/api';
import type { User } from '@/lib/money';

type Info = { trip: string; people: { id: string; name: string; taken: boolean }[] };
const NEW = '__new';

/** A friend opens the owner's invite link, says who they are and makes a login. */
export function JoinScreen({ code, onEnter, onLogin }: { code: string; onEnter: (u: User) => void; onLogin: () => void }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [loadErr, setLoadErr] = useState('');
  const [who, setWho] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Info>('join?code=' + encodeURIComponent(code)).then((i) => {
      setInfo(i);
      const open = i.people.filter((p) => !p.taken);
      setWho(open[0]?.id ?? NEW);
    }).catch((e) => setLoadErr(e.message));
  }, [code]);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const r = await api('join', { code, username, password, ...(who === NEW ? { name } : { pid: who }) });
      history.replaceState(null, '', location.pathname + '#ledger');
      onEnter(r.user);
    } catch (x) { setErr((x as Error).message); }
    setBusy(false);
  };

  return (
    <section className="flex min-h-dvh items-start justify-center bg-primary px-4 py-12 sm:items-center">
      <div className="flex w-full max-w-100 flex-col gap-8">
        <div className="flex flex-col items-center gap-5 text-center">
          <FeaturedIcon icon={Users01} color="gray" theme="modern" size="xl" />
          <div className="flex flex-col gap-2">
            <h1 className="text-display-xs font-semibold text-primary">{info ? `Join ${info.trip}` : 'Join the trip'}</h1>
            <p className="text-md text-tertiary">Add what you pay. Everyone sees the same balances and who owes whom.</p>
          </div>
        </div>
        {loadErr ? (
          <div className="flex flex-col gap-4 text-center">
            <p className="text-sm text-error-primary">{loadErr}</p>
            <Button color="secondary" onClick={onLogin}>I already have a login</Button>
          </div>
        ) : !info ? (
          <div className="flex justify-center"><LoadingIndicator type="line-simple" size="sm" /></div>
        ) : (
          <form onSubmit={submit} noValidate className="flex flex-col gap-6">
            <RadioGroup aria-label="Who are you?" value={who} onChange={setWho} className="gap-3">
              <p className="text-sm font-medium text-secondary">Who are you?</p>
              {info.people.map((p) => (
                <RadioButton key={p.id} value={p.id} isDisabled={p.taken} label={p.name} hint={p.taken ? 'Already has a login' : undefined} />
              ))}
              <RadioButton value={NEW} label="I'm not on the list" />
            </RadioGroup>
            {who === NEW && <Input label="Your name" value={name} onChange={setName} autoComplete="name" />}
            <Input label="Pick a username" value={username} onChange={setUsername} autoComplete="username" />
            <Input label="Pick a password" hint="8 or more characters" type="password" value={password} onChange={setPassword} autoComplete="new-password" />
            {err && <p role="alert" className="text-sm text-error-primary">{err}</p>}
            <Button type="submit" size="lg" isLoading={busy}>Join</Button>
            <Button color="link-gray" size="sm" onClick={onLogin}>I already have a login</Button>
          </form>
        )}
      </div>
    </section>
  );
}
