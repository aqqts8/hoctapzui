import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary: 'bg-[#1E6BF1] hover:bg-[#1557CC] text-white border-[#1E6BF1] shadow-xs',
  secondary: 'bg-white hover:bg-[#F4F7FC] text-[#0F172A] border-[#D8E1EE]',
  danger: 'bg-[#DC2626] hover:bg-red-700 text-white border-[#DC2626]',
  'danger-outline': 'bg-white hover:bg-red-50 text-[#DC2626] border-red-200',
  ghost: 'bg-transparent hover:bg-[#EEF4FF] text-[#475569] border-transparent',
};

const SIZES = {
  sm: 'min-h-[2rem] px-3 py-1 text-xs',
  md: 'min-h-[2.25rem] px-4 py-1.5 text-sm',
  lg: 'min-h-[2.5rem] px-5 py-2 text-sm',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  type = 'button',
  className = '',
  ...props
}) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={`inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border font-medium leading-snug transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
        VARIANTS[variant] || VARIANTS.primary
      } ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />}
      {children}
    </button>
  );
}
