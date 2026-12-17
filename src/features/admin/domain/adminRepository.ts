import type { LaundryOrder, LaundryStatus } from '../../laundry/domain/models';
export interface StatusUpdateInput { orderId: string; expectedStatus: LaundryStatus; target: LaundryStatus }
export interface AdminRepository {
  load(signal: AbortSignal): Promise<readonly LaundryOrder[]>;
  update(input: StatusUpdateInput, signal: AbortSignal): Promise<LaundryOrder>;
  subscribe(listener: (orders: readonly LaundryOrder[]) => void): () => void;
  // True while a change of this order is saved on the device and not yet on the server (offline).
  isPending?(orderId: string): boolean;
  // True when the last load could not reach the server and returned the copy saved on the device.
  isOffline?(): boolean;
  // Pickup by QR: moves the finished order with this pickup code to `diambil`. Needs the server (no offline queue).
  confirmPickup(code: string, signal: AbortSignal): Promise<LaundryOrder>;
}
