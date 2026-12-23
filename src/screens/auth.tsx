import { useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'sonner';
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
  const [reset, setReset] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [seed, setSeed] = useState(true);
  const [err, setErr] = useState(initialError || '');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    if (reset && password !== confirm) { setErr('The two new passwords do not match'); return; }
    setBusy(true);
    try {
      const body = { username, password };
      const r = reset ? await api('setup', { reset: true, code, password })
        : setup ? await api('setup', { ...body, code, name, seed }) : await api('login', body);
      setPassword(''); setConfirm('');
      if (reset) toast.success(`Password reset. Your username is ${r.user.username}.`, { duration: 10000 });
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
            <h1 className="text-display-xs font-semibold text-primary">{setup ? 'Set up Trip Ledger' : reset ? 'Reset owner password' : 'Log in to Trip Ledger'}</h1>
            <p className="text-md text-tertiary">
              {setup ? 'Create the owner login. Friends get their logins from you later.'
                : reset ? 'For the trip owner. Friends: ask the owner for a new password.'
                : 'Split card spends and see who owes what.'}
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
          {reset ? (
            <>
              <Input label="Setup code" hint="The SETUP_CODE in your Vercel project settings" value={code} onChange={setCode} autoComplete="off" />
              <Input label="New password" type="password" hint="At least 8 characters" value={password} onChange={setPassword} autoComplete="new-password" />
              <Input label="Repeat new password" type="password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
            </>
          ) : (
            <>
              <Input label="Username" value={username} onChange={setUsername} autoComplete="username" />
              <Input
                label="Password"
                type="password"
                hint={setup ? 'At least 8 characters' : undefined}
                value={password}
                onChange={setPassword}
                autoComplete={setup ? 'new-password' : 'current-password'}
              />
            </>
          )}
          {setup && <Checkbox isSelected={seed} onChange={setSeed} label="Start with the entries from my phone note" hint="3 Dec night and Kunjan's amounts" />}
          {err && <p role="alert" className="text-sm text-error-primary">{err}</p>}
        </div>
        <Button type="submit" size="lg" isLoading={busy} className="w-full">
          {setup ? 'Create owner login' : reset ? 'Reset password and log in' : 'Log in'}
        </Button>
        {!setup && (
          <div className="-mt-4 flex justify-center">
            <Button color="link-gray" size="sm" onClick={() => { setReset(!reset); setErr(''); setPassword(''); setConfirm(''); }}>
              {reset ? 'Back to log in' : 'Forgot password?'}
            </Button>
          </div>
        )}
      </form>
    </section>
  );
}
