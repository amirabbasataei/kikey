import { createContext, use, useEffect, useState, type ReactNode } from 'react';

export interface ToastMessage {
  text: string;
  /** For example برگرداندن after a decision. */
  action?: { label: string; onAction: () => void };
}

const SHOWN_FOR_MS = 6000;

const ToastContext = createContext<((message: ToastMessage) => void) | null>(null);

/** Shows one message at a time. An app with bottom tabs sets `--bottom-bar` to their height. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<ToastMessage | null>(null);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => {
      setMessage(null);
    }, SHOWN_FOR_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [message]);

  return (
    <ToastContext value={setMessage}>
      {children}
      {/* Always present, because screen readers announce only changes inside a known region. */}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-6 bottom-[calc(var(--bottom-bar,0px)+24px)] z-10 flex justify-center"
      >
        {message && (
          <div className="pointer-events-auto flex min-h-12 items-center gap-4 rounded-[14px] bg-ink px-4 text-sm text-sheet shadow-[0_4px_24px_rgb(0_0_0/0.35)]">
            <span className="py-3">{message.text}</span>
            {message.action && (
              <button
                type="button"
                onClick={() => {
                  message.action?.onAction();
                  setMessage(null);
                }}
                className="min-h-11 min-w-11 font-bold underline underline-offset-4 focus-visible:outline-sheet"
              >
                {message.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext>
  );
}

export function useToast(): (message: ToastMessage) => void {
  const show = use(ToastContext);
  if (!show) throw new Error('useToast needs a ToastProvider above it');
  return show;
}
