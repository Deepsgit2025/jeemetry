import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'gold' | 'mint' | 'ghost';

interface ClayButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  children: ReactNode;
  fullWidth?: boolean;
}

export function ClayButton({
  variant = 'primary',
  fullWidth = false,
  className = '',
  style,
  children,
  ...rest
}: ClayButtonProps) {
  return (
    <button
      className={`clay-btn clay-btn-${variant} ${className}`}
      style={{ width: fullWidth ? '100%' : undefined, ...style }}
      {...rest}
    >
      {children}
    </button>
  );
}
