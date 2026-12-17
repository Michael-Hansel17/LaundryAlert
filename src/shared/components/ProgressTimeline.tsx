import { StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LAUNDRY_STATUSES, STATUS_LABELS, type LaundryOrder } from '../../features/laundry/domain/models';
import { nextStatus } from '../../features/laundry/domain/rules';
import { theme, ui } from '../theme/theme';
import { formatDate } from '../utils/format';

// Stages as a connected line: done in green with its time, the next stage ringed in blue, later ones waiting in grey.
export function ProgressTimeline({ order, waitingText = 'Menunggu tahap sebelumnya' }: { order: LaundryOrder; waitingText?: string }) {
  const next = nextStatus(order.status);
  return <View style={ui.card}>
    <Text accessibilityRole="header" style={ui.subtitle}>Perkembangan</Text>
    <View>
      {LAUNDRY_STATUSES.map((status, index) => {
        const entry = order.statusHistory.find((event) => event.status === status);
        const isNext = status === next;
        const last = index === LAUNDRY_STATUSES.length - 1;
        const followingDone = !last && order.statusHistory.some((event) => event.status === LAUNDRY_STATUSES[index + 1]);
        const detail = entry ? formatDate(entry.at) : isNext ? 'Tahap berikutnya' : waitingText;
        return <View key={status} style={styles.step} accessible accessibilityLabel={`${STATUS_LABELS[status]}: ${entry ? detail : detail.toLowerCase()}`}>
          <View style={styles.rail}>
            {entry
              ? <View style={[styles.node, styles.nodeDone]}><MaterialCommunityIcons name="check" size={16} color={theme.colors.surface} /></View>
              : <View style={[styles.node, styles.nodeOpen, isNext && styles.nodeNext]}>{isNext && <View style={styles.nodeCore} />}</View>}
            {!last && <View style={[styles.line, entry && followingDone && styles.lineDone]} />}
          </View>
          <View style={[styles.stepText, !last && { paddingBottom: theme.spacing.lg }]}>
            <Text style={[styles.stepLabel, !entry && !isNext && styles.waiting, isNext && { color: theme.colors.primary }]}>{STATUS_LABELS[status]}</Text>
            <Text style={ui.muted}>{detail}</Text>
          </View>
        </View>;
      })}
    </View>
  </View>;
}

const NODE = 24;

const styles = StyleSheet.create({
  step: { flexDirection: 'row', gap: theme.spacing.md },
  rail: { width: NODE, alignItems: 'center' },
  node: { width: NODE, height: NODE, borderRadius: NODE / 2, alignItems: 'center', justifyContent: 'center' },
  nodeDone: { backgroundColor: theme.colors.success },
  nodeOpen: { borderWidth: 2, borderColor: theme.colors.border, backgroundColor: theme.colors.surface },
  nodeNext: { borderColor: theme.colors.primary },
  nodeCore: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.colors.primary },
  line: { flex: 1, width: 2, minHeight: 16, backgroundColor: theme.colors.border },
  lineDone: { backgroundColor: theme.colors.successLine },
  stepText: { flex: 1, gap: 2 },
  stepLabel: { fontSize: theme.fontSize.body, lineHeight: NODE, fontWeight: '700', color: theme.colors.text },
  waiting: { color: theme.colors.muted, fontWeight: '600' },
});
