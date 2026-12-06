import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Button } from '@/components/base/buttons/button';

/** A destructive button that needs a second tap within 3 seconds. */
export function ConfirmButton({ children, onConfirm, ...rest }: { children: ReactNode; onConfirm: () => void } & Omit<React.ComponentProps<typeof Button>, 'onClick' | 'children'>) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 3000); return () => clearTimeout(t); }, [armed]);
  return <Button {...(rest as object)} onClick={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}>{armed ? 'Tap again to confirm' : children}</Button>;
}
