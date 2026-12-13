const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
const isGautampuraDomain =
  hostname === 'gautampura.dev' || hostname.endsWith('.gautampura.dev');
const isWorkersDomain =
  hostname === 'gautampura.workers.dev' || hostname.endsWith('.gautampura.workers.dev');

const envKey =
  (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined) ||
  (import.meta.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY as string | undefined);

// Match each production Clerk publishable key to its exact verified domain
export const CLERK_PUBLISHABLE_KEY =
  envKey ||
  (isWorkersDomain
    ? 'pk_live_Y2xlcmsuZ2F1dGFtcHVyYS53b3JrZXJzLmRldiQ'
    : isGautampuraDomain
      ? 'pk_live_Y2xlcmsuZ2F1dGFtcHVyYS5kZXYk'
      : undefined);
