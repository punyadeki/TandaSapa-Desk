import React from 'react';

export interface Column<T> {
  key: string;
  header: React.ReactNode;
  render: (row: T, index: number) => React.ReactNode;
  align?: 'left' | 'right' | 'center';
  /** Tailwind width/min-width classes, e.g. "w-32" or "min-w-[180px]" */
  className?: string;
  /** Cell for the totals row */
  footer?: React.ReactNode;
  /** Keep the column visible while scrolling horizontally */
  sticky?: boolean;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  empty?: React.ReactNode;
  dense?: boolean;
  /** Highlight a row (e.g. current month) */
  rowClassName?: (row: T) => string;
}

const alignClass = (a?: 'left' | 'right' | 'center') => (a === 'right' ? 'text-right' : a === 'center' ? 'text-center' : 'text-left');

/** Plain, readable table: hairline rows, uppercase micro headers, optional totals footer */
export function DataTable<T>({ columns, rows, rowKey, onRowClick, empty, dense, rowClassName }: DataTableProps<T>) {
  const hasFooter = columns.some(c => c.footer !== undefined);
  const pad = dense ? 'px-3 py-2' : 'px-4 py-3';
  const stickyCell = 'sticky left-0 z-10 bg-inherit';

  if (rows.length === 0 && empty) return <>{empty}</>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-zinc-100 bg-white">
            {columns.map(c => (
              <th
                key={c.key}
                scope="col"
                className={`${pad} whitespace-nowrap text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400 ${alignClass(c.align)} ${c.className || ''} ${c.sticky ? stickyCell : ''}`}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {rows.map((row, i) => (
            <tr
              key={rowKey(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={`group bg-white transition-colors ${onRowClick ? 'cursor-pointer hover:bg-zinc-50' : ''} ${rowClassName ? rowClassName(row) : ''}`}
            >
              {columns.map(c => (
                <td key={c.key} className={`${pad} align-middle text-zinc-700 ${alignClass(c.align)} ${c.className || ''} ${c.sticky ? stickyCell : ''}`}>
                  {c.render(row, i)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {hasFooter && (
          <tfoot>
            <tr className="border-t border-zinc-200 bg-canvas/70 font-semibold text-zinc-900">
              {columns.map(c => (
                <td key={c.key} className={`${pad} whitespace-nowrap ${alignClass(c.align)} ${c.className || ''} ${c.sticky ? 'sticky left-0 z-10 bg-canvas' : ''}`}>
                  {c.footer}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

/** Monospace, tabular figure for money/number cells */
export const Num: React.FC<{ children: React.ReactNode; tone?: 'default' | 'positive' | 'negative' | 'muted'; strong?: boolean }> = ({ children, tone = 'default', strong }) => (
  <span
    className={`whitespace-nowrap font-mono text-xs tabular-nums ${strong ? 'font-semibold' : ''} ${
      tone === 'negative' ? 'text-rose-600' : tone === 'positive' ? 'text-emerald-700' : tone === 'muted' ? 'text-zinc-300' : 'text-zinc-800'
    }`}
  >
    {children}
  </span>
);
