import { Text, View, StyleSheet } from 'react-native';
import type { QuotaInfo } from '../../features/laundry/domain/models';
import { theme, ui } from '../theme/theme';
import { formatKg } from '../utils/format';

// "2026-12" -> "Desember". Built from parts, so no time zone can shift it into the previous month.
export function monthName(month: string): string {
  const [year, index] = month.split('-').map(Number);
  if (!year || !index) return month;
  return new Intl.DateTimeFormat('id-ID', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(year, index - 1, 15)));
}

/** `compact`: one line plus the bar, for forms where the quota is context rather than the subject. */
export function QuotaCard({ quota, compact = false }: { quota: QuotaInfo; compact?: boolean }) {
  const ratio = Math.min(1, quota.usedKg / quota.limitKg);
  const bar = <View style={[styles.track, compact && styles.trackCompact]} accessibilityLabel={`Kuota terpakai ${formatKg(quota.usedKg)} dari ${formatKg(quota.limitKg)}`}>
    <View style={[styles.progress, { width: `${ratio * 100}%` }]} />
  </View>;
  if (compact) return <View style={[ui.card, styles.compact]}>
    <View style={ui.row}>
      <Text style={styles.compactLabel}>Sisa kuota {monthName(quota.month)}</Text>
      <Text style={styles.compactTotal}><Text style={styles.compactValue}>{formatKg(quota.remainingKg)}</Text> / {formatKg(quota.limitKg)}</Text>
    </View>
    {bar}
  </View>;
  return <View style={[ui.card, styles.card]}>
    <Text style={ui.muted}>SISA KUOTA · {quota.month} · WIB</Text>
    <Text style={styles.value}>{formatKg(quota.remainingKg)}</Text>
    {bar}
    <Text style={ui.muted}>Terpakai {formatKg(quota.usedKg)} dari {formatKg(quota.limitKg)} bulan ini.</Text>
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: theme.colors.primarySoft },
  value: { fontSize: theme.fontSize.display, fontWeight: '700', color: theme.colors.primary },
  track: { height: 8, backgroundColor: theme.colors.quotaTrack, borderRadius: 4, overflow: 'hidden' },
  progress: { height: '100%', backgroundColor: theme.colors.primary },
  compact: { gap: theme.spacing.md, paddingVertical: theme.spacing.md },
  compactLabel: { flexShrink: 1, fontSize: 15, color: theme.colors.text },
  compactTotal: { fontSize: 15, color: theme.colors.muted },
  compactValue: { fontWeight: '700', color: theme.colors.text },
  trackCompact: { height: 6, backgroundColor: theme.colors.primarySoft },
});
