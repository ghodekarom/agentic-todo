'use client';

import type { ComponentPropsWithRef, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'agent' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ComponentPropsWithRef<'button'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-ink-on-primary hover:bg-primary-hover active:scale-[0.98] border border-transparent shadow-[var(--elev-1)]',
  agent:
    'bg-agent text-ink-on-primary hover:bg-agent-hover active:scale-[0.98] border border-transparent shadow-[var(--elev-1)]',
  secondary:
    'bg-surface text-ink border border-line hover:bg-hover active:bg-sunken shadow-[var(--elev-1)]',
  ghost:
    'bg-transparent text-ink-2 border border-transparent hover:bg-hover hover:text-ink active:bg-sunken',
  danger:
    'bg-danger text-ink-on-primary hover:brightness-90 active:scale-[0.98] border border-transparent shadow-[var(--elev-1)]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-7 px-2.5 text-[13px] leading-4',
  md: 'h-9 min-h-[36px] px-3.5 text-[13px] leading-4',
  lg: 'h-11 px-[18px] text-[13px] leading-4',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={[
        'inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold tracking-[0.005em] transition-all duration-140',
        'disabled:cursor-not-allowed disabled:bg-sunken disabled:text-ink-disabled disabled:border-line-subtle',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      ].join(' ')}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      <span>{children}</span>
    </button>
  );
}
