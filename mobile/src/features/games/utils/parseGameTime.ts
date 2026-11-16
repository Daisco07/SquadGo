/**
 * Разбирает дату «ДД.ММ.ГГГГ» и время «ЧЧ:ММ» в локальном часовом поясе устройства.
 * Возвращает null, если формат неверный или такой даты не существует (например, 31.02).
 */
export function parseLocalDateTime(date: string, time: string): Date | null {
  const d = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(date.trim());
  const t = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!d || !t) return null;

  const [day, month, year] = [Number(d[1]), Number(d[2]), Number(d[3])];
  const [hours, minutes] = [Number(t[1]), Number(t[2])];
  if (hours > 23 || minutes > 59) return null;

  const result = new Date(year, month - 1, day, hours, minutes, 0, 0);
  if (result.getFullYear() !== year || result.getMonth() !== month - 1 || result.getDate() !== day) return null;
  return result;
}
