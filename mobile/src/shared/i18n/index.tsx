import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { ApiError } from '@/shared/api/client';
import type { Lang, Named } from '@/shared/api/types';
import { kk } from './kk';
import { ru } from './ru';

export type Strings = typeof ru;
const DICTS: Record<Lang, Strings> = { ru, kk };
const KEY = 'squadgo.language';

type Ctx = { lang: Lang; t: Strings; setLang: (l: Lang) => void; name: (v: Named | null | undefined) => string; errorText: (e: unknown) => string };
const I18nContext = createContext<Ctx | null>(null);

async function stored(): Promise<Lang | null> {
  const v = Platform.OS === 'web' ? (typeof window === 'undefined' ? null : window.localStorage.getItem(KEY)) : await SecureStore.getItemAsync(KEY);
  return v === 'kk' || v === 'ru' ? v : null;
}

async function store(l: Lang) {
  if (Platform.OS === 'web') typeof window !== 'undefined' && window.localStorage.setItem(KEY, l);
  else await SecureStore.setItemAsync(KEY, l);
}

/**
 * Локализация интерфейса: русский и казахский (NFR-06).
 * Переключатель — в настройках профиля; все тексты интерфейса меняются сразу.
 */
export function I18nProvider({ children }: PropsWithChildren) {
  const [lang, setLangState] = useState<Lang>('ru');
  useEffect(() => { void stored().then((l) => l && setLangState(l)); }, []);

  const value = useMemo<Ctx>(() => {
    const t = DICTS[lang];
    return {
      lang,
      t,
      setLang: (l) => {
        setLangState(l);
        void store(l);
      },
      // Справочники приходят на двух языках (District, Sport: name_ru и name_kk).
      name: (v) => (v ? (lang === 'kk' ? v.nameKk : v.nameRu) : ''),
      errorText: (e) => {
        if (e instanceof ApiError) return t.errors[e.code] ?? e.message;
        return e instanceof Error ? e.message : t.common.error;
      },
    };
  }, [lang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n outside I18nProvider');
  return ctx;
}
