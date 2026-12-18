import { Platform } from 'react-native';
import { logger } from './logger';

export type NotifyPermission = 'granted' | 'denied' | 'undetermined' | 'unsupported';
export interface Notifier {
  getPermission(): Promise<NotifyPermission>;
  requestPermission(): Promise<NotifyPermission>;
  notify(title: string, body: string): Promise<boolean>;
}

// Local notifications: expo-notifications on Android/iOS, the browser Notification API on web.
// Pushes from the server (server/push.ts) arrive through the same expo-notifications handler below,
// which also shows them while the app is in the foreground.
interface WebNotification {
  permission: string;
  requestPermission(): Promise<string>;
  new (title: string, options?: { body?: string }): unknown;
}
const webApi = () => (globalThis as { Notification?: WebNotification }).Notification;
const fromWeb = (value: string): NotifyPermission => value === 'granted' ? 'granted' : value === 'denied' ? 'denied' : 'undetermined';
const fromNative = (p: { granted: boolean; canAskAgain: boolean }): NotifyPermission => p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';

// Loads expo-notifications and prepares it once. Only a failed import makes notifications unavailable:
// a failing handler or channel setup is logged, and permission checks and delivery still go ahead.
let setup: Promise<typeof import('expo-notifications')> | null = null;
function native() {
  return setup ??= (async () => {
    let Notifications: typeof import('expo-notifications');
    try { Notifications = await import('expo-notifications'); }
    catch (error) { setup = null; logger.error('notifikasi', 'Modul notifikasi gagal dimuat', { error }); throw error; }
    try {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
      });
    } catch (error) { logger.error('notifikasi', 'Gagal memasang handler notifikasi', { error }); }
    if (Platform.OS === 'android') {
      try { await Notifications.setNotificationChannelAsync('default', { name: 'Status laundry', importance: Notifications.AndroidImportance.HIGH }); }
      catch (error) { logger.error('notifikasi', 'Gagal membuat channel notifikasi Android', { error }); }
    }
    return Notifications;
  })();
}

// The notification card is then hidden; the Log screen shows why. The status is
// checked on every refresh, so only the first failure of each kind is logged.
const loggedFailures = new Set<string>();
function unavailable(action: string, error: unknown): NotifyPermission {
  if (!loggedFailures.has(action)) {
    loggedFailures.add(action);
    logger.error('notifikasi', `${action} gagal, notifikasi dianggap tidak tersedia`, { platform: Platform.OS, error });
  }
  return 'unsupported';
}

// Logs permission results and delivery failures without changing the notifier's behaviour.
function traced(inner: Notifier): Notifier {
  return {
    getPermission: inner.getPermission,
    requestPermission: async () => {
      const result = await inner.requestPermission();
      logger.info('notifikasi', `Izin notifikasi: ${result}`);
      return result;
    },
    notify: async (title, body) => {
      const sent = await inner.notify(title, body);
      if (sent) logger.info('notifikasi', 'Notifikasi dikirim', { title });
      else logger.warn('notifikasi', 'Notifikasi tidak terkirim (izin belum diberikan atau tidak didukung)', { title });
      return sent;
    },
  };
}

export function createNotifier(): Notifier { return traced(createPlatformNotifier()); }

function createPlatformNotifier(): Notifier {
  if (Platform.OS === 'web') return {
    getPermission: async () => { const api = webApi(); return api ? fromWeb(api.permission) : 'unsupported'; },
    requestPermission: async () => {
      const api = webApi();
      if (!api) return 'unsupported';
      try { return fromWeb(await api.requestPermission()); } catch { return 'undetermined'; }
    },
    notify: async (title, body) => {
      const api = webApi();
      if (!api || api.permission !== 'granted') return false;
      try { new api(title, { body }); return true; } catch { return false; }
    },
  };
  return {
    getPermission: async () => { try { return fromNative(await (await native()).getPermissionsAsync()); } catch (error) { return unavailable('Cek izin notifikasi', error); } },
    requestPermission: async () => { try { return fromNative(await (await native()).requestPermissionsAsync()); } catch (error) { return unavailable('Minta izin notifikasi', error); } },
    notify: async (title, body) => {
      try {
        const Notifications = await native();
        await Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null });
        return true;
      } catch (error) { logger.error('notifikasi', 'Gagal menjadwalkan notifikasi', { error }); return false; }
    },
  };
}
