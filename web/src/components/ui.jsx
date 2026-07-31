import { useEffect } from 'react';
import { IconX } from './icons';
import { initials } from '../lib/format';

const cx = (...classes) => classes.filter(Boolean).join(' ');

const VARIANTS = {
  primary:
    'bg-accent-600 text-white border-accent-600 hover:bg-accent-700 hover:border-accent-700 disabled:bg-accent-600/50 disabled:border-transparent',
  secondary:
    'bg-white text-slate-700 border-slate-300 hover:bg-slate-50 disabled:text-slate-400',
  ghost: 'bg-transparent text-slate-600 border-transparent hover:bg-slate-100',
  danger: 'bg-white text-red-600 border-slate-300 hover:bg-red-50 hover:border-red-200',
};

const SIZES = {
  sm: 'h-8 px-2.5 text-[13px] gap-1.5',
  md: 'h-9 px-3.5 text-[14px] gap-2',
};

export function Button({ variant = 'secondary', size = 'md', className, ...props }) {
  return (
    <button
      type="button"
      className={cx(
        'inline-flex items-center justify-center rounded-md border font-medium transition-colors disabled:cursor-not-allowed',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    />
  );
}

const TONES = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  blue: 'bg-accent-50 text-accent-700 border-accent-100',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  red: 'bg-red-50 text-red-700 border-red-200',
};

export const Badge = ({ tone = 'neutral', children, className }) => (
  <span
    className={cx(
      'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap',
      TONES[tone],
      className,
    )}
  >
    {children}
  </span>
);

// Status vocabularies mapped to a tone so colour is consistent everywhere.
const STATUS_TONES = {
  ACTIVE: 'green',
  CUSTOMER: 'green',
  PROSPECT: 'blue',
  QUALIFIED: 'blue',
  LEAD: 'amber',
  CHURNED: 'red',
  INACTIVE: 'neutral',
  OWNER: 'blue',
  ACCOUNT_MANAGER: 'neutral',
  COLLABORATOR: 'neutral',
  VIEWER: 'neutral',
  PENDING: 'amber',
  PROCESSING: 'blue',
  DONE: 'green',
  FAILED: 'red',
};

export const statusTone = (status) => STATUS_TONES[status] ?? 'neutral';

export const Card = ({ className, ...props }) => (
  <div className={cx('card', className)} {...props} />
);

export const Field = ({ label, hint, error, children }) => (
  <label className="block">
    <span className="field-label">{label}</span>
    {children}
    {hint && !error && <span className="mt-1 block text-[12px] text-slate-500">{hint}</span>}
    {error && <span className="mt-1 block text-[12px] text-red-600">{error}</span>}
  </label>
);

export const Input = ({ className, ...props }) => (
  <input className={cx('input', className)} {...props} />
);

export const Select = ({ className, children, ...props }) => (
  <select className={cx('input pr-8', className)} {...props}>
    {children}
  </select>
);

export const Textarea = ({ className, ...props }) => (
  <textarea className={cx('input h-auto py-2 leading-relaxed', className)} {...props} />
);

export function Avatar({ name, size = 'md', tone = 'slate' }) {
  const sizes = { sm: 'h-7 w-7 text-[11px]', md: 'h-9 w-9 text-[13px]' };
  const tones = {
    slate: 'bg-slate-200 text-slate-700',
    accent: 'bg-accent-100 text-accent-700',
  };
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold',
        sizes[size],
        tones[tone],
      )}
      title={name}
    >
      {initials(name)}
    </span>
  );
}

export function Modal({ open, onClose, title, description, children, footer, width = 'max-w-lg' }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/25 p-4 pt-[8vh]">
      <div
        className="absolute inset-0"
        onClick={onClose}
        role="presentation"
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx('relative w-full rounded-lg bg-white shadow-pop animate-slide-in', width)}
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900">{title}</h2>
            {description && <p className="mt-0.5 text-[13px] text-slate-500">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <IconX size={16} />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && (
          <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 rounded-b-lg">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export const EmptyState = ({ title, description, action }) => (
  <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
    <p className="text-[14px] font-medium text-slate-700">{title}</p>
    {description && <p className="mt-1 max-w-sm text-[13px] text-slate-500">{description}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const Spinner = ({ className }) => (
  <span
    className={cx(
      'inline-block h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600',
      className,
    )}
  />
);

export const PageHeader = ({ title, subtitle, actions }) => (
  <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 className="text-[20px] font-semibold tracking-[-0.01em] text-slate-900">{title}</h1>
      {subtitle && <p className="mt-1 text-[13px] text-slate-500">{subtitle}</p>}
    </div>
    {actions && <div className="flex items-center gap-2">{actions}</div>}
  </div>
);

export const ErrorText = ({ children }) =>
  children ? (
    <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
      {children}
    </p>
  ) : null;
