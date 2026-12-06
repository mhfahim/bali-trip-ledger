import type { FormEvent, ReactNode } from 'react';
import { XClose } from '@untitledui/icons';
import { Dialog, Modal, ModalOverlay } from '@/components/application/modals/modal';
import { FeaturedIcon } from '@/components/foundations/featured-icon/featured-icon';
import type { FC } from 'react';

/** Untitled UI modal layout: icon, title, scrollable body, sticky footer. */
export function FormModal({ title, description, icon, onClose, onSubmit, children, footer }: {
  title: string; description?: string; icon: FC<{ className?: string }>; onClose: () => void;
  onSubmit: (e: FormEvent) => void; children: ReactNode; footer: ReactNode;
}) {
  return (
    <ModalOverlay isOpen isDismissable onOpenChange={(open) => { if (!open) onClose(); }}>
      <Modal className="sm:max-w-xl">
        <Dialog aria-label={title}>
          <form onSubmit={onSubmit} noValidate className="flex w-full flex-col">
            <div className="flex items-start gap-4 px-4 pt-5 sm:px-6 sm:pt-6">
              <FeaturedIcon icon={icon} color="gray" theme="modern" size="lg" className="max-sm:hidden" />
              <div className="flex-1">
                <h2 className="text-lg font-semibold text-primary">{title}</h2>
                {description && <p className="mt-1 text-sm text-tertiary">{description}</p>}
              </div>
            </div>
            <div className="flex flex-col gap-5 px-4 py-5 sm:px-6">{children}</div>
            <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-secondary bg-primary px-4 py-4 sm:px-6">{footer}</div>
          </form>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
