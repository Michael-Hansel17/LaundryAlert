import { Text, StyleSheet } from 'react-native';
import { STATUS_LABELS, type LaundryStatus } from '../../features/laundry/domain/models';
import { theme } from '../theme/theme';

export const STATUS_COLORS: Record<LaundryStatus, { backgroundColor: string; color: string }> = {
  diterima: { backgroundColor: theme.colors.primarySoft, color: theme.colors.primary },
  diproses: { backgroundColor: theme.colors.cautionSoft, color: theme.colors.caution },
  selesai: { backgroundColor: theme.colors.successSoft, color: theme.colors.success },
  diambil: { backgroundColor: theme.colors.neutralSoft, color: theme.colors.muted },
};

/** `label` replaces the stage name where the screen speaks to staff (Selesai reads "Siap diambil" in the admin queue). */
export function StatusBadge({ status, label }: { status: LaundryStatus; label?: string }) {
  return <Text style={[styles.badge, STATUS_COLORS[status]]}>{label ?? STATUS_LABELS[status]}</Text>;
}

const styles = StyleSheet.create({
  badge: { fontSize: theme.fontSize.caption, fontWeight: '700', borderRadius: theme.radius.sm, paddingVertical: theme.spacing.xs, paddingHorizontal: theme.spacing.sm, alignSelf: 'flex-start', overflow: 'hidden' },
});
