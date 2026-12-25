import React, { useId } from 'react';

const CONTROL =
  'w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 transition-colors focus:border-zinc-900 disabled:cursor-not-allowed disabled:bg-zinc-50 disabled:text-zinc-500';

interface FieldProps {
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: string;
  /** Rendered at the right of the label row (e.g. a small action) */
  aside?: React.ReactNode;
  className?: string;
  children: (id: string) => React.ReactNode;
}

/** Label + control + hint wrapper; passes a generated id to the control for accessibility */
export const Field: React.FC<FieldProps> = ({ label, hint, error, aside, className = '', children }) => {
  const id = useId();
  return (
    <div className={className}>
      {(label || aside) && (
        <div className="mb-1.5 flex items-center justify-between gap-2">
          {label && (
            <label htmlFor={id} className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-500">
              {label}
            </label>
          )}
          {aside}
        </div>
      )}
      {children(id)}
      {error ? <p className="mt-1 text-[11px] text-rose-600">{error}</p> : hint ? <p className="mt-1 text-[11px] text-zinc-400">{hint}</p> : null}
    </div>
  );
};

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & { prefix?: string; suffix?: string };

export const Input = React.forwardRef<HTMLInputElement, InputProps>(({ prefix, suffix, className = '', ...rest }, ref) =>
  prefix || suffix ? (
    <div className="relative flex items-center">
      {prefix && <span className="pointer-events-none absolute left-3 text-sm text-zinc-400">{prefix}</span>}
      <input ref={ref} className={`${CONTROL} ${prefix ? 'pl-10' : ''} ${suffix ? 'pr-12' : ''} ${className}`} {...rest} />
      {suffix && <span className="pointer-events-none absolute right-3 text-xs text-zinc-400">{suffix}</span>}
    </div>
  ) : (
    <input ref={ref} className={`${CONTROL} ${className}`} {...rest} />
  )
);
Input.displayName = 'Input';

interface NumberInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'prefix'> {
  value: number | undefined;
  onValueChange: (value: number) => void;
  prefix?: string;
  suffix?: string;
}

/** Rupiah amount with thousand separators while typing ("1.500.000") */
export const MoneyInput: React.FC<NumberInputProps> = ({ value, onValueChange, prefix = 'Rp', suffix, ...rest }) => (
  <Input
    type="text"
    inputMode="numeric"
    prefix={prefix}
    suffix={suffix}
    value={value ? Math.round(value).toLocaleString('id-ID') : ''}
    placeholder="0"
    onChange={e => onValueChange(Number(e.target.value.replace(/[^\d]/g, '')) || 0)}
    className="font-mono tabular-nums"
    {...rest}
  />
);

export const NumberInput: React.FC<NumberInputProps> = ({ value, onValueChange, prefix, suffix, min = 0, ...rest }) => (
  <Input
    type="number"
    inputMode="numeric"
    min={min}
    prefix={prefix}
    suffix={suffix}
    value={value ?? ''}
    onChange={e => onValueChange(e.target.value === '' ? 0 : Number(e.target.value))}
    className="font-mono tabular-nums"
    {...rest}
  />
);

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(({ className = '', children, ...rest }, ref) => (
  <select ref={ref} className={`${CONTROL} cursor-pointer appearance-none bg-[length:12px] bg-[right_0.85rem_center] bg-no-repeat pr-9 ${className}`} style={{ backgroundImage: CHEVRON }} {...rest}>
    {children}
  </select>
));
Select.displayName = 'Select';

const CHEVRON = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2371717a' stroke-width='2.5'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")`;

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className = '', ...rest }, ref) => (
  <textarea ref={ref} className={`${CONTROL} min-h-[80px] resize-y leading-relaxed ${className}`} {...rest} />
));
Textarea.displayName = 'Textarea';

/** iOS-style switch */
export const Switch: React.FC<{ checked: boolean; onChange: (checked: boolean) => void; label?: React.ReactNode; description?: React.ReactNode; disabled?: boolean }> = ({
  checked,
  onChange,
  label,
  description,
  disabled
}) => (
  <label className={`flex items-start gap-3 ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${checked ? 'bg-zinc-900' : 'bg-zinc-200'}`}
    >
      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
    </button>
    {(label || description) && (
      <span className="min-w-0">
        {label && <span className="block text-sm text-zinc-800">{label}</span>}
        {description && <span className="block text-xs text-zinc-400">{description}</span>}
      </span>
    )}
  </label>
);
