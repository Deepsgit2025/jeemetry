import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { handleLocalApi } from './localFallback';
import { enqueueOfflineMutation, flushOfflineQueue } from './offlineSync';

const API_BASE =
  Capacitor.isNativePlatform() && import.meta.env.VITE_API_URL
    ? import.meta.env.VITE_API_URL
    : import.meta.env.VITE_API_URL || '/api';

const TOKEN_KEY = 'jee_access_token';
const REFRESH_KEY = 'jee_refresh_token';
const DEVICE_KEY = 'jee_device_id';

async function getPref(key: string): Promise<string | null> {
  if (Capacitor.isNativePlatform()) {
    const { value } = await Preferences.get({ key });
    return value;
  }
  return localStorage.getItem(key);
}

async function setPref(key: string, value: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await Preferences.set({ key, value });
  } else {
    localStorage.setItem(key, value);
  }
}

async function removePref(key: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await Preferences.remove({ key });
  } else {
    localStorage.removeItem(key);
  }
}

export async function getOrCreateDeviceId(): Promise<{
  deviceId: string;
  deviceName: string;
  platform: 'WEB' | 'ANDROID';
}> {
  let deviceId = await getPref(DEVICE_KEY);
  if (!deviceId) {
    deviceId = `dev-${crypto.randomUUID()}`;
    await setPref(DEVICE_KEY, deviceId);
  }
  const platform = Capacitor.getPlatform() === 'android' ? 'ANDROID' : 'WEB';
  const deviceName =
    platform === 'ANDROID' ? 'Android Device' : navigator.userAgent.slice(0, 48) || 'Web Browser';
  return { deviceId, deviceName, platform };
}

export async function saveTokens(accessToken: string, refreshToken: string): Promise<void> {
  await setPref(TOKEN_KEY, accessToken);
  await setPref(REFRESH_KEY, refreshToken);
}

export async function clearTokens(): Promise<void> {
  await removePref(TOKEN_KEY);
  await removePref(REFRESH_KEY);
}

export async function getAccessToken(): Promise<string | null> {
  return getPref(TOKEN_KEY);
}

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = await getPref(REFRESH_KEY);
  if (!refreshToken) return null;

  const res = await fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });

  if (!res.ok) {
    await clearTokens();
    return null;
  }

  const data = (await res.json()) as { accessToken: string };
  await setPref(TOKEN_KEY, data.accessToken);
  return data.accessToken;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true,
): Promise<T> {
  const token = await getAccessToken();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  try {
    const res = await fetch(`${API_BASE}${path}`, { ...options, headers });

    if (res.status === 401 && retryOn401) {
      const newToken = await refreshAccessToken();
      if (newToken) {
        return apiFetch<T>(path, options, false);
      }
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      if (!import.meta.env.VITE_API_URL && !Capacitor.isNativePlatform()) {
        return await handleLocalApi<T>(path, options, token);
      }
      throw new ApiError(
        res.status || 502,
        'Backend API is not reachable at this URL. Set VITE_API_URL to your deployed backend server.',
      );
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiError(res.status, (data as { error?: string }).error || `Request failed (${res.status})`);
    }
    return data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const method = (options.method || 'GET').toUpperCase();
    if (!navigator.onLine && method !== 'GET' && path.startsWith('/workspace') && typeof options.body === 'string') {
      enqueueOfflineMutation(path, method, options.body);
      return handleLocalApi<T>(path, options, token);
    }
    if (!import.meta.env.VITE_API_URL && !Capacitor.isNativePlatform()) {
      return handleLocalApi<T>(path, options, token);
    }
    throw err;
  }
}

export function initOfflineAutoSync(): () => void {
  const onOnline = () => {
    void flushOfflineQueue((p, opts) => apiFetch(p, opts));
  };
  window.addEventListener('online', onOnline);
  return () => window.removeEventListener('online', onOnline);
}
