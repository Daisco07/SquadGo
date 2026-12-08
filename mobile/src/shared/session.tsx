import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { Api } from '@/shared/api/endpoints';
import { getAccessToken, getRefreshToken, saveTokens } from '@/shared/api/client';
import type { Me, Session } from '@/shared/api/types';
import { useI18n } from '@/shared/i18n';

type Ctx = {
  user: Me | null;
  ready: boolean;
  signIn: (s: Session) => Promise<void>;
  signOut: () => Promise<void>;
  reload: () => Promise<Me | null>;
  setUser: (u: Me) => void;
};

const SessionContext = createContext<Ctx | null>(null);

/** Текущий пользователь и его роль: от роли зависит доступный интерфейс (FR-02). */
export function SessionProvider({ children }: PropsWithChildren) {
  const { setLang } = useI18n();
  const [user, setUserState] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);

  const setUser = useCallback((u: Me) => {
    setUserState(u);
    setLang(u.language);
  }, [setLang]);

  const reload = useCallback(async () => {
    if (!(await getAccessToken())) {
      setUserState(null);
      return null;
    }
    try {
      const me = await Api.me();
      setUser(me);
      return me;
    } catch {
      setUserState(null);
      return null;
    }
  }, [setUser]);

  useEffect(() => { void reload().finally(() => setReady(true)); }, [reload]);

  const value = useMemo<Ctx>(() => ({
    user,
    ready,
    setUser,
    reload,
    signIn: async (s) => {
      await saveTokens(s);
      setUser(s.user);
    },
    signOut: async () => {
      const rt = await getRefreshToken();
      if (rt) await Api.logout(rt).catch(() => undefined);
      await saveTokens(null);
      setUserState(null);
    },
  }), [user, ready, setUser, reload]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession outside SessionProvider');
  return ctx;
}

/** Домашний экран по роли. */
export const homeFor = (u: Me | null) => {
  if (!u) return '/login';
  if (u.role === 'ADMIN') return '/(admin)/complaints';
  if (!u.profileCompletedAt) return '/complete-profile';
  return u.role === 'LANDLORD' ? '/(landlord)/venues' : '/(player)/feed';
};
