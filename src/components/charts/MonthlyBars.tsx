import React, { useLayoutEffect, useRef, useState } from 'react';

export interface BarSeries {
  key: string;
  label: string;
  /** Mark colour; text never uses it */
  color: string;
  values: number[];
}

interface MonthlyBarsProps {
  months: string[];
  series: BarSeries[];
  /** Extra rows in the tooltip, computed per month */
  extra?: (index: number) => { label: string; value: string }[];
  format: (n: number) => string;
  height?: number;
  highlightIndex?: number;
}

const compact = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1e9) return `${+(n / 1e9).toFixed(1)}M`;
  if (a >= 1e6) return `${+(n / 1e6).toFixed(1)}jt`;
  if (a >= 1e3) return `${+(n / 1e3).toFixed(0)}rb`;
  return String(n);
};

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / exp;
  const step = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return step * exp;
}

/**
 * Grouped monthly columns (one shared axis). Marks follow the data-viz spec:
 * ≤24px columns, 4px rounded tops, 2px gap between touching bars, hairline grid,
 * per-month hover/focus tooltip with the value leading.
 */
export const MonthlyBars: React.FC<MonthlyBarsProps> = ({ months, series, extra, format, height = 240, highlightIndex }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [hover, setHover] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(320, Math.floor(el.getBoundingClientRect().width)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pad = { top: 12, right: 8, bottom: 28, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(0, ...series.flatMap(s => s.values)));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(t => t * max);
  const band = plotW / months.length;
  const gap = 2;
  const barW = Math.min(24, Math.max(4, (band * 0.62 - gap * (series.length - 1)) / series.length));
  const groupW = barW * series.length + gap * (series.length - 1);
  const y = (v: number) => pad.top + plotH - (v / max) * plotH;

  const barPath = (x: number, top: number, w: number) => {
    const h = pad.top + plotH - top;
    if (h <= 0) return '';
    const r = Math.min(4, w / 2, h);
    const b = pad.top + plotH;
    return `M${x},${b} L${x},${top + r} Q${x},${top} ${x + r},${top} L${x + w - r},${top} Q${x + w},${top} ${x + w},${top + r} L${x + w},${b} Z`;
  };

  return (
    <div ref={ref} className="relative w-full">
      <svg width={width} height={height} role="img" aria-label={`Grafik ${series.map(s => s.label).join(' dan ')} per bulan`} className="block">
        {ticks.map(t => (
          <g key={t}>
            <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke="#e7e5e4" strokeWidth={1} />
            <text x={pad.left - 8} y={y(t)} textAnchor="end" dominantBaseline="middle" className="fill-zinc-400 font-mono text-[10px]" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {compact(t)}
            </text>
          </g>
        ))}
        {months.map((m, i) => {
          const gx = pad.left + band * i + (band - groupW) / 2;
          const active = hover === i;
          return (
            <g key={m}>
              {highlightIndex === i && <rect x={pad.left + band * i + 2} y={pad.top} width={band - 4} height={plotH} rx={6} fill="#f5f5f4" />}
              {series.map((s, si) => (
                <path key={s.key} d={barPath(gx + si * (barW + gap), y(s.values[i] || 0), barW)} fill={s.color} opacity={hover === null || active ? 1 : 0.45} />
              ))}
              <text x={pad.left + band * i + band / 2} y={height - 8} textAnchor="middle" className={`text-[10px] ${active || highlightIndex === i ? 'fill-zinc-900' : 'fill-zinc-400'}`}>
                {m}
              </text>
              {/* Hit target: the whole month band, keyboard-focusable */}
              <rect
                x={pad.left + band * i}
                y={pad.top}
                width={band}
                height={plotH + pad.bottom}
                fill="transparent"
                tabIndex={0}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                aria-label={`${m}: ${series.map(s => `${s.label} ${format(s.values[i] || 0)}`).join(', ')}`}
                className="cursor-default outline-none"
              />
            </g>
          );
        })}
      </svg>

      {hover !== null && (
        <div
          className="pointer-events-none absolute top-2 z-10 min-w-[180px] rounded-xl border border-zinc-200 bg-white px-3 py-2.5 shadow-xl"
          style={{
            left: Math.min(width - 196, Math.max(0, pad.left + band * hover + band / 2 - 90))
          }}
        >
          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.15em] text-zinc-400">{months[hover]}</p>
          {series.map(s => (
            <div key={s.key} className="flex items-center justify-between gap-4 py-0.5">
              <span className="flex items-center gap-2 text-[11px] text-zinc-500">
                <span className="h-0.5 w-3 rounded-full" style={{ background: s.color }} />
                {s.label}
              </span>
              <span className="font-mono text-xs font-semibold text-zinc-900">{format(s.values[hover] || 0)}</span>
            </div>
          ))}
          {extra?.(hover).map(r => (
            <div key={r.label} className="mt-1 flex items-center justify-between gap-4 border-t border-zinc-100 pt-1">
              <span className="text-[11px] text-zinc-500">{r.label}</span>
              <span className="font-mono text-xs font-semibold text-zinc-900">{r.value}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const ChartLegend: React.FC<{ items: { label: string; color: string }[] }> = ({ items }) => (
  <div className="flex flex-wrap items-center gap-4">
    {items.map(i => (
      <span key={i.label} className="flex items-center gap-2 text-xs text-zinc-500">
        <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: i.color }} />
        {i.label}
      </span>
    ))}
  </div>
);
