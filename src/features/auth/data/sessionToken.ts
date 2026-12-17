// The signed session token issued by the backend. Kept in memory for requests and in a token store
// so a restart keeps the user signed in.
//   - Android / iOS: expo-secure-store (Android Keystore / iOS Keychain), encrypted at rest.
//   - Web: no secure store exists; AsyncStorage (localStorage) is the only option there.
// Before docs/security-risk/README.md (risk 2) the token sat in plain AsyncStorage on every platform.
// Native modules are loaded on first use so plain Node tests (tsx) can import this file.
// The signed-in account's profile is kept next to it (not secret: name, room, role), so the app can
// reopen without a connection; the backend still checks the token on the first request that reaches it.

export interface TokenStore {
  get(): Promise<string | null>;
  set(value: string): Promise<void>;
  remove(): Promise<void>;
}

// SecureStore keys allow only letters, digits, ".", "-" and "_".
export const SECURE_KEY = 'laundryalert.session.v1';
// The old plain-text location; read once to migrate, then deleted.
export const LEGACY_KEY = '@laundryalert/session/v1';
// Profile of the signed-in account, for opening the app offline.
export const USER_KEY = '@laundryalert/session-user/v1';

let current: string | null = null;
interface Stores { store: TokenStore; legacy?: TokenStore; user?: TokenStore }
let injected: Stores | null = null;
// Called when the backend rejects the stored token (expired / revoked): the app signs the user out.
let onExpired: (() => void) | null = null;
export const setSessionExpiredHandler = (handler: (() => void) | null) => { onExpired = handler; };
export const notifySessionExpired = () => onExpired?.();
export const getSessionToken = () => current;
export const setSessionToken = (token: string | null) => { current = token; };

// Tests swap in memory stores; pass null to go back to the platform stores.
export function setTokenStores(stores: Stores | null) { injected = stores; }

async function asyncStorageStore(key: string): Promise<TokenStore> {
  const { default: AsyncStorage } = await import('@react-native-async-storage/async-storage');
  return { get: () => AsyncStorage.getItem(key), set: (value) => AsyncStorage.setItem(key, value), remove: () => AsyncStorage.removeItem(key) };
}

async function stores(): Promise<Stores> {
  if (injected) return injected;
  const { Platform } = await import('react-native');
  const user = await asyncStorageStore(USER_KEY);
  if (Platform.OS === 'web') return { store: await asyncStorageStore(LEGACY_KEY), user };
  const SecureStore = await import('expo-secure-store');
  // Readable only while the device is unlocked, and never copied to another device by a backup.
  const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
  return {
    store: {
      get: () => SecureStore.getItemAsync(SECURE_KEY, options),
      set: (value) => SecureStore.setItemAsync(SECURE_KEY, value, options),
      remove: () => SecureStore.deleteItemAsync(SECURE_KEY, options),
    },
    legacy: await asyncStorageStore(LEGACY_KEY),
    user,
  };
}

export async function saveSessionToken(token: string) {
  current = token;
  await (await stores()).store.set(token);
}

// Returns the saved token. A token left in plain AsyncStorage by an older build is moved into the
// secure store and the plain copy is deleted, so updating the app does not sign anyone out.
export async function loadSessionToken(): Promise<string | null> {
  const { store, legacy } = await stores();
  const saved = await store.get();
  if (!legacy) return saved;
  const old = await legacy.get();
  if (old === null) return saved;
  if (saved === null) await store.set(old);
  await legacy.remove();
  return saved ?? old;
}

export async function clearSessionToken() {
  current = null;
  try {
    const { store, legacy, user } = await stores();
    await store.remove();
    await legacy?.remove();
    await user?.remove();
  } catch { /* the next sign-in overwrites it */ }
}

/** Keeps the signed-in account's profile for an offline start. A failure only costs the offline start. */
export async function saveSessionUser(user: unknown) {
  try { await (await stores()).user?.set(JSON.stringify(user)); } catch { /* next sign-in or online start saves it */ }
}

/** The saved profile as stored (unchecked JSON), or null. Callers validate it before use. */
export async function loadSessionUser(): Promise<unknown> {
  try {
    const raw = await (await stores()).user?.get();
    return raw ? JSON.parse(raw) as unknown : null;
  } catch { return null; }
}

/**
 * Expiry (ms since epoch) written in the token by the server (see server/auth.ts), or null when it cannot be read.
 * Read only to avoid an offline start with a token that has certainly expired; the server still verifies the signature.
 */
export function tokenExpiry(token: string): number | null {
  try {
    const payload = token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
    const data = JSON.parse(atob(payload + '='.repeat((4 - payload.length % 4) % 4))) as { exp?: unknown };
    return typeof data.exp === 'number' ? data.exp : null;
  } catch { return null; }
}
