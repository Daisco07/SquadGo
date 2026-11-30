/**
 * Время хранится в UTC (NFR-08), а показывается по поясу площадки.
 * Все площадки MVP в Алматы: UTC+5 без перехода на летнее время.
 */
export const VENUE_UTC_OFFSET_HOURS = 5;

/** Границы календарного дня (YYYY-MM-DD по времени площадки) в UTC. */
export function venueDayRange(day: string) {
  const [y, m, d] = day.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1, d, -VENUE_UTC_OFFSET_HOURS));
  return { start, end: new Date(start.getTime() + 24 * 3600_000) };
}

export const hours = (h: number) => h * 3600_000;
