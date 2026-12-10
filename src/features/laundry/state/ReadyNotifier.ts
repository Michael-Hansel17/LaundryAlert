import type { Notifier, NotifyPermission } from '../../../shared/services/notifier';
import { formatKg } from '../../../shared/utils/format';
import type { KeyValueStorage } from '../data/localLaundryStorage';
import type { LaundryOrder } from '../domain/models';

interface Saved { enabled: boolean; notified: string[]; prompted: boolean }
export interface NotifyState { permission: NotifyPermission; enabled: boolean }

// "Laundry selesai" alert. The system permission is asked once on first use (promptOnce, issue #3)
// and again whenever the user taps "Aktifkan notifikasi"; an order is announced once, and orders
// already finished when notifications are switched on are not replayed.
export class ReadyNotifier {
  private saved: Saved | null = null;
  constructor(private notifier: Notifier, private storage: KeyValueStorage, private key: string) {}

  private async load(): Promise<Saved> {
    if (this.saved) return this.saved;
    try {
      const raw = await this.storage.getItem(this.key);
      const data = raw ? JSON.parse(raw) as Partial<Saved> : {};
      this.saved = {
        enabled: data.enabled === true,
        notified: Array.isArray(data.notified) ? data.notified.filter((id) => typeof id === 'string') : [],
        // Saved before this flag existed: the user already chose via the card, never prompt them again.
        prompted: raw ? data.prompted !== false : false,
      };
    } catch { this.saved = { enabled: false, notified: [], prompted: true }; }
    return this.saved;
  }
  private async persist() {
    try { await this.storage.setItem(this.key, JSON.stringify(this.saved)); } catch { /* preference is asked again next time */ }
  }

  async state(): Promise<NotifyState> {
    const saved = await this.load();
    const permission = await this.notifier.getPermission();
    return { permission, enabled: saved.enabled && permission === 'granted' };
  }
  async enable(orders: readonly LaundryOrder[]): Promise<NotifyState> {
    const saved = await this.load();
    const permission = await this.notifier.requestPermission();
    if (permission === 'granted') {
      saved.enabled = true;
      saved.notified = [...new Set([...saved.notified, ...orders.filter((o) => o.status === 'selesai').map((o) => o.id)])];
      await this.persist();
    }
    return { permission, enabled: permission === 'granted' };
  }
  // First use (issue #3): show the system prompt once without waiting for the card's button.
  // Granted → notifications are switched on. Dismissed or denied → nothing changes and the card
  // still offers "Aktifkan notifikasi". Returns null when it already ran for this account.
  private prompting: Promise<NotifyState | null> | null = null;
  promptOnce(orders: readonly LaundryOrder[]): Promise<NotifyState | null> {
    // Overlapping refreshes share one attempt, so the system dialog can never appear twice.
    if (this.prompting) return this.prompting.then(() => null);
    return this.prompting = this.runPrompt(orders);
  }
  private async runPrompt(orders: readonly LaundryOrder[]): Promise<NotifyState | null> {
    const saved = await this.load();
    if (saved.prompted) return null;
    saved.prompted = true;
    await this.persist(); // before the prompt: closing the app mid-prompt must not ask again on every start
    const permission = await this.notifier.getPermission();
    if (permission === 'undetermined' || permission === 'granted') return this.enable(orders);
    return { permission, enabled: false };
  }
  async disable(): Promise<NotifyState> {
    const saved = await this.load();
    saved.enabled = false;
    await this.persist();
    return this.state();
  }
  // Called after every refresh from the backend. Returns the ids announced now.
  async check(orders: readonly LaundryOrder[]): Promise<string[]> {
    const saved = await this.load();
    if (!saved.enabled || (await this.notifier.getPermission()) !== 'granted') return [];
    const announced: string[] = [];
    for (const order of orders.filter((o) => o.status === 'selesai' && !saved.notified.includes(o.id))) {
      if (await this.notifier.notify('Laundry siap diambil', `Cucian ${formatKg(order.estimatedWeightKg)} (${order.id}) sudah selesai. Silakan ambil di petugas.`)) {
        saved.notified.push(order.id); announced.push(order.id);
      }
    }
    if (announced.length) await this.persist();
    return announced;
  }
}
