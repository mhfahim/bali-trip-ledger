import { createContext, useContext } from 'react';
import type { Entry, Pay, Shown, State, User } from '@/lib/money';

export interface Op { t: string; [k: string]: unknown }

export interface AppCtx {
  S: State;
  me: User;
  D: Shown;
  setD: (d: Shown) => void;
  /** Send changes to the server; shows a toast with an optional Undo. */
  op: (ops: Op[], okMsg?: string, undo?: () => void) => Promise<boolean>;
  refresh: () => Promise<void>;
  /** The ledger person who is "you" for this login. */
  P: string;
  pname: (id: string) => string;
  youName: (id: string) => string;
  isOwner: boolean;
  openEntry: (e?: Partial<Entry>, fromMail?: boolean) => void;
  openPay: (p?: Pay, withPerson?: string) => void;
  showPerson: (id: string) => void;
}

export const Ctx = createContext<AppCtx | null>(null);
export const useApp = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp outside provider');
  return c;
};
