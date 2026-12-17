import { useLayoutEffect } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { AdminStackParams } from '../../../navigation/types';
import { theme } from '../../../shared/theme/theme';
import { useAdminStatus } from '../hooks/useAdminStatus';
import { OverflowMenu } from './AdminParts';
import { AdminStatusView } from './AdminStatusView';

export function AdminDetailScreen({ navigation, route }: NativeStackScreenProps<AdminStackParams, 'AdminDetail'>) {
  const { controller, repository } = useAdminStatus(route.params.orderId);
  // Development-only failure drills live in the header menu, out of the way of the bottom bar.
  useLayoutEffect(() => {
    if (!__DEV__) return;
    navigation.setOptions({ headerRight: () => <OverflowMenu items={[
      { label: 'Log diagnostik', onPress: () => navigation.navigate('Diagnostics') },
      { label: 'Uji: gagal muat', onPress: () => { repository.failNextLoad(); void controller.load(); } },
      { label: 'Uji: gagal simpan status', onPress: () => { repository.failNextUpdate(); void controller.requestAdvance(); } },
    ]} /> });
  }, [navigation, controller, repository]);
  return <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.surface }} edges={['left', 'right', 'bottom']}>
    <AdminStatusView controller={controller} onScanPickup={() => navigation.navigate('PickupScan')} />
  </SafeAreaView>;
}
