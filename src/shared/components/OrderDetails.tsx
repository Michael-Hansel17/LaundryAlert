import type { ReactNode } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { LaundryOrder } from '../../features/laundry/domain/models';
import { theme, ui } from '../theme/theme';
import { formatDate, formatKg } from '../utils/format';
import type { IconName } from './Button';
import { ProgressTimeline } from './ProgressTimeline';
import { StatusBadge } from './StatusBadge';

/**
 * The resident's own bag. `lead` goes above the summary (the pickup QR, which is what they came for once it is ready);
 * `action` sits right under it, above the progress list, so it stays within the first screen.
 */
export function OrderDetails({ order, lead, action }: { order: LaundryOrder; lead?: ReactNode; action?: ReactNode }) {
  return <>
    {lead}
    <View style={ui.card}>
      <View style={ui.row}>
        <StatusBadge status={order.status} label={order.status === 'selesai' ? 'Siap diambil' : undefined} />
        <Text selectable numberOfLines={1} style={[ui.muted, styles.id]}>{order.id}</Text>
      </View>
      <View style={{ gap: 2 }}>
        <Text style={styles.weight}>{formatKg(order.estimatedWeightKg)}</Text>
        <Text style={styles.date}>Diantar {formatDate(order.submittedAt)}</Text>
      </View>
      <View style={styles.divider} />
      <View style={{ gap: 2 }}>
        <Text style={ui.muted}>Catatan</Text>
        <Text style={ui.body}>{order.notes || 'Tidak ada catatan khusus.'}</Text>
      </View>
      {order.photoUri && <Image source={{ uri: order.photoUri }} accessibilityLabel="Foto cucian" style={styles.photo} resizeMode="cover" />}
    </View>
    {action}
    {order.status === 'diambil' && <PickedUpCard order={order} />}
    <ProgressTimeline order={order} waitingText="Menunggu" />
  </>;
}

/** Icon tile + two lines: the shape every status note on this screen uses. */
export function StatusNote({ icon, tone, title, children }: { icon: IconName; tone: 'caution' | 'success'; title: string; children: ReactNode }) {
  const colors = tone === 'caution'
    ? { backgroundColor: theme.colors.cautionSoft, color: theme.colors.caution }
    : { backgroundColor: theme.colors.successSoft, color: theme.colors.success };
  return <View style={[ui.card, styles.note]}>
    <View style={[styles.tile, { backgroundColor: colors.backgroundColor }]}>
      <MaterialCommunityIcons name={icon} size={22} color={colors.color} />
    </View>
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={styles.noteTitle}>{title}</Text>
      <Text style={styles.noteBody}>{children}</Text>
    </View>
  </View>;
}

function PickedUpCard({ order }: { order: LaundryOrder }) {
  const at = order.pickedUpAt ?? order.statusHistory.find((event) => event.status === 'diambil')?.at;
  return <StatusNote icon="check" tone="success" title="Sudah kamu ambil">
    {at ? `${formatDate(at)} · selesai` : 'Pengajuan ini sudah selesai.'}
  </StatusNote>;
}

const styles = StyleSheet.create({
  id: { flexShrink: 1 },
  weight: { fontSize: theme.fontSize.display, lineHeight: 40, fontWeight: '700', color: theme.colors.text },
  date: { fontSize: 15, color: theme.colors.muted },
  divider: { height: 1, backgroundColor: theme.colors.border },
  photo: { width: '100%', height: 200, borderRadius: theme.radius.sm },
  note: { flexDirection: 'row', alignItems: 'flex-start' },
  tile: { width: 40, height: 40, borderRadius: theme.radius.sm, alignItems: 'center', justifyContent: 'center' },
  noteTitle: { fontSize: theme.fontSize.body, fontWeight: '700', color: theme.colors.text },
  noteBody: { fontSize: 15, lineHeight: 21, color: theme.colors.muted },
});
