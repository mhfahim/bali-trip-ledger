import { useState } from 'react';
import type { FormEvent } from 'react';
import { Plane } from '@untitledui/icons';
import { Button } from '@/components/base/buttons/button';
import { Checkbox } from '@/components/base/checkbox/checkbox';
import { Input } from '@/components/base/input/input';
import { FeaturedIcon } from '@/components/foundations/featured-icon/featured-icon';
import { BackgroundPattern } from '@/components/shared-assets/background-patterns';
import { api } from '@/lib/api';
import type { User } from '@/lib/money';

export function AuthScreen({ mode, onEnter, initialError }: { mode: 'login' | 'setup'; onEnter: (u: User) => void; initialError?: string }) {
  const setup = mode === 'setup';
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [seed, setSeed] = useState(true);
  const [err, setErr] = useState(initialError || '');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      const body = { username, password };
      const r = setup ? await api('setup', { ...body, code, name, seed }) : await api('login', body);
      setPassword('');
      onEnter(r.user);
    } catch (x) {
      setErr((x as Error).message);
    }
    setBusy(false);
  };

  return (
    <section className="relative flex min-h-dvh items-start justify-center overflow-hidden bg-primary px-4 py-12 sm:items-center sm:px-8">
      <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 max-sm:hidden">
        <BackgroundPattern pattern="grid" size="lg" className="text-border-secondary" />
      </div>
      <form onSubmit={submit} className="relative z-10 flex w-full max-w-90 flex-col gap-8" noValidate>
        <div className="flex flex-col items-center gap-6 text-center">
          <FeaturedIcon icon={Plane} color="brand" theme="light" size="xl" />
          <div className="flex flex-col gap-2">
            <h1 className="text-display-xs font-semibold text-primary">{setup ? 'Set up Trip Ledger' : 'Log in to Trip Ledger'}</h1>
            <p className="text-md text-tertiary">
              {setup ? 'Create the owner login. Friends get their logins from you later.' : 'Split card spends and see who owes what.'}
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-5">
          {setup && (
            <>
              <Input label="Setup code" hint="The SETUP_CODE you set in Vercel" value={code} onChange={setCode} autoComplete="off" isRequired hideRequiredIndicator />
              <Input label="Your name" placeholder="Fahim" value={name} onChange={setName} autoComplete="name" />
            </>
          )}
          <Input label="Username" value={username} onChange={setUsername} autoComplete="username" />
          <Input
            label="Password"
            type="password"
            hint={setup ? 'At least 8 characters' : undefined}
            value={password}
            onChange={setPassword}
            autoComplete={setup ? 'new-password' : 'current-password'}
          />
          {setup && <Checkbox isSelected={seed} onChange={setSeed} label="Start with the entries from my phone note" hint="3 Dec night and Kunjan's amounts" />}
          {err && <p role="alert" className="text-sm text-error-primary">{err}</p>}
        </div>
        <Button type="submit" size="lg" isLoading={busy} className="w-full">
          {setup ? 'Create owner login' : 'Log in'}
        </Button>
      </form>
    </section>
  );
}
