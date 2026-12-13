import { useRef, type HTMLAttributes, type MouseEvent, type ReactNode } from 'react';

interface ClayCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  interactive?: boolean;
  spotlight?: boolean;
  padding?: string;
}

export function ClayCard({
  children,
  interactive = false,
  spotlight = false,
  padding = '20px',
  className = '',
  style,
  onMouseMove,
  ...rest
}: ClayCardProps) {
  const ref = useRef<HTMLDivElement>(null);

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (spotlight && ref.current) {
      const rect = ref.current.getBoundingClientRect();
      ref.current.style.setProperty('--mouse-x', `${e.clientX - rect.left}px`);
      ref.current.style.setProperty('--mouse-y', `${e.clientY - rect.top}px`);
    }
    onMouseMove?.(e);
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      className={`clay-card ${interactive ? 'clay-card-interactive' : ''} ${spotlight ? 'spotlight-card' : ''} ${className}`}
      style={{ padding, ...style }}
      {...rest}
    >
      {children}
    </div>
  );
}
