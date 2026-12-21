import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ApiError, apiFetch, getAuthToken, setAuthToken } from '../lib/api';
import { supabase } from '../lib/supabase';
import { Language } from '../i18n/translations';

export interface User {
  id: string;
  email: string;
  mobile: string;
  role: 'couple' | 'family_admin' | 'family_viewer' | 'sub_admin' | 'admin';
  bride_name: string;
  groom_name: string;
  full_name: string;
}

export function isAdminRole(role?: string | null): boolean {
  return role === 'admin' || role === 'sub_admin';
}

export interface Wedding {
  id: string;
  wedding_code: string;
  slug: string;
  owner_user_id: string;
  bride_name: string;
  groom_name: string;
  wedding_date: string;
  venue: string;
  city: string;
  welcome_message: string;
  cover_photo_url: string | null;
  couple_photo_url: string | null;
  upi_id: string | null;
  upi_payee_name: string | null;
  upi_note: string | null;
  subscription_tier: 'starter' | 'royal' | 'heritage';
  status: 'active' | 'suspended' | 'archived';
  is_demo: number;
  access_role?: 'owner' | 'admin' | 'viewer';
}

interface AuthContextValue {
  user: User | null;
  weddings: Wedding[];
  activeWedding: Wedding | null;
  setActiveWeddingId: (id: string) => void;
  loading: boolean;
  language: Language;
  setLanguage: (lang: Language) => void;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [weddings, setWeddings] = useState<Wedding[]>([]);
  const [activeWeddingId, setActiveWeddingId] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem('wb_lang');
    return saved === 'ml' || saved === 'hi' ? saved : 'en';
  });

  const handleSetLanguage = (lang: Language) => {
    setLanguage(lang);
    localStorage.setItem('wb_lang', lang);
  };

  const refreshSession = useCallback(async () => {
    const applyAuthPayload = (data: { user: User; weddings: Wedding[]; token?: string }) => {
      if (data.token) setAuthToken(data.token);
      setUser(data.user);
      setWeddings(data.weddings || []);
      if (data.weddings?.length) {
        setActiveWeddingId((prev) =>
          prev && data.weddings.some((w) => w.id === prev) ? prev : data.weddings[0].id
        );
      }
    };

    try {
      if (supabase && !getAuthToken()) {
        const { data: sbData } = await supabase.auth.getSession();
        if (sbData.session?.access_token) {
          setAuthToken(sbData.session.access_token);
        }
      }
      const data = await apiFetch<{ user: User; weddings: Wedding[]; token?: string }>(
        '/api/auth/me'
      );
      applyAuthPayload(data);
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      if ((status === 401 || status === 403) && supabase) {
        try {
          const { data: refreshed } = await supabase.auth.refreshSession();
          const freshAccess = refreshed.session?.access_token;
          if (freshAccess) {
            setAuthToken(freshAccess);
            const retryData = await apiFetch<{ user: User; weddings: Wedding[]; token?: string }>(
              '/api/auth/me',
              { headers: { Authorization: `Bearer ${freshAccess}` } }
            );
            applyAuthPayload(retryData);
            return;
          }
        } catch {
          // fall through to clearing invalid session
        }
      }

      if (status === 401 || status === 403) {
        setAuthToken(null);
        setUser(null);
        setWeddings([]);
        setActiveWeddingId('');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();

    if (!supabase) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED' && session?.access_token) {
        apiFetch<{ user: User; weddings: Wedding[]; token?: string }>('/api/auth/me', {
          headers: { Authorization: `Bearer ${session.access_token}` },
        })
          .then((data) => {
            if (data.token) setAuthToken(data.token);
            setUser(data.user);
            setWeddings(data.weddings || []);
          })
          .catch(() => undefined);
        return;
      }
      if (event === 'SIGNED_IN' && session?.access_token && !getAuthToken()) {
        setAuthToken(session.access_token);
        refreshSession();
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [refreshSession]);

  const logout = async () => {
    if (supabase) {
      await supabase.auth.signOut().catch(() => undefined);
    }
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    setAuthToken(null);
    setUser(null);
    setWeddings([]);
    setActiveWeddingId('');
  };

  const activeWedding =
    weddings.find((w) => w.id === activeWeddingId) || weddings[0] || null;

  return (
    <AuthContext.Provider
      value={{
        user,
        weddings,
        activeWedding,
        setActiveWeddingId,
        loading,
        language,
        setLanguage: handleSetLanguage,
        refreshSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
