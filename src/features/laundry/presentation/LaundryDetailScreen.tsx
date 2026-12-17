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
  if (!order) return <Screen>
    {status !== 'loaded' ? <SyncBanner /> : <EmptyState title="Laundry tidak ditemukan" message="Data sudah dihapus atau tidak tersedia untuk akun ini." />}
  </Screen>;
  const qr = <PickupQrCard order={order} />;
  // A ready bag leads with its QR: that is what the resident opened the screen to show.
  return <Screen dense>
    <OrderDetails order={order} lead={order.status === 'selesai' ? qr : undefined} action={order.status === 'selesai' ? undefined : <>
      {qr}
      <LaundryCrudView key={order.id} order={order} onSave={(weight, notes) => edit(order.id, weight, notes)}
        onDelete={async () => { await remove(order.id); navigation.popTo('ResidentTabs', { screen: 'History' }); }} />
    </>} />
  </Screen>;
}
