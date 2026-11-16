const NBSP = ' ';

/**
 * «3 500 ₸» с неразрывными пробелами: знак валюты и разряды никогда не переносятся
 * на отдельную строку. Разряды группируем вручную, не полагаясь на Intl в Hermes.
 */
export function formatPrice(value: number) {
  const digits = Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return `${digits}${NBSP}₸`;
}
