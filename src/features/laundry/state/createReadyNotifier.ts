import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../../../config/api';
import type { User } from '../../auth/domain/models';
import { createNotifier } from '../../../shared/services/notifier';
import { getExpoPushToken } from '../../../shared/services/pushToken';
import { PushApi } from '../data/pushApi';
import { ReadyNotifier } from './ReadyNotifier';

// The resident's "laundry selesai" alert as the app uses it: system notifications, the preference in
// AsyncStorage per account, and push through the backend. Also used on sign-out to unregister the phone.
export function createReadyNotifier(user: User): ReadyNotifier {
  const api = new PushApi(API_BASE_URL, user);
  return new ReadyNotifier(createNotifier(), AsyncStorage, `@laundryalert/notify/${user.id}`, {
    deviceToken: getExpoPushToken,
    register: (token) => api.register(token),
    unregister: (token) => api.unregister(token),
  });
}
