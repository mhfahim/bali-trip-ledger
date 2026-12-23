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
/**
 * A category keeps its colour whatever its rank. There are eight colours that stay apart for everyone,
 * so bills share one with home, and education is grey with other.
 */
export const SLICES: { id: string; label: string; color: string; cats: Cat[] }[] = [
  { id: 'home', label: 'Bills and home', color: 'var(--cat-1)', cats: ['bills', 'home'] },
  { id: 'food', label: CAT.food.label, color: 'var(--cat-2)', cats: ['food'] },
  { id: 'groceries', label: CAT.groceries.label, color: 'var(--cat-3)', cats: ['groceries'] },
  { id: 'transport', label: CAT.transport.label, color: 'var(--cat-4)', cats: ['transport'] },
  { id: 'shopping', label: CAT.shopping.label, color: 'var(--cat-5)', cats: ['shopping'] },
  { id: 'health', label: CAT.health.label, color: 'var(--cat-6)', cats: ['health'] },
  { id: 'travel', label: CAT.travel.label, color: 'var(--cat-7)', cats: ['travel'] },
  { id: 'fun', label: CAT.fun.label, color: 'var(--cat-8)', cats: ['fun'] },
  { id: 'other', label: 'Education and other', color: 'var(--cat-0)', cats: ['education', 'other'] },
];
export const catColor = (c: Cat) => SLICES.find((s) => s.cats.includes(c))!.color;

export const CAT_OPTIONS = CATS.map((c) => ({ label: CAT[c].label, value: c }));

export function CatIcon({ cat, className }: { cat: Cat; className?: string }) {
  const I = CAT[cat].icon;
  return <I className={className} />;
}
