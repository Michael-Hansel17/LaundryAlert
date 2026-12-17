import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { ResidentStackParams } from '../../../navigation/types';
import { EmptyState } from '../../../shared/components/EmptyState';
import { OrderDetails } from '../../../shared/components/OrderDetails';
import { Screen } from '../../../shared/components/Screen';
import { useLaundry } from '../hooks/useLaundry';
import { SyncBanner } from '../../../shared/components/SyncBanner';
import { useResidentSync } from '../state/ResidentSync';
import { LaundryCrudView } from './LaundryCrudView';
import { PickupQrCard } from './PickupQrCard';

export function LaundryDetailScreen({ route, navigation }: NativeStackScreenProps<ResidentStackParams, 'LaundryDetail'>) {
  const { orders } = useLaundry();
  const { status, edit, remove } = useResidentSync();
  const order = orders.find((entry) => entry.id === route.params.orderId);
  return <Screen>
    {!order && status !== 'loaded' ? <SyncBanner /> : order ? <><OrderDetails order={order} action={<PickupQrCard order={order} />} />
      <LaundryCrudView key={order.id} order={order} onSave={(weight, notes) => edit(order.id, weight, notes)}
        onDelete={async () => { await remove(order.id); navigation.popTo('ResidentTabs', { screen: 'History' }); }} /></>
      : <EmptyState title="Laundry tidak ditemukan" message="Data sudah dihapus atau tidak tersedia untuk akun ini." />}
  </Screen>;
}
