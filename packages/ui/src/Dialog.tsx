import { useEffect, useId, useRef, type ReactNode } from 'react';

interface DialogProps {
  open: boolean;
  /** Called for every way of closing: the close button, Escape and a tap outside. */
  onClose: () => void;
  title: string;
  children: ReactNode;
}

/** A sheet from the bottom edge on a phone, and a centered window on a wider screen. */
export function Dialog({ open, onClose, title, children }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pressedOutside = useRef(false);
  const titleId = useId();

  useEffect(() => {
    // The browser keeps the focus inside and returns it to the previous element on closing.
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={() => {
        // Some browsers close on a second Escape without asking.
        if (open) onClose();
      }}
      // Only a press that starts and ends outside closes. Selecting text and letting go outside
      // must not throw away what someone typed.
      onPointerDown={(event) => {
        pressedOutside.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (pressedOutside.current && event.target === event.currentTarget) onClose();
      }}
      className="mt-auto max-h-[92dvh] w-full max-w-none translate-y-0 overflow-y-auto overscroll-contain rounded-t-[28px] bg-sheet text-ink transition-transform duration-300 backdrop:bg-black/65 sm:m-auto sm:max-w-md sm:rounded-3xl sm:transition-none max-sm:starting:translate-y-full"
    >
      {open && (
        <div className="px-6 pb-6 sm:pt-3">
          <button
            type="button"
            onClick={onClose}
            className="block min-h-11 w-full text-start text-[13px] font-semibold text-soft sm:w-auto"
          >
            <span aria-hidden className="mx-auto block h-1 w-10 rounded-full bg-soft sm:hidden" />
            <span className="max-sm:sr-only">بستن</span>
          </button>
          <h2 id={titleId} className="mb-2 text-xl leading-9 font-bold">
            {title}
          </h2>
          {children}
        </div>
      )}
    </dialog>
  );
}
