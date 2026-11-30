import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useI18n } from '@/shared/i18n';

/** Загрузка данных экрана с обновлением при каждом возврате на экран. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const { errorText } = useI18n();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const reload = useCallback(async () => {
    try {
      setError(null);
      setData(await fnRef.current());
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errorText, ...deps]);

  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  return { data, error, loading, reload, setData };
}
