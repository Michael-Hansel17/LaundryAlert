import { useMemo, type ReactNode } from 'react';
import { API_BASE_URL, API_MODE } from '../../../config/api';
import { useAuth } from '../../auth/hooks/useAuth';
import { OrdersGateway } from '../data/ordersGateway';
import { PhotoLoaderProvider, type PhotoLoader } from './OrderPhoto';

/** Lets every OrderPhoto below fetch photos from the backend as the signed-in user (none in demo mode). */
export function OrderPhotoSource({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const load = useMemo<PhotoLoader | null>(() => {
    if (API_MODE !== 'http' || !user) return null;
    const gateway = new OrdersGateway(API_BASE_URL, user);
    return (orderId, signal) => gateway.photo(orderId, signal);
  }, [user]);
  return <PhotoLoaderProvider value={load}>{children}</PhotoLoaderProvider>;
}
