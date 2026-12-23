import type { ReactNode } from 'react';

interface ListRowProps {
  /** A small ring or an icon. */
  leading?: ReactNode;
  title: ReactNode;
  detail?: ReactNode;
  /** A time or a short value at the end of the row. */
  trailing?: ReactNode;
  /** Makes the whole row a button. */
  onSelect?: () => void;
}

/** One line in a list of people or settings. Belongs inside a `ul`. */
export function ListRow({ leading, title, detail, trailing, onSelect }: ListRowProps) {
  const row = 'flex min-h-13 w-full items-center gap-3 border-b border-track py-1.5 text-start';
  const content = (
    <>
      {leading}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] leading-[22px] font-semibold">{title}</span>
        {detail !== undefined && (
          <span className="block text-[13px] leading-[18px] text-soft">{detail}</span>
        )}
      </span>
      {trailing !== undefined && (
        <span className="shrink-0 text-sm font-medium tabular-nums">{trailing}</span>
      )}
    </>
  );
  return (
    <li>
      {onSelect ? (
        <button type="button" onClick={onSelect} className={row}>
          {content}
        </button>
      ) : (
        <div className={row}>{content}</div>
      )}
    </li>
  );
}
