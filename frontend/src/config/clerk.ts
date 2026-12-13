const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
const isGautampuraDomain =
  hostname === 'gautampura.dev' || hostname.endsWith('.gautampura.dev');

const envKey =
  (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined) ||
  (import.meta.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY as string | undefined);

// Only use pk_live_ on gautampura.dev (workers.dev requires a pk_test_ key via VITE_CLERK_PUBLISHABLE_KEY)
export const CLERK_PUBLISHABLE_KEY =
  envKey || (isGautampuraDomain ? 'pk_live_Y2xlcmsuZ2F1dGFtcHVyYS5kZXYk' : undefined);
