import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, Text, View } from 'react-native';
import { API_BASE_URL, API_MODE } from '../config/api';
import { AuthApi } from '../features/auth/data/authApi';
import { restoreSession } from '../features/auth/data/restoreSession';
import {
  clearSessionToken, loadSessionToken, loadSessionUser, saveSessionUser, setSessionExpiredHandler, setSessionToken, tokenExpiry,
} from '../features/auth/data/sessionToken';
import { DemoStore } from '../features/laundry/data/demoStore';
import { Button } from '../shared/components/Button';
import { logger } from '../shared/services/logger';
import { ui } from '../shared/theme/theme';

const DemoContext = createContext<DemoStore | null>(null);

export function DemoProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<DemoStore | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [restoring, setRestoring] = useState(API_MODE === 'http');
  // Keep one hydration promise across development StrictMode effect replays.
  const opening = useRef<Promise<DemoStore> | null>(null);
  useEffect(() => {
    let active = true;
    setError(null);
    opening.current ??= DemoStore.open(AsyncStorage);
    opening.current.then((loaded) => {
      logger.info('storage', 'Data lokal dimuat', { orders: loaded.getSnapshot().orders.length });
      if (active) setStore(loaded);
    }, (reason: unknown) => {
      logger.error('storage', 'Data lokal gagal dibuka', { error: reason });
      if (active) setError(reason instanceof Error ? reason.message : 'Penyimpanan lokal tidak dapat dibuka.');
    });
    return () => { active = false; };
  }, [attempt]);
  // A rejected token (expired / revoked) signs the user out instead of leaving a dead session.
  useEffect(() => {
    if (!store) return;
    setSessionExpiredHandler(() => { logger.warn('auth', 'Sesi kedaluwarsa atau ditolak server, keluar otomatis'); void clearSessionToken(); store.logout(); });
    return () => setSessionExpiredHandler(null);
  }, [store]);
  // Keep the user signed in after a restart: validate the stored token with the backend, or, when the
  // backend cannot be reached, open with the saved profile so the copy on the device stays usable.
  useEffect(() => {
    if (!store || API_MODE !== 'http') return;
    let active = true;
    (async () => {
      try {
        const api = new AuthApi(API_BASE_URL);
        const restored = await restoreSession({
          loadToken: loadSessionToken, verify: (token) => api.me(token), loadUser: loadSessionUser, expiry: tokenExpiry, now: Date.now(),
        });
        if (!active) return;
        if (restored.kind === 'online' || restored.kind === 'offline') {
          setSessionToken(restored.token);
          store.signInRemote(restored.user);
          if (restored.kind === 'online') await saveSessionUser(restored.user); // keeps the offline profile current
          logger.info('auth', restored.kind === 'online' ? 'Sesi dipulihkan' : 'Sesi dipulihkan tanpa koneksi ke server', { userId: restored.user.id, role: restored.user.role });
        } else if (restored.kind === 'rejected') {
          logger.warn('auth', 'Sesi tersimpan ditolak server');
          await clearSessionToken(); // expired or revoked: sign in again
        } else if (restored.kind === 'unavailable') {
          logger.warn('auth', 'Sesi tersimpan tidak dapat dipulihkan', { error: restored.reason });
        }
      } catch (reason) {
        logger.warn('auth', 'Sesi tersimpan tidak dapat dipulihkan', { error: reason instanceof Error ? reason.message : String(reason) });
      } finally { if (active) setRestoring(false); }
    })();
    return () => { active = false; };
  }, [store]);
  if (store && restoring) return <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 16 }}>
    <ActivityIndicator /><Text style={ui.body}>Memulihkan sesi masuk...</Text>
  </View>;
  if (!store) return <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 16 }}>
    {error ? <><Text accessibilityRole="alert" style={ui.error}>{error}</Text>
      <Button title="Coba baca data lokal lagi" onPress={() => { opening.current = null; setAttempt((value) => value + 1); }} />
    </> : <><ActivityIndicator /><Text style={ui.body}>Membaca data laundry lokal...</Text></>}
  </View>;
  return <DemoContext.Provider value={store}>{children}</DemoContext.Provider>;
}

export function useDemo() {
  const store = useContext(DemoContext);
  if (!store) throw new Error('DemoProvider belum dipasang.');
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return { ...state, store };
}
