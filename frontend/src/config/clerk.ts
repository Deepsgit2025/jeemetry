const isLocalhost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const envKey =
  (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined) ||
  (import.meta.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY as string | undefined);

// Use explicit env key when provided; fall back to public production key on gautampura.dev
export const CLERK_PUBLISHABLE_KEY =
  envKey || (!isLocalhost ? 'pk_live_Y2xlcmsuZ2F1dGFtcHVyYS5kZXYk' : undefined);
