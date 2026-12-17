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
/**
 * A change made from a queue card. Each card saves on its own, so one slow request never locks the rest of the queue.
 * scheduled: waiting UNDO_MS so a mistaken tap can be taken back; saving: request in flight; error: kept on the card for retry.
 */
export interface CardSave { phase: 'scheduled' | 'saving' | 'error'; target: LaundryStatus; error?: string }
interface AdminState {
  loadStatus: 'loading' | 'loaded' | 'error';
  orders: readonly LaundryOrder[];
  loadError: string | null;
  filter: AdminQueueFilter;
  orderId: string | null;
  // Order the current status change applies to: the opened order on the detail screen, any card on the queue.
  activeId: string | null;
  target: LaundryStatus | null;
  validationError: string | null;
  submitStatus: 'idle' | 'submitting' | 'success' | 'error';
  submitError: string | null;
  // Stage awaiting the admin's confirmation (only stages that cannot be taken back and reach the resident).
  confirming: { orderId: string; target: LaundryStatus } | null;
  // Queue only (orderId null): per-card saves, and the last change that reached the server or the device outbox.
  cards: Readonly<Record<string, CardSave>>;
  lastSaved: { orderId: string; queued: boolean } | null;
  // Offline support: shown data is the device copy / the last change waits on the device / outbox summary.
  offline: boolean;
  queued: boolean;
  pendingCount: number;
  syncing: boolean;
  conflicts: readonly SyncConflict[];
}
const message = (e: unknown) => e instanceof Error ? e.message : 'Layanan gagal. Silakan coba lagi.';
// Status only moves forward, so these steps ask first: `selesai` notifies the resident, `diambil` closes the order.
export const CONFIRMED_STATUSES: readonly LaundryStatus[] = ['selesai', 'diambil'];
// How long a queue tap waits before it is sent. Long enough to notice a wrong card, short enough to keep working.
export const UNDO_MS = 4000;
export class AdminStatusController {
  private state: AdminState;
  private listeners = new Set<() => void>();
  private loadAbort?: AbortController;
  private submitAbort?: AbortController;
  private version = 0;
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private cardAborts = new Map<string, AbortController>();
  constructor(private repository: AdminRepository, orderId: string | null = null, private sync?: StatusSyncSource) {
    const outbox = sync?.getSnapshot();
    this.state = { loadStatus: 'loading', orders: [], loadError: null, filter: 'aktif', orderId, activeId: orderId,
      target: null, validationError: null, submitStatus: 'idle', submitError: null, confirming: null, cards: {}, lastSaved: null,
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
  /** True while any save is in flight; reloading then would drop its result. */
  get busy() { return this.state.submitStatus === 'submitting' || Object.values(this.state.cards).some((card) => card.phase === 'saving'); }
  async load() {
    if (this.busy) return;
    this.loadAbort?.abort();
    const abort = this.loadAbort = new AbortController();
    const version = ++this.version;
    this.patch({ loadStatus: 'loading', loadError: null, target: null, validationError: null, submitStatus: 'idle', submitError: null, confirming: null, activeId: this.state.orderId,
      cards: Object.fromEntries(Object.entries(this.state.cards).filter(([, card]) => card.phase === 'scheduled')) });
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
    const queued = this.state.queued && outbox.pending.some((change) => change.orderId === this.state.activeId);
    // Something reached the server, so the connection is back.
    this.patch({ pendingCount: outbox.pending.length, syncing: outbox.syncing, conflicts: outbox.conflicts, queued, ...(sent ? { offline: false } : {}) });
  }
  dismissConflicts() { this.sync?.dismissConflicts(); }
  // A saved-status line belongs to the list it was made in; switching filters clears it.
  setFilter(filter: AdminQueueFilter) {
    if (this.state.submitStatus !== 'submitting') this.patch({ filter, lastSaved: null, ...(this.state.submitStatus === 'success' ? { submitStatus: 'idle' as const } : {}) });
  }
  setTarget(target: LaundryStatus) {
    if (this.state.submitStatus !== 'submitting') this.patch({ target, validationError: null, submitError: null, submitStatus: 'idle' });
  }
  /**
   * Moves an order one stage forward: the opened order by default, or any queue card by id.
   * Stages in CONFIRMED_STATUSES wait for confirmAdvance().
   */
  async requestAdvance(orderId: string | null = this.state.orderId) {
    if (this.state.submitStatus === 'submitting' || this.state.loadStatus !== 'loaded' || !orderId) return;
    const card = this.state.cards[orderId];
    // A failed card retries the change the admin already made (and confirmed, if it needed confirming).
    if (card?.phase === 'error') return this.commit(orderId, card.target);
    if (card) return;
    const order = this.state.orders.find((entry) => entry.id === orderId);
    const next = order && nextStatus(order.status);
    if (!next) return;
    if (this.queueMode && !CONFIRMED_STATUSES.includes(next)) { this.schedule(orderId, next); return; }
    if (CONFIRMED_STATUSES.includes(next)) { this.patch({ confirming: { orderId, target: next }, validationError: null, submitError: null }); return; }
    await this.advanceTo(orderId, next);
  }
  async confirmAdvance() {
    const pending = this.state.confirming;
    this.patch({ confirming: null });
    if (!pending) return;
    // Confirmed in a dialog already, so a queue card sends at once instead of waiting for undo.
    if (this.queueMode) await this.commit(pending.orderId, pending.target);
    else await this.advanceTo(pending.orderId, pending.target);
  }
  /** Takes back a queue tap that has not been sent yet. */
  undo(orderId: string) {
    if (this.state.cards[orderId]?.phase !== 'scheduled') return;
    clearTimeout(this.timers.get(orderId));
    this.timers.delete(orderId);
    this.setCard(orderId, null);
  }
  private get queueMode() { return this.state.orderId === null; }
  private setCard(orderId: string, card: CardSave | null) {
    const cards = { ...this.state.cards };
    if (card) cards[orderId] = card; else delete cards[orderId];
    this.patch({ cards });
  }
  private schedule(orderId: string, target: LaundryStatus) {
    this.patch({ lastSaved: null });
    this.setCard(orderId, { phase: 'scheduled', target });
    this.timers.set(orderId, setTimeout(() => { this.timers.delete(orderId); void this.commit(orderId, target); }, UNDO_MS));
  }
  private async commit(orderId: string, target: LaundryStatus) {
    const order = this.state.orders.find((entry) => entry.id === orderId);
    if (!order || nextStatus(order.status) !== target) {
      // Someone else moved it meanwhile (another device, or the outbox syncing); never jump a stage.
      this.setCard(orderId, { phase: 'error', target, error: 'Status laundry ini sudah berubah. Muat ulang antrean untuk melihat status terbaru.' });
      return;
    }
    const abort = new AbortController();
    this.cardAborts.set(orderId, abort);
    this.setCard(orderId, { phase: 'saving', target });
    try {
      const updated = await this.repository.update({ orderId, expectedStatus: order.status, target }, abort.signal);
      if (abort.signal.aborted) return;
      const cards = { ...this.state.cards };
      delete cards[orderId];
      this.patch({ orders: this.state.orders.map((entry) => entry.id === updated.id ? updated : entry), cards,
        lastSaved: { orderId, queued: this.repository.isPending?.(updated.id) ?? false } });
    } catch (e) {
      if (!abort.signal.aborted) this.setCard(orderId, { phase: 'error', target, error: message(e) });
    } finally {
      if (this.cardAborts.get(orderId) === abort) this.cardAborts.delete(orderId);
    }
  }
  cancelAdvance() { this.patch({ confirming: null }); }
  private advanceTo(orderId: string, target: LaundryStatus) {
    // A finished save leaves submitStatus 'success'; the next change starts a fresh submission.
    this.patch({ activeId: orderId, target, validationError: null, submitError: null, ...(this.state.submitStatus === 'success' ? { submitStatus: 'idle' as const } : {}) });
    return this.submit();
  }
  async submit() {
    const state = this.state;
    // Lock synchronously before await; UI disabled state alone is insufficient.
    if (state.submitStatus === 'submitting' || state.submitStatus === 'success' || state.loadStatus !== 'loaded') return;
    const order = state.orders.find((entry) => entry.id === state.activeId);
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
  dispose() {
    // Leaving the queue inside the undo window keeps the admin's change: send it now rather than drop it.
    for (const [orderId, timer] of this.timers) {
      clearTimeout(timer);
      const card = this.state.cards[orderId];
      const order = this.state.orders.find((entry) => entry.id === orderId);
      if (card && order && nextStatus(order.status) === card.target) {
        void this.repository.update({ orderId, expectedStatus: order.status, target: card.target }, new AbortController().signal).catch(() => {});
      }
    }
    this.timers.clear();
    this.loadAbort?.abort(); this.submitAbort?.abort(); this.version += 1;
  }
}
