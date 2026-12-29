import { useRef, type HTMLAttributes, type MouseEvent, type ReactNode } from 'react';
import { motion } from 'framer-motion';

interface ClayCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  interactive?: boolean;
  spotlight?: boolean;
  padding?: string;
}

export function ClayCard({
  children,
  interactive = true,
  spotlight = true,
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
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      whileHover={interactive ? { y: -2, transition: { duration: 0.18 } } : undefined}
      onMouseMove={handleMouseMove}
      className={`clay-card ${interactive ? 'clay-card-interactive' : ''} ${spotlight ? 'spotlight-card' : ''} ${className}`}
      style={{ padding, ...style }}
      {...(rest as Record<string, unknown>)}
    >
      {children}
    </motion.div>
  );
}
