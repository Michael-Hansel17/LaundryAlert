import type { LaundryStatus } from '../../laundry/domain/models';

// 'aktif' = everything staff still have to handle (not yet `diambil`); the queue opens on it.
export type AdminQueueFilter = 'aktif' | 'semua' | LaundryStatus;
