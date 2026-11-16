export type GameStatusTone = 'available' | 'warning' | 'success';

export type Game = {
  id: string;
  sport: string;
  title: string;
  venue: string;
  district: string;
  city: string;
  date: string;
  time: string;
  level: string;
  pricePerSeat: number;
  seatsTaken: number;
  seatsTotal: number;
  statusLabel: string;
  statusTone: GameStatusTone;
  /** Игра отменена или завершена — бронировать нельзя. */
  closed: boolean;
  /** Все места заняты. */
  full: boolean;
  favorite: boolean;
  isBooked: boolean;
  isOrganizer: boolean;
};
