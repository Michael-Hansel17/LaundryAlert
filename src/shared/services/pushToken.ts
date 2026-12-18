import { Platform } from 'react-native';
import { logger } from './logger';

// Expo push token of this phone, used by the server to send "laundry selesai" while the app is closed.
// null on web (Expo push has no web target), without an EAS projectId, or when the build cannot get one
// (Expo Go on Android, an APK built without FCM credentials, no network). The caller then keeps using
// local notifications, which only appear while the app is open.
export async function getExpoPushToken(): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  try {
    const { default: Constants } = await import('expo-constants');
    const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) { logger.warn('notifikasi', 'projectId EAS tidak ada: push dimatikan, memakai notifikasi lokal'); return null; }
    const Notifications = await import('expo-notifications');
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    return data;
  } catch (error) {
    logger.warn('notifikasi', 'Token push tidak tersedia, memakai notifikasi lokal', { error });
    return null;
  }
}
