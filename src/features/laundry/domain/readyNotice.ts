import { formatKg } from '../../../shared/utils/format';
import type { LaundryOrder } from './models';

// Text of the "laundry selesai" alert. The app (local notification) and the server (push) both use it,
// so a resident sees the same message whichever one delivers it.
export const readyNotice = (order: Pick<LaundryOrder, 'id' | 'estimatedWeightKg'>) => ({
  title: 'Laundry siap diambil',
  body: `Cucian ${formatKg(order.estimatedWeightKg)} (${order.id}) sudah selesai. Silakan ambil di petugas.`,
});

// Expo push tokens look like ExponentPushToken[xxxxxxxx] (older SDKs: ExpoPushToken[...]).
export const isExpoPushToken = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 200 && /^Expo(?:nent)?PushToken\[[\w-]+\]$/.test(value);
