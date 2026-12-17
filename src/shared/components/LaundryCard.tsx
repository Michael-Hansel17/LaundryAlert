import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { STATUS_LABELS, type LaundryOrder } from '../../features/laundry/domain/models';
import { theme, ui } from '../theme/theme';
import { formatDate, formatKg } from '../utils/format';
import { StatusBadge } from './StatusBadge';

/**
 * Residents see their own bag, so weight leads. Staff (`showResident`) find a bag by room, so room and name lead.
 * `action` renders below the card's content, outside its tap target.
 */
export function LaundryCard({ order, onPress, showResident = false, action }: { order: LaundryOrder; onPress: () => void; showResident?: boolean; action?: ReactNode }) {
  const title = showResident ? `Kamar ${order.roomNumber} · ${order.userName}` : formatKg(order.estimatedWeightKg);
  // Read the card the way it is scanned: who (staff only), how much, which stage, when.
  const label = [showResident && `Kamar ${order.roomNumber}, ${order.userName}`, formatKg(order.estimatedWeightKg), STATUS_LABELS[order.status], `diantar ${formatDate(order.submittedAt)}`]
    .filter(Boolean).join(', ');
  return <View style={ui.card}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Buka detail: ${label}`}
      onPress={onPress} style={({ pressed }) => [{ gap: theme.spacing.md }, pressed && { opacity: 0.7 }]}>
      <View style={[ui.row, { alignItems: 'flex-start' }]}><Text style={[ui.subtitle, { flex: 1 }]}>{title}</Text><StatusBadge status={order.status} /></View>
      {showResident
        // Staff scan many cards: weight, drop-off time and id share one line so more of the queue fits on screen.
        ? <View style={ui.row}>
          <Text style={[ui.muted, { flex: 1 }]} numberOfLines={1}>{formatKg(order.estimatedWeightKg)} · {formatDate(order.submittedAt)} · {order.id}</Text>
          <Text style={[ui.muted, { color: theme.colors.primary, fontWeight: '600' }]}>Detail</Text>
        </View>
        : <>
          <Text style={ui.muted}>{formatDate(order.submittedAt)}</Text>
          <View style={ui.row}><Text style={[ui.muted, { flex: 1 }]} numberOfLines={1}>{order.id}</Text><Text style={[ui.muted, { color: theme.colors.primary, fontWeight: '600' }]}>Lihat detail ›</Text></View>
        </>}
    </Pressable>
    {action}
  </View>;
}
