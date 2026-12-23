import { useState } from 'react';
import { XClose } from '@untitledui/icons';
import { Button } from '@/components/base/buttons/button';
import { promptInstall, useInstall } from '@/lib/install';
import { CARD } from '@/ui/card';
import { KoriMark } from '@/ui/logo';
import { cx } from '@/utils/cx';

const seen = () => { try { return localStorage.getItem('installHidden') === '1'; } catch { return true; } };

export function InstallSteps() {
  const way = useInstall();
  if (way === 'installed') return <p className="text-sm text-secondary">You're using the installed app.</p>;
  if (way === 'prompt') return <p className="text-sm text-secondary">Press <b className="font-semibold text-primary">Install</b> and Kori gets its own icon and opens full screen.</p>;
  return (
    <ol className="list-decimal space-y-1 pl-5 text-sm text-secondary">
      {way === 'ios' ? (
        <>
          <li>Open this page in <b className="font-semibold text-primary">Safari</b>.</li>
          <li>Tap the <b className="font-semibold text-primary">Share</b> button, then <b className="font-semibold text-primary">Add to Home Screen</b>.</li>
          <li>Open Kori from the new icon and log in once.</li>
        </>
      ) : (
        <>
          <li>Open this page in <b className="font-semibold text-primary">Chrome</b> or <b className="font-semibold text-primary">Edge</b>.</li>
          <li>Open the browser menu and pick <b className="font-semibold text-primary">Install app</b> or <b className="font-semibold text-primary">Add to Home screen</b>.</li>
        </>
      )}
    </ol>
  );
}

/** Shown on Home until installed or closed. The same steps stay in Settings. */
export function InstallBanner() {
  const way = useInstall();
  const [hidden, setHidden] = useState(seen);
  const [steps, setSteps] = useState(false);
  if (hidden || way === 'installed') return null;
  const hide = () => { setHidden(true); try { localStorage.setItem('installHidden', '1'); } catch { /* private mode */ } };
  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 md:px-8" data-testid="install-banner">
      <div className={cx(CARD, 'flex flex-col gap-3 p-4')}>
        <div className="flex items-center gap-3">
          <KoriMark className="size-10 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-primary">Get the Kori app</p>
            <p className="text-sm text-tertiary">Full screen, opens offline</p>
          </div>
          {!steps && <Button size="sm" color="secondary" onClick={() => (way === 'prompt' ? promptInstall() : setSteps(true))}>{way === 'prompt' ? 'Install' : 'Show how'}</Button>}
          <Button size="sm" color="tertiary" iconLeading={XClose} aria-label="Close" onClick={hide} />
        </div>
        {steps && <InstallSteps />}
      </div>
    </div>
  );
}
