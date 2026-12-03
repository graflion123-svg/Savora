import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<ModalSize, string> = {
  sm: 'w-[min(92dvw,26rem)]',
  md: 'w-[min(92dvw,32rem)]',
  lg: 'w-[min(95dvw,46rem)]',
  xl: 'w-[min(96dvw,62rem)]',
};

const MD_SIZE_CLASSES: Record<ModalSize, string> = {
  sm: 'md:w-[min(92dvw,26rem)]',
  md: 'md:w-[min(92dvw,32rem)]',
  lg: 'md:w-[min(95dvw,46rem)]',
  xl: 'md:w-[min(96dvw,62rem)]',
};

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  size?: ModalSize;
  bottomSheetOnMobile?: boolean;
  children: React.ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  size = 'md',
  bottomSheetOnMobile = false,
  children,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className={
        bottomSheetOnMobile
          ? `fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none h-[76dvh] max-h-[85dvh] rounded-t-3xl rounded-b-none border-t border-x border-b-0 border-theme bg-theme-surface text-theme-primary p-0 shadow-2xl backdrop:bg-black/60 open:flex open:flex-col md:static md:m-auto ${MD_SIZE_CLASSES[size]} md:h-auto md:max-h-[85dvh] md:rounded-2xl md:border`
          : `m-auto ${SIZE_CLASSES[size]} rounded-2xl border border-theme bg-theme-surface text-theme-primary p-0 shadow-2xl backdrop:bg-black/60`
      }
    >
      {bottomSheetOnMobile && (
        <div className="md:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
          <div className="h-1.5 w-11 rounded-full bg-theme-muted" aria-hidden="true" />
        </div>
      )}
      <div className="flex items-center justify-between border-b border-theme px-5 py-3.5 sm:py-4 shrink-0">
        <h2 id={titleId} className="text-base sm:text-lg font-semibold text-theme-primary">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="rounded-lg p-1.5 text-theme-muted hover:bg-theme-muted hover:text-theme-primary cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div
        className={
          bottomSheetOnMobile
            ? 'flex-1 min-h-0 flex flex-col overflow-hidden p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6'
            : 'p-5 sm:p-6 max-h-[85dvh] overflow-y-auto overscroll-contain'
        }
      >
        {children}
      </div>
    </dialog>
  );
}
