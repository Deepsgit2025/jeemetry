export interface OfflineMutation {
  id: string;
  path: string;
  method: string;
  body: string;
  createdAt: string;
}

const QUEUE_KEY = 'jee_offline_sync_queue_v1';

export function getOfflineQueue(): OfflineMutation[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as OfflineMutation[]) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineMutation(path: string, method: string, body: string): void {
  const queue = getOfflineQueue();
  const id = crypto.randomUUID();
  queue.push({ id, path, method, body, createdAt: new Date().toISOString() });
  localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  window.dispatchEvent(new CustomEvent('jee-offline-queue-change'));
}

export function clearOfflineQueueItem(id: string): void {
  const queue = getOfflineQueue().filter((q) => q.id !== id);
  localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  window.dispatchEvent(new CustomEvent('jee-offline-queue-change'));
}

export async function flushOfflineQueue(
  sender: (path: string, options: RequestInit) => Promise<unknown>,
): Promise<{ synced: number; remaining: number }> {
  if (!navigator.onLine) {
    return { synced: 0, remaining: getOfflineQueue().length };
  }
  const queue = getOfflineQueue();
  let synced = 0;
  for (const item of queue) {
    try {
      await sender(item.path, { method: item.method, body: item.body });
      clearOfflineQueueItem(item.id);
      synced++;
    } catch {
      // Stop on first failure to preserve chronological ordering
      break;
    }
  }
  return { synced, remaining: getOfflineQueue().length };
}
