import type { ReactNode } from 'react';
import { cx } from '@/utils/cx';

/** Quiet, borderless tags in the style of Notion and Zoho: a soft tint, no ring. */
const TINT = {
  gray: 'bg-utility-neutral-100 text-utility-neutral-700',
  blue: 'bg-utility-blue-50 text-utility-blue-700',
  sky: 'bg-utility-sky-50 text-utility-sky-700',
  green: 'bg-utility-green-50 text-utility-green-700',
  orange: 'bg-utility-orange-50 text-utility-orange-700',
  red: 'bg-utility-red-50 text-utility-red-700',
  purple: 'bg-utility-purple-50 text-utility-purple-700',
  yellow: 'bg-utility-yellow-50 text-utility-yellow-700',
} as const;
const DOT = {
  gray: 'bg-utility-neutral-500', blue: 'bg-utility-blue-500', sky: 'bg-utility-sky-500', green: 'bg-utility-green-500',
  orange: 'bg-utility-orange-500', red: 'bg-utility-red-500', purple: 'bg-utility-purple-500', yellow: 'bg-utility-yellow-500',
} as const;
export type TagTint = keyof typeof TINT;

export function SoftTag({ color = 'gray', dot, pill, children, className }: { color?: TagTint; dot?: boolean; pill?: boolean; children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex max-w-full items-center gap-1.5 px-1.5 py-0.5 text-xs font-medium whitespace-nowrap', pill ? 'rounded-full px-2' : 'rounded-[5px]', TINT[color], className)}>
      {dot && <span aria-hidden className={cx('size-1.5 shrink-0 rounded-full', DOT[color])} />}
      <span className="truncate">{children}</span>
    </span>
  );
}

export const CARD_TINT: Record<string, TagTint> = { ebl: 'blue', city: 'purple', cash: 'yellow', other: 'gray' };
