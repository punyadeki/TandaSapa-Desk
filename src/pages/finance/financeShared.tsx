import React, { useMemo } from 'react';
import { Project } from '../../types';
import { Segmented } from '../../components/ui/Card';
import { formatCurrencyIDR } from '../../utils/formatters';

export const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** Chart colours: money in = accent, money out = de-emphasis gray (validated pair) */
export const CHART = { inflow: '#1f7a55', outflow: '#a8a7a1' } as const;

export const rp = formatCurrencyIDR;
/** Accounting style: negatives in parentheses */
export const rpSigned = (n: number) => (n < 0 ? `(${formatCurrencyIDR(-n)})` : formatCurrencyIDR(n));

export function useYears(projects: Project[]): number[] {
  return useMemo(() => {
    const set = new Set<number>([new Date().getFullYear()]);
    projects.forEach(p => {
      if (p.eventYear) set.add(p.eventYear);
      if (p.dpYear) set.add(p.dpYear);
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [projects]);
}

export const YearSwitch: React.FC<{ years: number[]; value: number; onChange: (y: number) => void; layoutId: string }> = ({ years, value, onChange, layoutId }) => (
  <Segmented<number> layoutId={layoutId} value={value} onChange={onChange} options={years.map(y => ({ value: y, label: String(y) }))} />
);

export interface MatrixRow {
  label: string;
  hint?: string;
  values: number[];
  /** Total cell; defaults to the sum of `values` */
  total?: number;
  tone?: 'default' | 'strong' | 'muted' | 'out';
  /** Section heading row (no values) */
  section?: boolean;
}

/** Component × month table with a total column — the backbone of the allocation & founder reports */
export const MonthMatrix: React.FC<{ rows: MatrixRow[]; currentMonth?: number }> = ({ rows, currentMonth }) => (
  <div className="overflow-x-auto">
    <table className="w-full min-w-[1100px] border-collapse text-xs">
      <thead>
        <tr className="border-b border-zinc-100 text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400">
          <th className="sticky left-0 z-10 w-64 bg-white px-4 py-3 text-left">Komponen</th>
          {MONTHS_SHORT.map((m, i) => (
            <th key={m} className={`px-2 py-3 text-right ${i === currentMonth ? 'text-zinc-900' : ''}`}>
              {m}
            </th>
          ))}
          <th className="bg-canvas px-4 py-3 text-right text-zinc-900">Total</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, idx) =>
          r.section ? (
            <tr key={idx}>
              <td colSpan={14} className="sticky left-0 bg-white px-4 pb-1.5 pt-5 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
                {r.label}
              </td>
            </tr>
          ) : (
            <tr key={idx} className={`border-t border-zinc-100 ${r.tone === 'strong' ? 'bg-canvas/60' : ''}`}>
              <td className="sticky left-0 z-10 bg-inherit px-4 py-2.5" style={{ backgroundColor: r.tone === 'strong' ? '#fafaf9' : 'white' }}>
                <p className={`${r.tone === 'strong' ? 'font-semibold text-zinc-900' : r.tone === 'muted' ? 'text-zinc-500' : 'text-zinc-700'}`}>{r.label}</p>
                {r.hint && <p className="text-[10px] text-zinc-400">{r.hint}</p>}
              </td>
              {r.values.map((v, i) => (
                <td
                  key={i}
                  className={`whitespace-nowrap px-2 py-2.5 text-right font-mono tabular-nums ${
                    v === 0 ? 'text-zinc-300' : v < 0 || r.tone === 'out' ? 'text-rose-600' : r.tone === 'strong' ? 'font-semibold text-zinc-900' : 'text-zinc-700'
                  } ${i === currentMonth ? 'bg-zinc-50' : ''}`}
                >
                  {v === 0 ? '—' : r.tone === 'out' ? `(${rp(Math.abs(v))})` : rpSigned(v)}
                </td>
              ))}
              <td className={`whitespace-nowrap bg-canvas px-4 py-2.5 text-right font-mono tabular-nums ${r.tone === 'strong' ? 'font-semibold text-zinc-900' : 'text-zinc-800'}`}>
                {(() => {
                  const t = r.total ?? r.values.reduce((s, v) => s + v, 0);
                  return r.tone === 'out' && t !== 0 ? `(${rp(Math.abs(t))})` : rpSigned(t);
                })()}
              </td>
            </tr>
          )
        )}
      </tbody>
    </table>
  </div>
);

/** Download rows as CSV (Excel-friendly; comma-separated with quoted text) */
export function downloadCsv(filename: string, header: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => (typeof v === 'number' ? String(v) : `"${String(v).replace(/"/g, '""')}"`);
  const csv = [header.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
