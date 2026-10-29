'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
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

  useEffect(() => {
    const initAuth = async () => {
      try {
        const storedToken = localStorage.getItem('insuraa_superadmin_token');
        const storedUser = localStorage.getItem('insuraa_superadmin_user');

        if (storedToken && storedUser) {
          setUser(JSON.parse(storedUser));
          try {
            const res = await api.get('/v1/super-admin/auth/me');
            if (res.data.success && res.data.data) {
              setUser(res.data.data);
              localStorage.setItem('insuraa_superadmin_user', JSON.stringify(res.data.data));
            }
          } catch {
            localStorage.removeItem('insuraa_superadmin_token');
            localStorage.removeItem('insuraa_superadmin_user');
            setUser(null);
          }
        }
      } catch (err) {
        console.error('Failed to restore super admin auth session:', err);
      } finally {
        setLoading(false);
      }
    };

    initAuth();
  }, []);

  const login = async (email: string, password: string) => {
    const response = await api.post('/v1/super-admin/auth/login', { email, password });
    const { user: loggedInUser, tokens } = response.data.data;

    localStorage.setItem('insuraa_superadmin_token', tokens.accessToken);
    localStorage.setItem('insuraa_superadmin_user', JSON.stringify(loggedInUser));

    setUser(loggedInUser);
    router.push('/');
  };

  const logout = async () => {
    try {
      await api.post('/v1/super-admin/auth/logout');
    } catch {
      // Ignore network errors on logout
    } finally {
      localStorage.removeItem('insuraa_superadmin_token');
      localStorage.removeItem('insuraa_superadmin_user');
      setUser(null);
      router.push('/login');
    }
  };

  const refreshUser = async () => {
    try {
      const res = await api.get('/v1/super-admin/auth/me');
      if (res.data.success && res.data.data) {
        setUser(res.data.data);
        localStorage.setItem('insuraa_superadmin_user', JSON.stringify(res.data.data));
      }
    } catch {
      // Ignore
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
        refreshUser,
        isAuthenticated: !!user,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
