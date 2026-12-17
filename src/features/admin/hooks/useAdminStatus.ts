import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo } from 'react';
import { AppState } from 'react-native';
import { API_BASE_URL, API_MODE } from '../../../config/api';
import { useAuth } from '../../auth/hooks/useAuth';
import type { User } from '../../auth/domain/models';
import type { DemoStore } from '../../laundry/data/demoStore';
import { OrdersGateway } from '../../laundry/data/ordersGateway';
import { ApiAdminRepository } from '../data/apiAdminRepository';
import { DemoAdminRepository } from '../data/demoAdminRepository';
import { StatusSyncEngine } from '../data/statusSync';
import { AdminStatusController } from '../state/AdminStatusController';

// One outbox engine per signed-in admin, shared by every admin screen so changes are
// sent one at a time and in order, whichever screen is open.
const engines = new Map<string, { store: DemoStore; engine: StatusSyncEngine }>();
function statusSyncFor(store: DemoStore, user: User) {
  const existing = engines.get(user.id);
  if (existing?.store === store) return existing.engine;
  const engine = new StatusSyncEngine(store, new OrdersGateway(API_BASE_URL, user), AsyncStorage, user.id, {
    onForeground: (listener) => {
      const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') listener(); });
      return () => subscription.remove();
    },
  });
  engines.set(user.id, { store, engine });
  return engine;
}

/** Status changes this admin made offline that have not reached the server yet (0 in demo mode). */
export function pendingStatusChanges(userId: string) {
  return engines.get(userId)?.engine.getSnapshot().pending.length ?? 0;
}

export function useAdminStatus(orderId: string | null = null) {
  const { store, user } = useAuth();
  const feature = useMemo(() => {
    if (API_MODE === 'http' && user) {
      const sync = statusSyncFor(store, user);
      const repository = new ApiAdminRepository(store, new OrdersGateway(API_BASE_URL, user), user.id, sync);
      return { repository, controller: new AdminStatusController(repository, orderId, sync) };
    }
    const repository = new DemoAdminRepository(store, user?.id ?? '');
    return { repository, controller: new AdminStatusController(repository, orderId) };
  }, [store, user, orderId]);
  useEffect(() => feature.controller.connect(), [feature]);
  return feature;
}
