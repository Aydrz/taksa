import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { CircleNotch } from '@phosphor-icons/react';

export function LoadingSpinner({ size = 16, className = '' }: { size?: number; className?: string }) {
  return (
    <CircleNotch
      size={size}
      weight="bold"
      aria-hidden="true"
      className={`animate-spin shrink-0 ${className}`.trim()}
    />
  );
}

type ActionButtonVariant = 'cta' | 'primary' | 'secondary' | 'danger' | 'ghost';

interface ActionButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  loadingLabel?: string;
  variant?: ActionButtonVariant;
  rightBadge?: ReactNode;
  spinnerSize?: number;
}

const VARIANT_CLASS: Record<ActionButtonVariant, string> = {
  cta: 'taksa-cta-pill text-white font-semibold',
  primary: 'bg-[#8538FD] text-white font-semibold hover:bg-[#711EDE]',
  secondary: 'bg-surface-alt border border-[var(--taksa-border-subtle)] text-ink font-semibold hover:border-[#8538FD]/50',
  danger: 'bg-danger/12 text-danger font-semibold hover:bg-danger/20',
  ghost: 'bg-transparent text-muted font-medium hover:text-ink hover:bg-surface-alt',
};

export function ActionButton({
  loading = false,
  loadingLabel,
  variant = 'cta',
  rightBadge,
  spinnerSize = 16,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}: ActionButtonProps) {
  const isDisabled = Boolean(disabled || loading);

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`relative inline-flex items-center justify-center gap-2 rounded-full transition-[transform,opacity,background-color,border-color,filter] duration-200 ease-[var(--ease-taksa)] active:scale-[0.985] disabled:opacity-60 disabled:active:scale-100 ${VARIANT_CLASS[variant]} ${className}`.trim()}
      {...rest}
    >
      {loading ? (
        <>
          <LoadingSpinner size={spinnerSize} />
          <span>{loadingLabel ?? 'Memproses...'}</span>
        </>
      ) : (
        children
      )}
      {rightBadge ? (
        <span
          aria-hidden="true"
          className={`absolute right-2 w-10 h-10 rounded-full bg-white/18 flex items-center justify-center text-white transition-opacity duration-200 ${
            loading ? 'opacity-35' : 'opacity-100'
          }`}
        >
          {rightBadge}
        </span>
      ) : null}
    </button>
  );
}
