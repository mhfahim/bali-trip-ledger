import type { FocusEvent, FormEvent, ReactNode } from 'react';
import { XClose } from '@untitledui/icons';
import { Dialog, Modal, ModalOverlay } from '@/components/application/modals/modal';
import { FeaturedIcon } from '@/components/foundations/featured-icon/featured-icon';
import { Button } from '@/components/base/buttons/button';
import type { FC } from 'react';

/** Keep the focused field above the phone keyboard. */
function keepInView(ev: FocusEvent<HTMLElement>) {
  const t = ev.target;
  if (!t.matches('input, textarea, select')) return;
  setTimeout(() => {
    const vv = window.visualViewport; const r = t.getBoundingClientRect();
    if (vv && (r.bottom > vv.height - 12 || r.top < 0)) t.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, 320);
}

/**
 * Untitled UI modal layout: icon, title, scrollable body, sticky footer.
 * On phones it fills the visible screen (the part above the keyboard) and only the body scrolls,
 * so typing never pushes the form off screen.
 */
export function FormModal({ title, description, icon, onClose, onSubmit, children, footer }: {
  title: string; description?: string; icon: FC<{ className?: string }>; onClose: () => void;
  onSubmit: (e: FormEvent) => void; children: ReactNode; footer: ReactNode;
}) {
  return (
    <ModalOverlay isOpen isDismissable onOpenChange={(open) => { if (!open) onClose(); }} className="max-sm:items-start max-sm:px-0 max-sm:[--modal-pb:0px] max-sm:[--modal-pt:0px]">
      <Modal className="bg-primary_alt max-sm:h-(--visual-viewport-height) max-sm:overflow-hidden max-sm:rounded-none sm:max-w-xl">
        <Dialog aria-label={title} className="max-sm:h-full max-sm:overflow-hidden">
          <form onSubmit={onSubmit} noValidate className="flex w-full flex-col max-sm:h-full">
            <div className="flex shrink-0 items-start gap-4 px-4 pt-5 max-sm:border-b max-sm:border-secondary max-sm:pt-[max(16px,env(safe-area-inset-top))] max-sm:pb-3 sm:px-6 sm:pt-6">
              <FeaturedIcon icon={icon} color="brand" theme="light" size="lg" className="max-sm:hidden" />
              <div className="flex-1">
                <h2 className="text-lg font-semibold text-primary">{title}</h2>
                {description && <p className="mt-1 text-sm text-tertiary">{description}</p>}
              </div>
              <Button color="tertiary" size="sm" iconLeading={XClose} aria-label="Close" onClick={onClose} className="-mt-1 -mr-2" />
            </div>
            <div onFocus={keepInView} className="flex flex-col gap-5 px-4 py-5 max-sm:min-h-0 max-sm:flex-1 max-sm:overflow-y-auto max-sm:overscroll-contain sm:px-6">{children}</div>
            <div className="sticky bottom-0 flex shrink-0 flex-wrap items-center gap-3 border-t border-secondary bg-primary_alt px-4 py-3 max-sm:pb-[max(12px,env(safe-area-inset-bottom))] sm:px-6 sm:py-4">{footer}</div>
          </form>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

/** Read-only sheet: header slot, scrollable body, sticky footer. Nothing gets focus that opens a keyboard. */
export function Sheet({ label, header, children, footer, onClose, wide }: {
  label: string; header: ReactNode; children: ReactNode; footer?: ReactNode; onClose: () => void; wide?: boolean;
}) {
  return (
    <ModalOverlay isOpen isDismissable onOpenChange={(open) => { if (!open) onClose(); }}>
      <Modal className={wide ? 'bg-primary_alt sm:max-w-2xl' : 'bg-primary_alt sm:max-w-xl'}>
        <Dialog aria-label={label}>
          <div className="flex w-full flex-col">
            <div className="relative px-4 pt-5 pr-14 sm:px-6 sm:pt-6 sm:pr-16">
              {header}
              <Button color="tertiary" size="sm" iconLeading={XClose} aria-label="Close" onClick={onClose} className="absolute top-4 right-3 sm:top-5 sm:right-4" />
            </div>
            <div className="flex flex-col gap-5 px-4 py-5 sm:px-6">{children}</div>
            {footer && <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-secondary bg-primary_alt px-4 py-4 sm:px-6">{footer}</div>}
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
