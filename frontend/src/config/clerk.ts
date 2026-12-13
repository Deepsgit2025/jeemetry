const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
const isGautampuraDomain =
  hostname === 'gautampura.dev' || hostname.endsWith('.gautampura.dev');

const envKey =
  (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined) ||
  (import.meta.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY as string | undefined);

// Only apply the production pk_live_ key on gautampura.dev (Clerk rejects pk_live_ on workers.dev / localhost)
export const CLERK_PUBLISHABLE_KEY =
  envKey || (isGautampuraDomain ? 'pk_live_Y2xlcmsuZ2F1dGFtcHVyYS5kZXYk' : undefined);
