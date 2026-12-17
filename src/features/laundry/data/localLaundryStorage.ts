import type { LaundryOrder } from '../domain/models';
import { isRecord, validOrder } from '../domain/orderValidation';

export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export interface LocalLaundryData {
  version: 1;
  orders: LaundryOrder[];
  sequence: number;
  // Id of the account whose server list these orders are (last full refresh from the backend).
  // Absent for demo data and the seed, which must never be shown as an offline copy of the server.
  syncedFor?: string;
}

export const LAUNDRY_STORAGE_KEY = '@laundryalert/laundry/v1';

// One versioned JSON document: deleting the last order saves [], never reseeds it.
// No password or active login session is stored in this feature.
export class LocalLaundryStorage {
  constructor(private storage: KeyValueStorage) {}
  async read(): Promise<LocalLaundryData | null> {
    const raw = await this.storage.getItem(LAUNDRY_STORAGE_KEY);
    if (raw === null) return null;
    try {
      const data: unknown = JSON.parse(raw);
      if (!isRecord(data) || data.version !== 1 || !Number.isSafeInteger(data.sequence) || (data.sequence as number) < 0
        || !Array.isArray(data.orders) || !data.orders.every(validOrder)
        || new Set(data.orders.map((order) => order.id)).size !== data.orders.length
        || (data.syncedFor !== undefined && typeof data.syncedFor !== 'string')) throw new Error();
      return data as unknown as LocalLaundryData;
    } catch {
      throw new Error('Data laundry lokal tidak valid atau versinya belum didukung. Data asli tetap disimpan.');
    }
  }
  async write(data: LocalLaundryData): Promise<void> {
    await this.storage.setItem(LAUNDRY_STORAGE_KEY, JSON.stringify(data));
  }
}
