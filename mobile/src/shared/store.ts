import { useSyncExternalStore } from 'react';
import { Api } from '@/shared/api/endpoints';
import type { AvailableSlot, City, Dict, District, Lang } from '@/shared/api/types';

/** Маленькое общее состояние между экранами (без сторонних библиотек). */
function createStore<T>(initial: T) {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set: (patch: Partial<T>) => {
      state = { ...state, ...patch };
      listeners.forEach((l) => l());
    },
    reset: () => {
      state = initial;
      listeners.forEach((l) => l());
    },
    // Имя начинается с «use» + заглавная буква: React Compiler распознаёт это как хук и не кэширует вызов.
    useValue: () =>
      useSyncExternalStore(
        (l) => {
          listeners.add(l);
          return () => listeners.delete(l);
        },
        () => state,
      ),
  };
}

/** Фильтры ленты (FR-04): вид спорта, дата, город, район, цена. city — ключ города (название на русском). */
export const filtersStore = createStore<{ sportId?: number; city?: string; districtId?: number; date?: string; priceMin?: number; priceMax?: number }>({});

/** Черновик регистрации: данные собираются на трёх шагах и отправляются в конце (UC-01). */
export const registrationStore = createStore<{
  method: 'sms' | 'email';
  phone?: string;
  registrationToken?: string;
  email?: string;
  password?: string;
  name?: string;
  role?: 'PLAYER' | 'LANDLORD';
  consent?: boolean;
  language?: Lang;
}>({ method: 'sms' });

/** Черновик создания игры: выбранные часы площадки (UC-12 → UC-03). */
export const createGameStore = createStore<{ slot?: AvailableSlot; sportId?: number; seatsTotal?: string; minPlayers?: string; pricePerSeat?: string }>({});

type Dictionaries = { cities: City[]; districts: District[]; sports: Dict[] };
let dictionaries: Dictionaries | null = null;
const dictStore = createStore<Dictionaries>({ cities: [], districts: [], sports: [] });

/** Справочники городов, районов и видов спорта (ru/kk) — загружаются один раз. */
export function useDictionaries() {
  const value = dictStore.useValue();
  if (!dictionaries) {
    dictionaries = { cities: [], districts: [], sports: [] };
    void Api.dictionaries()
      .then((d) => {
        dictionaries = d;
        dictStore.set(d);
      })
      .catch(() => {
        dictionaries = null;
      });
  }
  return value;
}
