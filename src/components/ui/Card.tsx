import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';

export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className = '', children, ...rest }) => (
  <div className={`rounded-2xl border border-zinc-200/80 bg-white ${className}`} {...rest}>
    {children}
  </div>
);

interface CardHeaderProps {
  eyebrow?: string;
  title: string;
  accent?: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

/** Section heading inside a card: serif title with an optional italic accent */
export const CardHeader: React.FC<CardHeaderProps> = ({ eyebrow, title, accent, description, actions, className = '' }) => (
  <div className={`flex flex-col gap-3 border-b border-zinc-100 px-5 py-4 md:flex-row md:items-center md:justify-between md:px-6 ${className}`}>
    <div className="min-w-0">
      {eyebrow && <p className="eyebrow mb-1.5">{eyebrow}</p>}
      <h3 className="font-serif text-xl font-normal text-zinc-900">
        {title}
        {accent && <span className="italic text-zinc-400"> {accent}</span>}
      </h3>
      {description && <p className="mt-1 text-xs text-zinc-500">{description}</p>}
    </div>
    {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

type Tone = 'neutral' | 'positive' | 'warning' | 'negative' | 'dark' | 'outline';

const TONES: Record<Tone, string> = {
  neutral: 'bg-zinc-100 text-zinc-600',
  positive: 'bg-emerald-50 text-emerald-700',
  warning: 'bg-amber-50 text-amber-700',
  negative: 'bg-rose-50 text-rose-700',
  dark: 'bg-zinc-900 text-white',
  outline: 'border border-zinc-200 text-zinc-600'
};

export const Badge: React.FC<{ tone?: Tone; children: React.ReactNode; className?: string; dot?: boolean }> = ({ tone = 'neutral', children, className = '', dot }) => (
  <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium ${TONES[tone]} ${className}`}>
    {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />}
    {children}
  </span>
);
export type BadgeTone = Tone;

/** Row of key figures with hairline dividers */
export const StatGrid: React.FC<{ children: React.ReactNode; columns?: 2 | 3 | 4 | 5; className?: string }> = ({ children, columns = 4, className = '' }) => {
  const cols = { 2: 'grid-cols-2', 3: 'grid-cols-2 md:grid-cols-3', 4: 'grid-cols-2 lg:grid-cols-4', 5: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-5' }[columns];
  return <div className={`grid gap-px overflow-hidden rounded-2xl border border-zinc-200/80 bg-zinc-200/80 ${cols} ${className}`}>{children}</div>;
};

export const Stat: React.FC<{ label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: 'default' | 'positive' | 'negative' | 'muted' }> = ({ label, value, hint, tone = 'default' }) => (
  <div className="bg-white p-4 md:p-5">
    <p className="eyebrow !text-zinc-400">{label}</p>
    <p
      className={`mt-2.5 font-serif text-xl tracking-tight md:text-2xl ${
        tone === 'negative' ? 'text-rose-600' : tone === 'positive' ? 'text-emerald-700' : tone === 'muted' ? 'text-zinc-400' : 'text-zinc-900'
      }`}
    >
      {value}
    </p>
    {hint && <p className="mt-1 text-xs font-light text-zinc-400">{hint}</p>}
  </div>
);

export const EmptyState: React.FC<{ icon: LucideIcon; title: string; accent?: string; description?: React.ReactNode; action?: React.ReactNode; compact?: boolean }> = ({
  icon: Icon,
  title,
  accent,
  description,
  action,
  compact
}) => (
  <div className={`flex flex-col items-center px-6 text-center ${compact ? 'py-10' : 'py-16'}`}>
    <Icon className="h-6 w-6 text-zinc-300" strokeWidth={1.6} />
    <p className="mt-4 font-serif text-xl text-zinc-900">
      {title}
      {accent && <span className="italic text-zinc-400"> {accent}</span>}
    </p>
    {description && <p className="mt-2 max-w-sm text-sm font-light text-zinc-500">{description}</p>}
    {action && <div className="mt-6">{action}</div>}
  </div>
);

interface SegmentedProps<T extends string | number> {
  options: { value: T; label: React.ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  /** Unique per instance so the sliding pill animates within its own control */
  layoutId: string;
  size?: 'sm' | 'md';
}

/** Pill segmented control with a sliding selection indicator */
export function Segmented<T extends string | number>({ options, value, onChange, layoutId, size = 'md' }: SegmentedProps<T>) {
  return (
    <div className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-zinc-200 bg-white p-1">
      {options.map(o => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            onClick={() => onChange(o.value)}
            className={`relative z-10 whitespace-nowrap rounded-full font-medium transition-colors ${size === 'sm' ? 'px-3 py-1 text-[11px]' : 'px-3.5 py-1.5 text-xs'} ${
              active ? 'text-white' : 'text-zinc-500 hover:text-zinc-900'
            }`}
          >
            {active && (
              <motion.span layoutId={layoutId} className="absolute inset-0 -z-10 rounded-full bg-zinc-900" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />
            )}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Simple horizontal proportion bar, e.g. HPP / overhead / profit share of revenue */
export const SplitBar: React.FC<{ parts: { value: number; className: string; label: string }[]; total: number }> = ({ parts, total }) => (
  <div className="flex h-2 overflow-hidden rounded-full bg-zinc-100">
    {parts.map(p => (
      <span
        key={p.label}
        title={p.label}
        className={`h-full transition-all duration-500 ${p.className}`}
        style={{ width: `${total > 0 ? Math.max(0, Math.min(100, (p.value / total) * 100)) : 0}%` }}
      />
    ))}
  </div>
);
