import { APP_TIME_ZONE } from '../../config/constants';

export const formatDate = (date: string | Date) => new Intl.DateTimeFormat('id-ID', {
  timeZone: APP_TIME_ZONE, day: 'numeric', month: 'short', year: 'numeric',
  hour: '2-digit', minute: '2-digit',
}).format(new Date(date));

export const formatKg = (weight: number) => `${weight.toLocaleString('id-ID', { maximumFractionDigits: 2 })} kg`;
export const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Terjadi masalah. Silakan coba lagi.';

// Queue rows: "17 Des, 23.14". Bags rarely wait across a year, so the year is left to the detail screen.
const shortDay = new Intl.DateTimeFormat('id-ID', { timeZone: APP_TIME_ZONE, day: 'numeric', month: 'short' });
const shortTime = new Intl.DateTimeFormat('id-ID', { timeZone: APP_TIME_ZONE, hour: '2-digit', minute: '2-digit' });
export const formatShortDate = (date: string | Date) => `${shortDay.format(new Date(date))}, ${shortTime.format(new Date(date))}`;
