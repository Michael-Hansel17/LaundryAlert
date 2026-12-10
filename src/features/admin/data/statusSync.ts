import type { DemoStore } from '../../laundry/data/demoStore';
import type { KeyValueStorage } from '../../laundry/data/localLaundryStorage';
import { ApiError } from '../../laundry/data/orderDto';
import type { OrdersGateway } from '../../laundry/data/ordersGateway';
import { LAUNDRY_STATUSES, type LaundryOrder, type LaundryStatus } from '../../laundry/domain/models';
import { isRecord } from '../../laundry/domain/orderValidation';
import { transitionOrder } from '../../laundry/domain/rules';
import { logger } from '../../../shared/services/logger';
import type { StatusUpdateInput } from '../domain/adminRepository';

// Issue #5: a status change made while the connection is down is kept on the device
// (outbox in AsyncStorage) and sent automatically once the server can be reached again.
//   - changes are replayed in the order they were made; each still carries expectedStatus,
//     so the server's 409 check stays the conflict detector
//   - conflict (server state moved on, order deleted, access revoked): the server wins, the
//     change and every later change of that order are dropped and the admin is told
//   - network down / timeout / 5xx: stop and keep the rest for the next attempt

export interface PendingStatusChange extends StatusUpdateInput { id: string; queuedAt: string }
export interface SyncConflict { orderId: string; target: LaundryStatus; message: string }
export interface StatusSyncState { pending: readonly PendingStatusChange[]; conflicts: readonly SyncConflict[]; syncing: boolean }
export interface FlushResult { sent: number; conflicts: number; remaining: number; offline: boolean }

interface Outbox { version: 1; changes: PendingStatusChange[] }
export const statusOutboxKey = (userId: string) => `@laundryalert/admin-outbox/v1/${userId}`;
export const RETRY_MS = 15000;

const isStatus = (value: unknown): value is LaundryStatus => LAUNDRY_STATUSES.includes(value as LaundryStatus);
const validChange = (value: unknown): value is PendingStatusChange => isRecord(value)
  && typeof value.id === 'string' && typeof value.orderId === 'string' && typeof value.queuedAt === 'string'
  && isStatus(value.expectedStatus) && isStatus(value.target);

// Network-level failures are worth retrying; an HTTP answer below 500 is the server's final word.
export const isOfflineError = (error: unknown) => error instanceof ApiError && (error.kind === 'network' || error.kind === 'timeout');
const isRetryable = (error: unknown) => isOfflineError(error) || (error instanceof ApiError && error.kind === 'http' && (error.status ?? 500) >= 500);
const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Server menolak perubahan status.';

export class StatusSyncEngine {
  private changes: PendingStatusChange[] = [];
  private conflicts: SyncConflict[] = [];
  private syncing = false;
  private loaded: Promise<void>;
  private queue: Promise<unknown> = Promise.resolve(); // serializes outbox writes and flushes
  private listeners = new Set<() => void>();
  private state: StatusSyncState = { pending: [], conflicts: [], syncing: false };
  private sequence = 0;
  private users = 0;
  private timer?: ReturnType<typeof setInterval>;
  private stopForeground?: () => void;
  // Set once the order list came from the server in this app run; before that the local store
  // may still hold demo seed data, which must never be shown as the "offline copy".
  hasServerData = false;

  constructor(
    private store: DemoStore,
    private gateway: OrdersGateway,
    private storage: KeyValueStorage,
    private userId: string,
    private options: { clock?: () => Date; retryMs?: number; onForeground?: (listener: () => void) => () => void } = {},
  ) {
    this.loaded = this.read();
  }

  private signedIn() {
    const user = this.store.getSnapshot().user;
    return user?.id === this.userId && user.role === 'admin';
  }
  private now() { return (this.options.clock ?? (() => new Date()))(); }
  private key() { return statusOutboxKey(this.userId); }

  private async read() {
    try {
      const raw = await this.storage.getItem(this.key());
      if (raw === null) return;
      const data: unknown = JSON.parse(raw);
      if (!isRecord(data) || data.version !== 1 || !Array.isArray(data.changes)) throw new Error('format');
      this.changes = data.changes.filter(validChange);
      if (this.changes.length !== data.changes.length) logger.warn('sync', 'Sebagian antrean status tidak valid dan diabaikan');
    } catch (error) {
      logger.error('sync', 'Antrean status di perangkat tidak dapat dibaca', { error });
      this.changes = [];
    }
    this.emit();
  }
  private async write() {
    const data: Outbox = { version: 1, changes: this.changes };
    await this.storage.setItem(this.key(), JSON.stringify(data));
  }
  private emit() {
    this.state = { pending: [...this.changes], conflicts: [...this.conflicts], syncing: this.syncing };
    this.listeners.forEach((listener) => listener());
  }
  private serialize<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => { await this.loaded; return task(); });
    this.queue = run.then(() => undefined, () => undefined);
    return run;
  }

  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  async ready() { await this.loaded; }
  hasPending(orderId: string) { return this.changes.some((change) => change.orderId === orderId); }
  dismissConflicts() { this.conflicts = []; this.emit(); }

  // Keeps the change on the device and shows it right away on every screen.
  enqueue(input: StatusUpdateInput): Promise<LaundryOrder> {
    return this.serialize(async () => {
      const current = this.store.getSnapshot().orders.find((order) => order.id === input.orderId);
      if (!current) throw new Error('Laundry tidak ditemukan.');
      if (current.status !== input.expectedStatus) throw new Error('Status sudah berubah. Muat ulang data sebelum menyimpan.');
      const optimistic = transitionOrder(current, input.target, this.now().toISOString());
      const change: PendingStatusChange = { ...input, id: `${this.now().getTime().toString(36)}-${++this.sequence}`, queuedAt: this.now().toISOString() };
      this.changes = [...this.changes, change];
      await this.write();
      await this.store.upsertRemoteOrder(optimistic);
      logger.info('sync', 'Perubahan status disimpan untuk dikirim nanti', { orderId: input.orderId, target: input.target, pending: this.changes.length });
      this.emit();
      return optimistic;
    });
  }

  // Sends what is waiting, oldest first. Safe to call often: runs one at a time.
  flush(signal?: AbortSignal): Promise<FlushResult> {
    return this.serialize(async () => {
      const result: FlushResult = { sent: 0, conflicts: 0, remaining: this.changes.length, offline: false };
      if (this.changes.length === 0) return result;
      this.syncing = true; this.emit();
      try {
        while (this.changes.length > 0) {
          if (signal?.aborted || !this.signedIn()) break; // signed out: keep the rest for this admin's next session
          const change = this.changes[0];
          try {
            const order = await this.gateway.updateStatus(change.orderId, change.expectedStatus, change.target, signal ?? new AbortController().signal);
            this.changes = this.changes.slice(1);
            await this.write();
            result.sent += 1;
            try { await this.store.upsertRemoteOrder(order); } catch { /* server has it; the next load shows it */ }
          } catch (error) {
            if (!this.signedIn()) break;
            if (signal?.aborted) break;
            if (isRetryable(error)) { result.offline = isOfflineError(error); break; }
            // Server rejected it: drop it and every later change of the same order (they depend on it).
            const dropped = this.changes.filter((entry) => entry.orderId === change.orderId);
            this.changes = this.changes.filter((entry) => entry.orderId !== change.orderId);
            await this.write();
            this.conflicts = [...this.conflicts, { orderId: change.orderId, target: change.target, message: errorMessage(error) }];
            result.conflicts += 1;
            logger.warn('sync', 'Perubahan status offline ditolak server', { orderId: change.orderId, target: change.target, dropped: dropped.length, error });
          }
        }
        if (result.conflicts > 0 && !signal?.aborted && this.signedIn()) {
          // Server wins: replace the optimistic copy with the server's data.
          try { await this.store.replaceOrders(this.overlay(await this.gateway.list(signal ?? new AbortController().signal))); }
          catch (error) { logger.warn('sync', 'Gagal memuat ulang setelah konflik', { error }); }
        }
      } finally {
        result.remaining = this.changes.length;
        this.syncing = false;
        if (result.sent || result.conflicts) logger.info('sync', 'Sinkronisasi status selesai', { ...result });
        this.emit();
      }
      return result;
    });
  }

  // Server list + changes still waiting, so a refresh never shows an older status than the admin chose.
  overlay(orders: readonly LaundryOrder[]): LaundryOrder[] {
    let result = [...orders];
    for (const change of this.changes) {
      result = result.map((order) => {
        if (order.id !== change.orderId || order.status !== change.expectedStatus) return order;
        try { return transitionOrder(order, change.target, change.queuedAt); } catch { return order; }
      });
    }
    return result;
  }

  // Background retry while an admin screen is open: every retryMs and when the app returns to the foreground.
  connect() {
    if (this.users++ === 0) {
      const attempt = () => { if (this.changes.length > 0 && !this.syncing) void this.flush().catch(() => undefined); };
      this.timer = setInterval(attempt, this.options.retryMs ?? RETRY_MS);
      this.stopForeground = this.options.onForeground?.(attempt);
      void this.loaded.then(attempt);
    }
    return () => {
      if (--this.users > 0) return;
      clearInterval(this.timer); this.timer = undefined;
      this.stopForeground?.(); this.stopForeground = undefined;
    };
  }
}
