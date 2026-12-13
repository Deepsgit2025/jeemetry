const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
const isGautampuraDomain =
  hostname === 'gautampura.dev' || hostname.endsWith('.gautampura.dev');

const envKey =
  (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined) ||
  (import.meta.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY as string | undefined);

// Use production key on gautampura.dev; use Clerk Development key on workers.dev & localhost
export const CLERK_PUBLISHABLE_KEY =
  envKey ||
  (isGautampuraDomain
    ? 'pk_live_Y2xlcmsuZ2F1dGFtcHVyYS5kZXYk'
    : 'pk_test_YWJzb2x1dGUtbXVza294LTE4OTIuY2xlcmsuYWNjb3VudHMuZGV2JA');
