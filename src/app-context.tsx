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
  /** The open book, changing it, and starting or deleting one. */
  book: string;
  openBook: (id: string) => void;
  newBook: () => void;
  deleteBook: () => Promise<boolean>;
  openEntry: (e?: Partial<Entry>, fromMail?: boolean) => void;
  openPay: (p?: Pay, withPerson?: string) => void;
  showPerson: (id: string) => void;
  /** Read-only details of one expense; Edit is a step from there. */
  viewEntry: (id: string) => void;
  /** A person's paid, share and balance, and why their share differs from someone else's. */
  viewPerson: (id: string) => void;
  logout: () => void;
}

export const Ctx = createContext<AppCtx | null>(null);
export const useApp = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp outside provider');
  return c;
};
