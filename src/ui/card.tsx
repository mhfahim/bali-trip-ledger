import type { ReactNode } from 'react';
import { cx } from '@/utils/cx';

/** Untitled UI card surface (Figma: "_Integration card"): bg-primary_alt, border-secondary, rounded-xl, shadow-xs. */
export const CARD = 'rounded-xl border border-secondary bg-primary_alt shadow-xs';

/** Card with a section header and an optional footer row, as in the Untitled UI settings pages. */
export function Panel({ title, sub, action, footer, children, className, bodyClassName, ...rest }: {
  title?: ReactNode; sub?: ReactNode; action?: ReactNode; footer?: ReactNode; children?: ReactNode;
  className?: string; bodyClassName?: string; 'data-testid'?: string;
}) {
  return (
    <section className={cx(CARD, 'flex flex-col overflow-hidden', className)} {...rest}>
      {(title || action) && (
        <div className="flex items-start justify-between gap-3 border-b border-secondary px-4 py-4 md:px-5">
          <div className="min-w-0">
            {title && <h2 className="text-md font-semibold text-primary">{title}</h2>}
            {sub && <p className="mt-0.5 text-sm text-tertiary">{sub}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={cx('flex-1', bodyClassName)}>{children}</div>
      {footer && <div className="flex items-center justify-end gap-3 border-t border-secondary px-4 py-3 md:px-5">{footer}</div>}
    </section>
  );
}

/** One labelled value in a bordered grid cell (Marlow-style detail grid). */
export function Field({ label, children, icon }: { label: string; children: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 px-4 py-3">
      <span className="flex items-center gap-1.5 text-xs font-medium text-tertiary">{icon}{label}</span>
      <span className="min-w-0 truncate text-sm font-medium text-primary">{children}</span>
    </div>
  );
}
