/** Приводит номер Казахстана к виду +7XXXXXXXXXX; null — если номер не похож на казахстанский мобильный. */
export function normalizeKzPhone(raw: string): string | null {
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('8')) digits = `7${digits.slice(1)}`;
  if (digits.length === 10 && digits.startsWith('7')) digits = `7${digits}`;
  if (digits.length !== 11 || !digits.startsWith('7')) return null;
  // Мобильные коды операторов Казахстана: 700–708, 747, 750–751, 760–764, 771, 775–778.
  if (!/^7(70[0-8]|747|75[01]|76[0-4]|77[15-8])/.test(digits)) return null;
  return `+${digits}`;
}
