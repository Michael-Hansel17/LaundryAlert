// The signed session token issued by the backend. Kept in memory for requests and in a token store
// so a restart keeps the user signed in.
//   - Android / iOS: expo-secure-store (Android Keystore / iOS Keychain), encrypted at rest.
//   - Web: no secure store exists; AsyncStorage (localStorage) is the only option there.
// Before docs/security-risk/README.md (risk 2) the token sat in plain AsyncStorage on every platform.
// Native modules are loaded on first use so plain Node tests (tsx) can import this file.

export interface TokenStore {
  get(): Promise<string | null>;
  set(value: string): Promise<void>;
  remove(): Promise<void>;
}

// SecureStore keys allow only letters, digits, ".", "-" and "_".
export const SECURE_KEY = 'laundryalert.session.v1';
// The old plain-text location; read once to migrate, then deleted.
export const LEGACY_KEY = '@laundryalert/session/v1';

let current: string | null = null;
let injected: { store: TokenStore; legacy?: TokenStore } | null = null;
// Called when the backend rejects the stored token (expired / revoked): the app signs the user out.
let onExpired: (() => void) | null = null;
export const setSessionExpiredHandler = (handler: (() => void) | null) => { onExpired = handler; };
export const notifySessionExpired = () => onExpired?.();
export const getSessionToken = () => current;
export const setSessionToken = (token: string | null) => { current = token; };

// Tests swap in memory stores; pass null to go back to the platform stores.
export function setTokenStores(stores: { store: TokenStore; legacy?: TokenStore } | null) { injected = stores; }

async function asyncStorageStore(key: string): Promise<TokenStore> {
  const { default: AsyncStorage } = await import('@react-native-async-storage/async-storage');
  return { get: () => AsyncStorage.getItem(key), set: (value) => AsyncStorage.setItem(key, value), remove: () => AsyncStorage.removeItem(key) };
}

async function stores(): Promise<{ store: TokenStore; legacy?: TokenStore }> {
  if (injected) return injected;
  const { Platform } = await import('react-native');
  if (Platform.OS === 'web') return { store: await asyncStorageStore(LEGACY_KEY) };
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
    const { store, legacy } = await stores();
    await store.remove();
    await legacy?.remove();
  } catch { /* the next sign-in overwrites it */ }
}
