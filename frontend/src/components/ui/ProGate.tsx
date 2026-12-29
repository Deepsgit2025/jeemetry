import type { ReactNode } from 'react';

export function ProGate(_props: { title?: string; description?: string }) {
  return null;
}

export function RequirePremiumView({
  children,
}: {
  title?: string;
  description?: string;
  children: ReactNode;
}) {
  return <>{children}</>;
}
