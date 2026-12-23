import type { ReactNode } from 'react';

interface EmptyStateProps {
  title: string;
  /** Why it is empty, or what happens next. */
  children?: ReactNode;
  /** One `Button`, only when there is something useful to do. */
  action?: ReactNode;
}

/** A calm screen with an empty ring, for lists without content and for a day without decisions. */
export function EmptyState({ title, children, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center px-5 py-12 text-center">
      <svg viewBox="0 0 84 84" aria-hidden className="mb-6 size-21">
        <circle cx="42" cy="42" r="38.5" fill="none" strokeWidth="7" className="stroke-line" />
      </svg>
      <h3 className="text-xl leading-8 font-bold">{title}</h3>
      {children !== undefined && (
        <div className="mt-1 max-w-[44ch] text-sm leading-6 text-soft">{children}</div>
      )}
      {action !== undefined && <div className="mt-5">{action}</div>}
    </div>
  );
}
