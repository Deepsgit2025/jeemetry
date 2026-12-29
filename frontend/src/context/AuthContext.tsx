import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  apiFetch,
  clearTokens,
  getAccessToken,
  getOrCreateDeviceId,
  saveTokens,
} from '../api/client';
import { RewardToast } from '../components/ui/RewardToast';
import type { AuthResponse, RewardGrant, UserProfile } from '../types';

interface AuthState {
  user: {
    id: string;
    email: string;
    emailVerified?: boolean;
    totpEnabled?: boolean;
    role?: string;
    created_at: string;
  } | null;
  profile: UserProfile | null;
  isPremium: boolean;
  loading: boolean;
  login: (email: string, password: string, totpCode?: string) => Promise<void>;
  register: (email: string, password: string, fullName: string) => Promise<{ devVerificationCode?: string }>;
  googleLogin: (idToken: string) => Promise<void>;
  clerkSync: (clerkUserId: string, email: string, fullName: string) => Promise<void>;
  registerClerkSignOut: (fn: () => Promise<void>) => void;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  showReward: (reward: RewardGrant | null | undefined) => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthState['user']>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isPremium, setIsPremium] = useState(true);
  const [loading, setLoading] = useState(true);
  const [rewardToast, setRewardToast] = useState<RewardGrant | null>(null);
  const [clerkSignOutFn, setClerkSignOutFn] = useState<(() => Promise<void>) | null>(null);

  const refreshMe = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) {
      setUser(null);
      setProfile(null);
      setIsPremium(false);
      setLoading(false);
      return;
    }
    try {
      const data = await apiFetch<{
        user: AuthState['user'];
        profile: UserProfile | null;
        isPremium: boolean;
      }>('/auth/me');
      setUser(data.user);
      setProfile(data.profile);
      setIsPremium(true);
    } catch {
      await clearTokens();
      setUser(null);
      setProfile(null);
      setIsPremium(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const login = async (email: string, password: string, totpCode?: string) => {
    const device = await getOrCreateDeviceId();
    const res = await apiFetch<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, ...(totpCode ? { totpCode } : {}), ...device }),
    });
    await saveTokens(res.accessToken, res.refreshToken);
    setUser(res.user);
    setProfile(res.profile);
    setIsPremium(true);
  };

  const register = async (email: string, password: string, fullName: string) => {
    const device = await getOrCreateDeviceId();
    const res = await apiFetch<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, fullName, ...device }),
    });
    await saveTokens(res.accessToken, res.refreshToken);
    setUser(res.user);
    setProfile(res.profile);
    setIsPremium(true);
    return { devVerificationCode: res.devVerificationCode };
  };

  const googleLogin = async (idToken: string) => {
    const device = await getOrCreateDeviceId();
    const res = await apiFetch<AuthResponse>('/auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken, ...device }),
    });
    await saveTokens(res.accessToken, res.refreshToken);
    setUser(res.user);
    setProfile(res.profile);
    setIsPremium(true);
  };

  const clerkSync = useCallback(async (clerkUserId: string, email: string, fullName: string) => {
    const device = await getOrCreateDeviceId();
    const res = await apiFetch<AuthResponse>('/auth/clerk-sync', {
      method: 'POST',
      body: JSON.stringify({ clerkUserId, email, fullName, ...device }),
    });
    await saveTokens(res.accessToken, res.refreshToken);
    setUser(res.user);
    setProfile(res.profile);
    setIsPremium(true);
  }, []);

  const registerClerkSignOut = useCallback((fn: () => Promise<void>) => {
    setClerkSignOutFn(() => fn);
  }, []);

  const logout = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    }
    if (clerkSignOutFn) {
      try {
        await clerkSignOutFn();
      } catch {
        // Ignore Clerk sign-out errors
      }
    }
    await clearTokens();
    setUser(null);
    setProfile(null);
    setIsPremium(false);
  };

  const showReward = useCallback(
    (reward: RewardGrant | null | undefined) => {
      if (!reward) return;
      setRewardToast(reward);
      void refreshMe();
      setTimeout(() => {
        setRewardToast((prev) => (prev === reward ? null : prev));
      }, 5000);
    },
    [refreshMe],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isPremium,
        loading,
        login,
        register,
        googleLogin,
        clerkSync,
        registerClerkSignOut,
        logout,
        refreshMe,
        showReward,
      }}
    >
      {children}
      <RewardToast reward={rewardToast} onClose={() => setRewardToast(null)} />
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
