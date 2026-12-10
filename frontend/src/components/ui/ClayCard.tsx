import type { HTMLAttributes, ReactNode } from 'react';

interface ClayCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  interactive?: boolean;
  padding?: string;
}

export function ClayCard({
  children,
  interactive = false,
  padding = '20px',
  className = '',
  style,
  ...rest
}: ClayCardProps) {
  return (
    <div
      className={`clay-card ${interactive ? 'clay-card-interactive' : ''} ${className}`}
      style={{ padding, ...style }}
      {...rest}
    >
      {children}
    </div>
  );
}
