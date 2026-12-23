import { useState, type ReactNode } from 'react';

export interface TableColumn<Row> {
  key: string;
  header: string;
  cell: (row: Row) => ReactNode;
  /** Makes the column sortable. */
  sortValue?: (row: Row) => string | number;
  /** For example the total of the column. */
  footer?: ReactNode;
  /** Hidden when the table is narrow. */
  secondary?: boolean;
}

interface TableProps<Row> {
  /** Name of the table for screen readers. */
  label: string;
  columns: readonly TableColumn<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  /** Makes rows selectable, for example to open a side panel. */
  onSelect?: (row: Row) => void;
  selectedKey?: string | null;
  /** Shown instead of the rows when there are none. */
  empty: ReactNode;
}

interface Sort {
  key: string;
  direction: 1 | -1;
}

/**
 * For desktops. The header and the totals stay visible while the rows scroll, so the parent must
 * limit the height. On a phone, use a list of `ListRow` instead.
 */
export function Table<Row>({
  label,
  columns,
  rows,
  rowKey,
  onSelect,
  selectedKey = null,
  empty,
}: TableProps<Row>) {
  const [sort, setSort] = useState<Sort | null>(null);
  const sorted = sortRows(rows, columns, sort);

  function toggle(column: TableColumn<Row>) {
    if (sort?.key === column.key) {
      setSort({ key: column.key, direction: sort.direction === 1 ? -1 : 1 });
      return;
    }
    // Names start at the beginning of the alphabet, numbers at the largest value.
    const [first] = rows;
    const isNumber = first !== undefined && typeof column.sortValue?.(first) === 'number';
    setSort({ key: column.key, direction: isNumber ? -1 : 1 });
  }

  const narrow = (column: TableColumn<Row>) => (column.secondary ? '@max-[930px]:hidden' : '');
  const cell = 'ps-0 pe-4 text-start whitespace-nowrap last:pe-0';

  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="@container max-h-full min-h-0 overflow-auto"
    >
      <table className="w-full border-separate border-spacing-0 text-sm tabular-nums">
        <thead>
          <tr>
            {columns.map((column) => {
              const direction = sort?.key === column.key ? sort.direction : null;
              return (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={
                    direction === null ? undefined : direction === 1 ? 'ascending' : 'descending'
                  }
                  className={`sticky top-0 z-1 h-11 border-b border-line bg-sheet text-[13px] font-medium text-soft ${cell} ${narrow(column)}`}
                >
                  {column.sortValue ? (
                    <button
                      type="button"
                      onClick={() => {
                        toggle(column);
                      }}
                      className={`inline-flex min-h-11 min-w-11 items-center gap-1.5 hover:text-ink ${direction === null ? '' : 'text-ink'}`}
                    >
                      {column.header}
                      <svg
                        viewBox="0 0 10 10"
                        aria-hidden
                        className={`size-2.5 ${direction === null ? 'invisible' : ''} ${direction === 1 ? 'rotate-180' : ''}`}
                      >
                        <path d="M1 3l4 5 4-5z" fill="currentColor" />
                      </svg>
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="py-9 text-center text-soft">
                {empty}
              </td>
            </tr>
          )}
          {sorted.map((row) => {
            const key = rowKey(row);
            const isSelected = key === selectedKey;
            return (
              <tr
                key={key}
                // The button in the first cell serves the keyboard. Its click arrives here too.
                onClick={
                  onSelect &&
                  (() => {
                    onSelect(row);
                  })
                }
                className={`${onSelect ? 'cursor-pointer' : ''} ${isSelected ? 'bg-track' : onSelect ? 'hover:bg-track/45' : ''}`}
              >
                {columns.map((column, index) => (
                  <td
                    key={column.key}
                    className={`h-11 border-b border-track ${cell} ${narrow(column)}`}
                  >
                    {index === 0 && onSelect ? (
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        className="min-h-11 text-start font-semibold whitespace-normal"
                      >
                        {column.cell(row)}
                      </button>
                    ) : (
                      column.cell(row)
                    )}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
        {columns.some((column) => column.footer !== undefined) && (
          <tfoot>
            <tr>
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={`sticky bottom-0 z-1 h-13 border-t border-line bg-sheet font-bold ${cell} ${narrow(column)}`}
                >
                  {column.footer}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

function sortRows<Row>(
  rows: readonly Row[],
  columns: readonly TableColumn<Row>[],
  sort: Sort | null,
): readonly Row[] {
  const value = columns.find((column) => column.key === sort?.key)?.sortValue;
  if (!sort || !value) return rows;
  return rows.toSorted((a, b) => compare(value(a), value(b)) * sort.direction);
}

function compare(a: string | number, b: string | number): number {
  return typeof a === 'number' && typeof b === 'number'
    ? a - b
    : String(a).localeCompare(String(b), 'fa');
}
