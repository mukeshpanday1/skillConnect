import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setAuthToken, setUnauthorizedHandler } from './api';
import { getStoredToken, setStoredToken } from './storage';
import { connectSocket, disconnectSocket } from './realtime';
import { registerForPush } from './push';
import { User } from './types';

interface AuthState {
  user: User | null;
  loading: boolean;
  guestMode: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (input: { name: string; email: string; password: string; phone?: string; city?: string }) => Promise<{ devCode?: string }>;
  continueAsGuest: () => void;
  logout: () => Promise<void>;
  setUser: (u: User) => void;
  refreshUser: () => Promise<void>;
  devEmailCode: string | null;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [guestMode, setGuestMode] = useState(false);
  const [devEmailCode, setDevEmailCode] = useState<string | null>(null);

  const startSession = useCallback(async (token: string, u: User) => {
    setAuthToken(token);
    await setStoredToken(token);
    connectSocket(token);
    setUser(u);
    setGuestMode(false);
    registerForPush();
  }, []);

  const logout = useCallback(async () => {
    disconnectSocket();
    setAuthToken(null);
    await setStoredToken(null);
    setUser(null);
    setGuestMode(false);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout();
    });
    (async () => {
      try {
        const token = await getStoredToken();
        if (token) {
          setAuthToken(token);
          const { user: u } = await api.get<{ user: User }>('/users/me');
          await startSession(token, u);
        }
      } catch {
        await logout();
      } finally {
        setLoading(false);
      }
    })();
    return () => setUnauthorizedHandler(null);
  }, [logout, startSession]);

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      guestMode,
      devEmailCode,
      logout,
      continueAsGuest: () => setGuestMode(true),
      setUser,
      login: async (email, password) => {
        const r = await api.post<{ token: string; user: User }>('/auth/login', { email, password });
        await startSession(r.token, r.user);
      },
      register: async (input) => {
        const r = await api.post<{ token: string; user: User; devCode?: string }>('/auth/register', input);
        await startSession(r.token, r.user);
        setDevEmailCode(r.devCode ?? null);
        return { devCode: r.devCode };
      },
      refreshUser: async () => {
        const { user: u } = await api.get<{ user: User }>('/users/me');
        setUser(u);
      },
    }),
    [user, loading, guestMode, logout, startSession, devEmailCode]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}
