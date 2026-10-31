/**
 * Auth state for the super admin panel (AuthProvider + useAuth).
 *
 * Logs in through /v1/platform/auth/login (platform-scoped token; tenant users are refused). The
 * access token is kept per tab (lib/api.ts) and the refresh token only in an httpOnly cookie, so a
 * new tab restores the session silently through the cookie. Restores the profile with
 * /v1/platform/auth/me (which returns { user }), and logs out this device.
 */
'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import api, { USER_KEY, clearSession, getToken, refreshWithCookie, saveToken } from '@/lib/api';
import { User } from '@/types';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const loadMe = async () => {
    const res = await api.get('/v1/platform/auth/me');
    const me: User = res.data.data.user;
    setUser(me);
    window.sessionStorage.setItem(USER_KEY, JSON.stringify(me));
  };

  useEffect(() => {
    const initAuth = async () => {
      try {
        if (!getToken()) {
          // New tab: try the refresh cookie.
          if (!(await refreshWithCookie())) return;
        }
        const storedUser = window.sessionStorage.getItem(USER_KEY);
        if (storedUser) setUser(JSON.parse(storedUser));
        await loadMe();
      } catch {
        clearSession();
        setUser(null);
      } finally {
        setLoading(false);
      }
    };
    initAuth();
  }, []);

  const login = async (email: string, password: string) => {
    const response = await api.post('/v1/platform/auth/login', { email, password });
    const { user: loggedInUser, tokens } = response.data.data;
    saveToken(tokens.accessToken);
    window.sessionStorage.setItem(USER_KEY, JSON.stringify(loggedInUser));
    setUser(loggedInUser);
    router.push('/');
  };

  const logout = async () => {
    try {
      await api.post('/v1/platform/auth/logout', {}, { headers: { 'X-CSRF-Protection': '1' } });
    } catch {
      // Ignore network errors on logout
    } finally {
      clearSession();
      setUser(null);
      router.push('/login');
    }
  };

  const refreshUser = async () => {
    try {
      await loadMe();
    } catch {
      // Ignore; the API client handles expired sessions.
    }
  };

  return <AuthContext.Provider value={{ user, loading, login, logout, refreshUser, isAuthenticated: !!user }}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
