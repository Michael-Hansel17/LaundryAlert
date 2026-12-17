import { ApiError } from '../../laundry/data/orderDto';
import type { User } from '../domain/models';
import { parseUser } from './authApi';

export type RestoredSession =
  | { kind: 'none' }                          // nothing saved: show the sign-in screen
  | { kind: 'online'; token: string; user: User }   // the server confirmed the token
  | { kind: 'offline'; token: string; user: User }  // server unreachable: saved profile, checked on the next request
  | { kind: 'rejected' }                      // the server refused the token (401): sign in again
  | { kind: 'unavailable'; reason: string };  // server unreachable and no usable saved profile

interface Deps {
  loadToken(): Promise<string | null>;
  verify(token: string): Promise<User>;
  loadUser(): Promise<unknown>;
  expiry(token: string): number | null;
  now: number;
}

// Server down or no connection. A 4xx is the server's answer and never counts as offline.
const unreachable = (error: unknown) => error instanceof ApiError
  && (error.kind === 'network' || error.kind === 'timeout' || (error.kind === 'http' && (error.status ?? 0) >= 500));

/**
 * Decides how the app starts with a saved session. Online, the server checks the token as before.
 * Without a connection the saved profile is used, so staff can keep working with the copy on the device
 * (offline status queue, issue #5); the first request that reaches the server checks the token again and
 * a 401 then signs the user out (apiClient -> notifySessionExpired).
 */
export async function restoreSession(deps: Deps): Promise<RestoredSession> {
  const token = await deps.loadToken();
  if (!token) return { kind: 'none' };
  try {
    return { kind: 'online', token, user: await deps.verify(token) };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return { kind: 'rejected' };
    const reason = error instanceof Error ? error.message : String(error);
    if (!unreachable(error)) return { kind: 'unavailable', reason };
    const expiry = deps.expiry(token);
    if (expiry === null || expiry <= deps.now) return { kind: 'unavailable', reason: 'Sesi tersimpan sudah kedaluwarsa.' };
    let user: User;
    try { user = parseUser(await deps.loadUser()); } catch { return { kind: 'unavailable', reason: 'Profil akun belum tersimpan di perangkat ini.' }; }
    return { kind: 'offline', token, user };
  }
}
