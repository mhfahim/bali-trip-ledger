import type { FC } from 'react';
import { Activity, Car01, DotsGrid, GraduationHat02, Home03, Plane, Receipt, ShoppingBag01, ShoppingCart01, Ticket01 } from '@untitledui/icons';
import { CATS } from '../../lib/cats.js';
import type { Cat } from '../../lib/cats.js';

/** Fork and knife, drawn to match the Untitled UI line icons (which have no food icon). */
const Utensils: FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M7 11v10M4 3v4a3 3 0 0 0 6 0V3M7 3v4M17 14v7M17 14h3V6c0-1.9-1.2-3-3-3v11Z" />
  </svg>
);

export const CAT: Record<Cat, { label: string; icon: FC<{ className?: string }> }> = {
  food: { label: 'Food and drinks', icon: Utensils },
  groceries: { label: 'Groceries', icon: ShoppingCart01 },
  transport: { label: 'Transport', icon: Car01 },
  shopping: { label: 'Shopping', icon: ShoppingBag01 },
  bills: { label: 'Bills', icon: Receipt },
  home: { label: 'Home and rent', icon: Home03 },
  health: { label: 'Health', icon: Activity },
  fun: { label: 'Fun', icon: Ticket01 },
  travel: { label: 'Travel and stay', icon: Plane },
  education: { label: 'Education', icon: GraduationHat02 },
  other: { label: 'Other', icon: DotsGrid },
};
export const CAT_OPTIONS = CATS.map((c) => ({ label: CAT[c].label, value: c }));

export function CatIcon({ cat, className }: { cat: Cat; className?: string }) {
  const I = CAT[cat].icon;
  return <I className={className} />;
}
