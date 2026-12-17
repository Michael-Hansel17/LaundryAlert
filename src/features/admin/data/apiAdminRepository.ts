import type { DemoStore } from '../../laundry/data/demoStore';
import type { OrdersGateway } from '../../laundry/data/ordersGateway';
import type { AdminRepository, StatusUpdateInput } from '../domain/adminRepository';
import { isOfflineError, type StatusSyncEngine } from './statusSync';

// Backend boundary for the admin: the queue and status changes live on the server;
// the local store only mirrors them so every screen shows the same data.
// With a sync engine, a status change made without a connection is queued on the device
// and sent later (issue #5) instead of being lost.
export class ApiAdminRepository implements AdminRepository {
  constructor(private store: DemoStore, private gateway: OrdersGateway, private userId: string, readonly sync?: StatusSyncEngine) {}
  private assertSession(signal?: AbortSignal) {
    const user = this.store.getSnapshot().user;
    if (signal?.aborted) throw new Error('Operasi dibatalkan.');
    if (user?.id !== this.userId || user.role !== 'admin') throw new Error('Sesi admin telah berubah. Silakan masuk kembali.');
  }
  private snapshot() {
    this.assertSession();
    return [...this.store.visibleOrders()].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  }
  private offline = false;
  async load(signal: AbortSignal) {
    this.assertSession(signal);
    // Send waiting changes first so the list below already contains them.
    if (this.sync) await this.sync.flush(signal).catch(() => undefined);
    let orders;
    try {
      orders = await this.gateway.list(signal);
    } catch (error) {
      // No connection: keep working with the copy saved on the device (it already shows queued changes).
      // Only when that copy is this admin's server list: fetched in this app run, or saved by an earlier one
      // (opened again offline). Never demo seed data or a resident's list from the same device.
      const ownCopy = this.sync?.hasServerData || this.store.serverCopyFor() === this.userId;
      if (!this.sync || !ownCopy || signal.aborted || !isOfflineError(error)) throw error;
      this.offline = true;
      return this.snapshot();
    }
    this.assertSession(signal);
    await this.store.replaceOrders(this.sync ? this.sync.overlay(orders) : orders);
    if (this.sync) this.sync.hasServerData = true;
    this.offline = false;
    return this.snapshot();
  }
  // True when the last load could not reach the server and shows the device's copy.
  isOffline() { return this.offline; }
  async update(input: StatusUpdateInput, signal: AbortSignal) {
    this.assertSession(signal);
    if (this.sync) {
      await this.sync.ready();
      // An older change of this order is still waiting: keep the order of changes.
      if (this.sync.hasPending(input.orderId)) return this.sync.enqueue(input);
    }
    try {
      const order = await this.gateway.updateStatus(input.orderId, input.expectedStatus, input.target, signal);
      this.assertSession();
      await this.store.upsertRemoteOrder(order);
      return order;
    } catch (error) {
      if (!this.sync || signal.aborted || !isOfflineError(error)) throw error;
      this.assertSession();
      return this.sync.enqueue(input);
    }
  }
  async confirmPickup(code: string, signal: AbortSignal) {
    this.assertSession(signal);
    let order;
    try {
      order = await this.gateway.confirmPickup(code, signal);
    } catch (error) {
      // The code must be checked by the server, so a pickup is never queued offline.
      if (isOfflineError(error)) throw new Error('Tidak ada koneksi ke server. Pengambilan lewat QR perlu online: sambungkan lagi lalu pindai ulang.');
      throw error;
    }
    this.assertSession();
    await this.store.upsertRemoteOrder(order);
    return order;
  }
  isPending(orderId: string) { return this.sync?.hasPending(orderId) ?? false; }
  subscribe(listener: Parameters<AdminRepository['subscribe']>[0]) {
    return this.store.subscribe(() => {
      const user = this.store.getSnapshot().user;
      if (user?.id === this.userId && user.role === 'admin') listener(this.snapshot());
    });
  }
  failNextLoad() { this.gateway.failNext(); }
  failNextUpdate() { this.gateway.failNext(); }
}
