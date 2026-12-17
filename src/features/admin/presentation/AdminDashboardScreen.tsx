import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLogout } from '../../../navigation/LogoutButton';
import type { AdminStackParams } from '../../../navigation/types';
import { theme } from '../../../shared/theme/theme';
import { useAdminStatus } from '../hooks/useAdminStatus';
import { OverflowMenu, type MenuItem } from './AdminParts';
import { AdminStatusView } from './AdminStatusView';

// The queue draws its own header (title, refresh, history, menu), so the stack header is hidden for this route.
export function AdminDashboardScreen({ navigation }: NativeStackScreenProps<AdminStackParams, 'AdminDashboard'>) {
  const { controller, repository } = useAdminStatus();
  const logout = useLogout();
  const items: MenuItem[] = [
    ...(__DEV__ ? [
      { label: 'Log diagnostik', onPress: () => navigation.navigate('Diagnostics') },
      { label: 'Uji: gagal muat antrean', onPress: () => { repository.failNextLoad(); void controller.load(); } },
    ] : []),
    { label: 'Keluar', tone: 'danger', onPress: logout.start },
  ];
  return <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.surface }} edges={['top', 'left', 'right', 'bottom']}>
    <AdminStatusView controller={controller} headerMenu={<OverflowMenu items={items} />}
      onOpenOrder={(orderId) => navigation.navigate('AdminDetail', { orderId })}
      onScanPickup={() => navigation.navigate('PickupScan')} />
    {logout.dialog}
  </SafeAreaView>;
}
