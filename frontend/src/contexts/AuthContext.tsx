import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AuthResponse, PublicUser } from '@shared/types';
import { api, logoutRequest, refreshSession, setAccessToken, setSessionExpiredHandler } from '../lib/api';

export type User = PublicUser;

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (data: Partial<Pick<User, 'name' | 'bio' | 'avatar'>>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // On page load, restore the session from the refresh cookie (if any).
  useEffect(() => {
    localStorage.removeItem('token'); // tokens used to live here; clean up old installs
    refreshSession().then((session) => setUser(session?.user ?? null)).finally(() => setLoading(false));
    setSessionExpiredHandler(() => setUser(null));
    return () => setSessionExpiredHandler(null);
  }, []);

  const startSession = (data: AuthResponse) => {
    setAccessToken(data.accessToken);
    setUser(data.user);
  };

  const login = async (email: string, password: string) => {
    startSession((await api.post<AuthResponse>('/auth/login', { email, password })).data);
  };

  const register = async (name: string, email: string, password: string) => {
    startSession((await api.post<AuthResponse>('/auth/register', { name, email, password })).data);
  };

  const logout = useCallback(async () => {
    await logoutRequest().catch(() => undefined);
    setUser(null);
  }, []);

  const updateProfile = async (data: Partial<Pick<User, 'name' | 'bio' | 'avatar'>>) => {
    setUser((await api.put<User>('/auth/profile', data)).data);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateProfile }}>
      {children}
    </AuthContext.Provider>
  );
};
