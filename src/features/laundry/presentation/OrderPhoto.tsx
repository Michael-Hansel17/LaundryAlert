import { createContext, useContext, useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { Button } from '../../../shared/components/Button';
import { theme, ui } from '../../../shared/theme/theme';
import { cachedPhoto, rememberPhoto } from '../data/photoCache';
import type { LaundryOrder } from '../domain/models';

/** Fetches the photo of one order (GET /api/orders/:id/photo). Provided once by OrderPhotoSource. */
export type PhotoLoader = (orderId: string, signal: AbortSignal) => Promise<string>;
const PhotoLoaderContext = createContext<PhotoLoader | null>(null);
export const PhotoLoaderProvider = PhotoLoaderContext.Provider;

export type OrderPhotoState =
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'ready'; uri: string }
  | { status: 'error'; message: string };

/**
 * The order's photo. Demo mode keeps it inline (photoUri); the backend sends only hasPhoto in lists,
 * so the photo itself is fetched here, once, when a detail screen shows it.
 */
export function useOrderPhoto(order: LaundryOrder): OrderPhotoState & { retry: () => void } {
  const load = useContext(PhotoLoaderContext);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState<{ key: string; message: string } | null>(null);
  const [, setLoaded] = useState(0);
  const remote = !order.photoUri && order.hasPhoto === true && !!load;
  const key = `${order.id}#${attempt}`;
  const retry = () => setAttempt((value) => value + 1);

  useEffect(() => {
    if (!remote || !load || cachedPhoto(order.id)) return;
    const controller = new AbortController();
    load(order.id, controller.signal).then((uri) => {
      rememberPhoto(order.id, uri);
      if (!controller.signal.aborted) setLoaded((value) => value + 1);
    }, (error: unknown) => {
      if (!controller.signal.aborted) setFailed({ key, message: error instanceof Error ? error.message : 'Silakan coba lagi.' });
    });
    return () => controller.abort();
  }, [remote, load, order.id, key]);

  if (order.photoUri) return { status: 'ready', uri: order.photoUri, retry };
  if (!remote) return { status: 'none', retry };
  const cached = cachedPhoto(order.id);
  if (cached) return { status: 'ready', uri: cached, retry };
  if (failed?.key === key) return { status: 'error', message: failed.message, retry };
  return { status: 'loading', retry };
}

/** Photo block for the detail screens: the image, a placeholder while it loads, or the error with a retry. */
export function OrderPhoto({ order }: { order: LaundryOrder }) {
  const photo = useOrderPhoto(order);
  if (photo.status === 'none') return null;
  if (photo.status === 'ready') return <Image source={{ uri: photo.uri }} accessibilityLabel="Foto cucian" style={styles.photo} resizeMode="cover" />;
  if (photo.status === 'loading') return <View style={[styles.photo, styles.placeholder]} accessibilityLabel="Memuat foto cucian">
    <ActivityIndicator color={theme.colors.muted} />
    <Text style={ui.muted}>Memuat foto...</Text>
  </View>;
  return <View style={[styles.photo, styles.placeholder]}>
    <Text accessibilityRole="alert" style={[ui.muted, styles.center]}>{`Foto belum bisa dimuat. ${photo.message}`}</Text>
    <Button title="Muat ulang foto" variant="outline" icon="refresh" onPress={photo.retry} />
  </View>;
}

const styles = StyleSheet.create({
  photo: { width: '100%', height: 200, borderRadius: theme.radius.sm },
  placeholder: { backgroundColor: theme.colors.background, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm, padding: theme.spacing.md },
  center: { textAlign: 'center' },
});
