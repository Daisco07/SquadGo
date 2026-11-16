import { apiFetch } from '@/shared/api/client';

export type Venue = {
  id: string;
  name: string;
  city: string;
  district: string;
  address: string;
  pricePerHour: number | null;
};

export function getVenues() {
  return apiFetch<Venue[]>('/venues');
}
