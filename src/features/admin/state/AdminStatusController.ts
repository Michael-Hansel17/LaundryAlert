import type { LaundryOrder, LaundryStatus } from '../../laundry/domain/models';
import { nextStatus } from '../../laundry/domain/rules';
import type { AdminQueueFilter } from '../domain/models';
import type { AdminRepository } from '../domain/adminRepository';
import type { StatusSyncState, SyncConflict } from '../data/statusSync';
// Offline outbox (issue #5) as the controller sees it; absent in demo mode.
export interface StatusSyncSource {
  getSnapshot(): StatusSyncState;
  subscribe(listener: () => void): () => void;
  connect(): () => void;
  dismissConflicts(): void;
}
interface AdminState {
  loadStatus: 'loading' | 'loaded' | 'error';
  orders: readonly LaundryOrder[];
  loadError: string | null;
  filter: AdminQueueFilter;
  orderId: string | null;
  target: LaundryStatus | null;
  validationError: string | null;
  submitStatus: 'idle' | 'submitting' | 'success' | 'error';
  submitError: string | null;
  // Offline support: shown data is the device copy / the last change waits on the device / outbox summary.
  offline: boolean;
  queued: boolean;
  pendingCount: number;
  syncing: boolean;
  conflicts: readonly SyncConflict[];
}
const message = (e: unknown) => e instanceof Error ? e.message : 'Layanan gagal. Silakan coba lagi.';
export class AdminStatusController {
  private state: AdminState;
  private listeners = new Set<() => void>();
  private loadAbort?: AbortController;
  private submitAbort?: AbortController;
  private version = 0;
  constructor(private repository: AdminRepository, orderId: string | null = null, private sync?: StatusSyncSource) {
    const outbox = sync?.getSnapshot();
    this.state = { loadStatus: 'loading', orders: [], loadError: null, filter: 'semua', orderId,
      target: null, validationError: null, submitStatus: 'idle', submitError: null,
      offline: false, queued: false, pendingCount: outbox?.pending.length ?? 0, syncing: outbox?.syncing ?? false, conflicts: outbox?.conflicts ?? [] };
  }
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private patch(update: Partial<AdminState>) {
    this.state = { ...this.state, ...update };
    this.listeners.forEach((listener) => listener());
  }
  connect() {
    const unsubscribe = this.repository.subscribe((orders) => {
      if (this.state.loadStatus === 'loaded') this.patch({ orders });
    });
    const unsubscribeSync = this.sync?.subscribe(() => this.syncChanged());
    const disconnectSync = this.sync?.connect();
    void this.load();
    return () => { unsubscribe(); unsubscribeSync?.(); disconnectSync?.(); this.dispose(); };
  }
  async load() {
    if (this.state.submitStatus === 'submitting') return;
    this.loadAbort?.abort();
    const abort = this.loadAbort = new AbortController();
    const version = ++this.version;
    this.patch({ loadStatus: 'loading', loadError: null, target: null, validationError: null, submitStatus: 'idle', submitError: null });
    try {
      const orders = await this.repository.load(abort.signal);
      if (!abort.signal.aborted && version === this.version) this.patch({ loadStatus: 'loaded', orders, offline: this.repository.isOffline?.() ?? false });
    } catch (e) {
      if (!abort.signal.aborted && version === this.version) this.patch({ loadStatus: 'error', orders: [], loadError: message(e) });
    }
  }
  private syncChanged() {
    const outbox = this.sync!.getSnapshot();
    const sent = outbox.pending.length < this.state.pendingCount;
    const queued = this.state.queued && outbox.pending.some((change) => change.orderId === this.state.orderId);
    // Something reached the server, so the connection is back.
    this.patch({ pendingCount: outbox.pending.length, syncing: outbox.syncing, conflicts: outbox.conflicts, queued, ...(sent ? { offline: false } : {}) });
  }
  dismissConflicts() { this.sync?.dismissConflicts(); }
  setFilter(filter: AdminQueueFilter) { if (this.state.submitStatus !== 'submitting') this.patch({ filter }); }
  setTarget(target: LaundryStatus) {
    if (this.state.submitStatus !== 'submitting') this.patch({ target, validationError: null, submitError: null, submitStatus: 'idle' });
  }
  async submit() {
    const state = this.state;
    // Lock synchronously before await; UI disabled state alone is insufficient.
    if (state.submitStatus === 'submitting' || state.submitStatus === 'success' || state.loadStatus !== 'loaded') return;
    const order = state.orders.find((entry) => entry.id === state.orderId);
    if (!order || !state.target || nextStatus(order.status) !== state.target) {
      this.patch({ validationError: !order ? 'Pilih laundry yang tersedia.' : !state.target ? 'Pilih status tujuan terlebih dahulu.' : 'Status harus maju satu tahap sesuai urutan.' });
      return;
    }
    const abort = this.submitAbort = new AbortController();
    this.patch({ submitStatus: 'submitting', submitError: null, validationError: null, queued: false });
    try {
      const updated = await this.repository.update({ orderId: order.id, expectedStatus: order.status, target: state.target }, abort.signal);
      if (!abort.signal.aborted) this.patch({ orders: this.state.orders.map((entry) => entry.id === updated.id ? updated : entry), submitStatus: 'success', target: null,
        queued: this.repository.isPending?.(updated.id) ?? false });
    } catch (e) {
      if (!abort.signal.aborted) this.patch({ submitStatus: 'error', submitError: message(e) });
    }
  }
  dispose() { this.loadAbort?.abort(); this.submitAbort?.abort(); this.version += 1; }
}
