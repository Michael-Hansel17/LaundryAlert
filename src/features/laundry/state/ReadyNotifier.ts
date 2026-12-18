import type { Notifier, NotifyPermission } from '../../../shared/services/notifier';
import { logger } from '../../../shared/services/logger';
import type { KeyValueStorage } from '../data/localLaundryStorage';
import type { LaundryOrder } from '../domain/models';
import { readyNotice } from '../domain/readyNotice';

interface Saved { enabled: boolean; notified: string[]; prompted: boolean; pushToken?: string }
export interface NotifyState { permission: NotifyPermission; enabled: boolean }

// Connects this phone to the server's push notifications (see server/push.ts).
export interface PushLink {
  deviceToken(): Promise<string | null>;
  register(token: string): Promise<void>;
  unregister(token: string): Promise<void>;
}
// A failed registration (server refused it, token service down) is retried at most this often.
const PUSH_RETRY_MS = 5 * 60 * 1000;

// "Laundry selesai" alert. The system permission is asked once on first use (promptOnce, issue #3)
// and again whenever the user taps "Aktifkan notifikasi"; an order is announced once, and orders
// already finished when notifications are switched on are not replayed.
// With a PushLink the phone is registered with the server, which then sends the alert as a push even
// while the app is closed; local notifications stay as the fallback when no push token is available.
export class ReadyNotifier {
  private saved: Saved | null = null;
  private pushSynced = false;
  private pushAttemptAt = -Infinity;
  constructor(private notifier: Notifier, private storage: KeyValueStorage, private key: string, private push?: PushLink, private now: () => number = Date.now) {}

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
        ...(typeof data.pushToken === 'string' ? { pushToken: data.pushToken } : {}),
      };
    } catch { this.saved = { enabled: false, notified: [], prompted: true }; }
    return this.saved;
  }
  private async persist() {
    try { await this.storage.setItem(this.key, JSON.stringify(this.saved)); } catch { /* preference is asked again next time */ }
  }

  // Registers this phone's push token with the server once per app start (the server may have been
  // reset, or the token rotated). Without a token the alert falls back to local notifications.
  private async syncPush(saved: Saved): Promise<void> {
    if (!this.push || this.pushSynced || this.now() - this.pushAttemptAt < PUSH_RETRY_MS) return;
    this.pushAttemptAt = this.now();
    const token = await this.push.deviceToken();
    const previous = saved.pushToken;
    if (previous && previous !== token) {
      try { await this.push.unregister(previous); } catch { /* the server drops dead tokens on its own */ }
    }
    delete saved.pushToken;
    if (token) {
      try {
        await this.push.register(token);
        saved.pushToken = token;
        this.pushSynced = true;
        logger.info('notifikasi', 'Push aktif: server akan mengirim notifikasi walau aplikasi ditutup');
      } catch (error) {
        logger.warn('notifikasi', 'Gagal mendaftarkan push ke server, memakai notifikasi lokal', { error: error instanceof Error ? error.message : String(error) });
      }
    }
    if (saved.pushToken !== previous) await this.persist();
  }
  private async dropPush(saved: Saved): Promise<void> {
    this.pushSynced = false;
    this.pushAttemptAt = -Infinity;
    const token = saved.pushToken;
    if (!token) return;
    delete saved.pushToken;
    await this.persist();
    try { await this.push?.unregister(token); } catch (error) {
      logger.warn('notifikasi', 'Gagal mencabut token push di server', { error: error instanceof Error ? error.message : String(error) });
    }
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
      this.pushAttemptAt = -Infinity; // the user asked just now: try again even after a recent failure
      await this.syncPush(saved);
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
    await this.dropPush(saved);
    return this.state();
  }
  // Signing out: this phone stops receiving the account's pushes. The preference stays, so the
  // next sign-in on this phone registers it again.
  async release(): Promise<void> {
    await this.dropPush(await this.load());
  }
  // Called after every refresh from the backend. Returns the ids announced locally now.
  async check(orders: readonly LaundryOrder[]): Promise<string[]> {
    const saved = await this.load();
    if (!saved.enabled || (await this.notifier.getPermission()) !== 'granted') return [];
    await this.syncPush(saved);
    const fresh = orders.filter((o) => o.status === 'selesai' && !saved.notified.includes(o.id));
    if (!fresh.length) return [];
    // Push active: the server already sent this alert (shown by the system, or by the foreground
    // handler while the app is open). Showing it again locally would announce it twice.
    if (saved.pushToken) {
      saved.notified.push(...fresh.map((o) => o.id));
      await this.persist();
      return [];
    }
    const announced: string[] = [];
    for (const order of fresh) {
      const { title, body } = readyNotice(order);
      if (await this.notifier.notify(title, body)) {
        saved.notified.push(order.id); announced.push(order.id);
      }
    }
    if (announced.length) await this.persist();
    return announced;
  }
}
