import { useRef, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'gold' | 'mint' | 'ghost' | 'coral';

interface ClayButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  children: ReactNode;
  fullWidth?: boolean;
  magnetic?: boolean;
}

export function ClayButton({
  variant = 'primary',
  fullWidth = false,
  magnetic = false,
  className = '',
  style,
  children,
  onMouseMove,
  onMouseLeave,
  disabled,
  ...rest
}: ClayButtonProps) {
  const btnRef = useRef<HTMLButtonElement>(null);

  const handleMouseMove = (e: MouseEvent<HTMLButtonElement>) => {
    if (magnetic && !disabled && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.14;
      const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.14;
      btnRef.current.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    }
    onMouseMove?.(e);
  };

  const handleMouseLeave = (e: MouseEvent<HTMLButtonElement>) => {
    if (magnetic && btnRef.current) {
      btnRef.current.style.transform = '';
    }
    onMouseLeave?.(e);
  };

  return (
    <button
      ref={btnRef}
      disabled={disabled}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`clay-btn clay-btn-${variant} ${className}`}
      style={{ width: fullWidth ? '100%' : undefined, ...style }}
      {...rest}
    >
      {children}
    </button>
  );
}
