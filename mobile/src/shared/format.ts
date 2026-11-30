import type { District, Lang, Named } from '@/shared/api/types';

/** Время показывается по поясу площадки (Алматы, UTC+5), а не по поясу устройства (NFR-08). */
export const VENUE_OFFSET_H = 5;
const NBSP = ' ';

const MONTHS: Record<Lang, string[]> = {
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
  kk: ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'],
};
const WEEKDAYS: Record<Lang, string[]> = {
  ru: ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'],
  kk: ['жс', 'дс', 'сс', 'ср', 'бс', 'жм', 'сб'],
};

/** Дата в поясе площадки как «поддельный» UTC — чтобы брать getUTC* без учёта пояса устройства. */
const local = (iso: string | Date) => new Date(new Date(iso).getTime() + VENUE_OFFSET_H * 3600_000);
const two = (n: number) => String(n).padStart(2, '0');

export function formatPrice(value: number) {
  const [int, frac] = Math.abs(value).toFixed(2).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return `${value < 0 ? '−' : ''}${grouped}${frac === '00' ? '' : `,${frac}`}${NBSP}₸`;
}

export const formatTime = (iso: string) => {
  const d = local(iso);
  return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
};

export const formatRange = (start: string, end: string) => `${formatTime(start)}–${formatTime(end)}`;

export function formatDay(iso: string, lang: Lang, withWeekday = true) {
  const d = local(iso);
  const base = lang === 'kk' ? `${d.getUTCDate()} ${MONTHS.kk[d.getUTCMonth()]}` : `${d.getUTCDate()} ${MONTHS.ru[d.getUTCMonth()]}`;
  return withWeekday ? `${base}, ${WEEKDAYS[lang][d.getUTCDay()]}` : base;
}

export const formatDateTime = (iso: string, lang: Lang) => `${formatDay(iso, lang)} · ${formatTime(iso)}`;

/** YYYY-MM-DD по времени площадки (для фильтра ленты и календаря). */
export function venueDate(offsetDays = 0, from: Date = new Date()) {
  const d = local(new Date(from.getTime() + offsetDays * 86_400_000));
  return `${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())}`;
}

export function dayLabel(ymd: string, lang: Lang) {
  const [y, m, d] = ymd.split('-').map(Number);
  return formatDay(new Date(Date.UTC(y, m - 1, d, 12 - VENUE_OFFSET_H)).toISOString(), lang);
}

/** ISO-время из даты YYYY-MM-DD и ЧЧ:ММ по поясу площадки. */
export function venueIso(ymd: string, hhmm: string) {
  const [y, m, d] = ymd.split('-').map(Number);
  const [h, min] = hhmm.split(':').map(Number);
  return new Date(Date.UTC(y, m - 1, d, h - VENUE_OFFSET_H, min)).toISOString();
}

/** Телефон для показа владельцу: +7 701 123 45 67. */
export const formatPhone = (p: string | null) =>
  p ? p.replace(/^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/, `+7${NBSP}$1${NBSP}$2${NBSP}$3${NBSP}$4`) : '—';

/** Город района как справочное значение (ru/kk). */
export const cityOf = (d: District): Named => ({ nameRu: d.cityRu, nameKk: d.cityKk });

/** «Район, Город» на выбранном языке. */
export const districtLabel = (d: District, name: (v: Named) => string) => `${name(d)}, ${name(cityOf(d))}`;
