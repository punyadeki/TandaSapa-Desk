import React from 'react';
import type { LucideIcon } from 'lucide-react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: LucideIcon;
  /** Shows a spinner and disables the button */
  loading?: boolean;
}

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-zinc-900 text-white shadow-lg shadow-zinc-900/10 hover:bg-zinc-700 uppercase tracking-[0.14em] font-bold',
  secondary: 'border border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400 hover:text-zinc-900 font-medium',
  ghost: 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 font-medium',
  danger: 'border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 font-medium'
};

const SIZES: Record<Variant, Record<Size, string>> = {
  primary: { sm: 'px-4 py-2 text-[10px]', md: 'px-5 py-2.5 text-[11px]' },
  secondary: { sm: 'px-3 py-1.5 text-xs', md: 'px-4 py-2 text-xs' },
  ghost: { sm: 'px-2.5 py-1.5 text-xs', md: 'px-3 py-2 text-xs' },
  danger: { sm: 'px-3 py-1.5 text-xs', md: 'px-4 py-2 text-xs' }
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'secondary', size = 'md', icon: Icon, loading, disabled, className = '', children, type = 'button', ...rest }, ref) => (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${VARIANTS[variant]} ${SIZES[variant][size]} ${className}`}
      {...rest}
    >
      {loading ? (
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : (
        Icon && <Icon className="h-3.5 w-3.5" strokeWidth={2} />
      )}
      {children}
    </button>
  )
);
Button.displayName = 'Button';

/** Round icon-only button with an accessible label */
export const IconButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; tone?: 'default' | 'danger' }> = ({
  icon: Icon,
  label,
  tone = 'default',
  className = '',
  type = 'button',
  ...rest
}) => (
  <button
    type={type}
    aria-label={label}
    title={label}
    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-30 ${
      tone === 'danger' ? 'text-zinc-400 hover:bg-rose-50 hover:text-rose-600' : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900'
    } ${className}`}
    {...rest}
  >
    <Icon className="h-4 w-4" />
  </button>
);
