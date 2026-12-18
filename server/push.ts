// Push notifications through the Expo Push Service, which forwards to FCM (Android) and APNs (iOS).
// The app registers its Expo push token (PUT /api/push-token); when an admin marks an order "Selesai"
// the server sends the alert here, so it reaches the phone even while the app is closed.
// https://docs.expo.dev/push-notifications/sending-notifications/

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  sound?: 'default';
  channelId?: string;
  priority?: 'default' | 'normal' | 'high';
}
// Per message: delivered to Expo, token no longer valid (app uninstalled / token rotated), or another error.
export type PushResult = { status: 'ok' } | { status: 'unregistered' } | { status: 'error'; message: string };
export interface PushSender { send(messages: PushMessage[]): Promise<PushResult[]> }

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;
interface ExpoOptions {
  fetchImpl?: FetchLike;
  // Only needed when "Enhanced push security" is on for the Expo project (EXPO_ACCESS_TOKEN).
  accessToken?: string;
  endpoint?: string;
  timeoutMs?: number;
}
interface Ticket { status?: string; message?: string; details?: { error?: string } }

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const CHUNK = 100; // Expo accepts at most 100 messages per request

export function expoPushSender(options: ExpoOptions = {}): PushSender {
  const fetchImpl = options.fetchImpl ?? ((url, init) => fetch(url, init));
  return {
    async send(messages) {
      const results: PushResult[] = [];
      for (let start = 0; start < messages.length; start += CHUNK) {
        const chunk = messages.slice(start, start + CHUNK);
        const response = await fetchImpl(options.endpoint ?? EXPO_PUSH_URL, {
          method: 'POST',
          headers: {
            Accept: 'application/json', 'Content-Type': 'application/json',
            ...(options.accessToken ? { Authorization: `Bearer ${options.accessToken}` } : {}),
          },
          body: JSON.stringify(chunk),
          signal: AbortSignal.timeout(options.timeoutMs ?? 10_000),
        });
        const text = await response.text();
        if (!response.ok) throw new Error(`Expo Push menjawab ${response.status}: ${text.slice(0, 200)}`);
        let tickets: Ticket[] = [];
        try { tickets = (JSON.parse(text) as { data?: Ticket[] }).data ?? []; } catch { /* counted as errors below */ }
        for (let index = 0; index < chunk.length; index += 1) {
          const ticket = Array.isArray(tickets) ? tickets[index] : undefined;
          if (ticket?.status === 'ok') results.push({ status: 'ok' });
          else if (ticket?.details?.error === 'DeviceNotRegistered') results.push({ status: 'unregistered' });
          else results.push({ status: 'error', message: ticket?.message ?? ticket?.details?.error ?? 'Tiket push tidak dikenali' });
        }
      }
      return results;
    },
  };
}
