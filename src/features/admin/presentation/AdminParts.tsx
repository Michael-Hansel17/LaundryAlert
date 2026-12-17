import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Button, type IconName } from '../../../shared/components/Button';
import { theme, ui } from '../../../shared/theme/theme';
import { formatKg } from '../../../shared/utils/format';
import { STATUS_LABELS, type LaundryOrder, type LaundryStatus } from '../../laundry/domain/models';
import type { SyncConflict } from '../data/statusSync';

/** 48dp round tap target holding one glyph. Used in the queue header and the detail bar. */
export function IconButton({ icon, label, onPress, disabled = false, selected, tone = 'plain', hint }: {
  icon: IconName; label: string; onPress: () => void; disabled?: boolean; selected?: boolean; tone?: 'plain' | 'tonal'; hint?: string;
}) {
  const tonal = tone === 'tonal';
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint}
    accessibilityState={selected === undefined ? { disabled } : { disabled, selected }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.icon, tonal && styles.iconTonal, selected && styles.iconSelected, (pressed || disabled) && styles.dim]}>
    <MaterialCommunityIcons name={icon} size={24} color={tonal || selected ? theme.colors.primary : theme.colors.text} />
  </Pressable>;
}

export interface MenuItem { label: string; onPress: () => void; tone?: 'danger' }

/** Overflow ("Lainnya") menu: a flat panel under the header's right edge. Back gesture and a tap outside close it. */
export function OverflowMenu({ items }: { items: readonly MenuItem[] }) {
  const [open, setOpen] = useState(false);
  if (items.length === 0) return null;
  return <>
    <IconButton icon="dots-vertical" label="Menu lainnya" onPress={() => setOpen(true)} />
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Tutup menu" onPress={() => setOpen(false)} />
      <View accessibilityViewIsModal style={styles.menu}>
        {items.map((item) => <Pressable key={item.label} accessibilityRole="menuitem" accessibilityLabel={item.label}
          onPress={() => { setOpen(false); item.onPress(); }} style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: theme.colors.background }]}>
          <Text style={[ui.body, item.tone === 'danger' && { color: theme.colors.danger }]}>{item.label}</Text>
        </Pressable>)}
      </View>
    </Modal>
  </>;
}

/** The screen's one standing action, pinned under the list on a white strip. */
export function BottomBar({ children }: { children: ReactNode }) {
  return <View style={styles.bar}><View style={styles.barInner}>{children}</View></View>;
}

/** Ink strip over the bottom of the list: what just happened, and at most one way to take it back. */
export function Snackbar({ children, action }: { children: ReactNode; action?: { label: string; hint?: string; onPress: () => void } }) {
  return <View pointerEvents="box-none" style={styles.snackWrap}>
    <View accessibilityLiveRegion="polite" style={styles.snack}>
      <Text style={styles.snackText}>{children}</Text>
      {action && <Pressable accessibilityRole="button" accessibilityLabel={action.label} accessibilityHint={action.hint} onPress={action.onPress}
        hitSlop={8} style={({ pressed }) => [styles.snackAction, pressed && styles.dim]}>
        <Text style={styles.snackActionText}>{action.label}</Text>
      </Pressable>}
    </View>
  </View>;
}

/** Loading and load-failure states share the State Card pattern: card, title, explanation, one action. */
export function StateCard({ title, children, loading = false }: { title: string; children?: ReactNode; loading?: boolean }) {
  return <View style={[ui.card, styles.state]}>
    {loading && <ActivityIndicator accessibilityLabel="Sedang memuat antrean admin" color={theme.colors.primary} size="large" />}
    <Text style={[ui.subtitle, { textAlign: loading ? 'center' : 'left' }]}>{title}</Text>
    {children}
  </View>;
}

// Offline and outbox notices, shared by the queue and the detail screen. Copy is unchanged from issue #5.
export function SyncNotices({ offline, pendingCount, syncing, conflicts, describe, onDismiss }: {
  offline: boolean; pendingCount: number; syncing: boolean; conflicts: readonly SyncConflict[];
  describe: (conflict: SyncConflict) => string; onDismiss: () => void;
}) {
  return <>
    {(offline || pendingCount > 0) && <View style={styles.notice} accessibilityLiveRegion="polite">
      <MaterialCommunityIcons name={offline ? 'cloud-off-outline' : 'cloud-upload-outline'} size={22} color={theme.colors.muted} />
      <View style={{ flex: 1, gap: theme.spacing.xs }}>
        <Text style={styles.noticeTitle}>{offline ? 'Tidak ada koneksi ke server' : 'Menunggu sinkronisasi'}</Text>
        {offline && <Text style={ui.muted}>Menampilkan data terakhir yang tersimpan di perangkat.</Text>}
        {pendingCount > 0 && <Text style={ui.muted}>
          {pendingCount} perubahan status belum terkirim. {syncing ? 'Sedang mengirim...' : 'Akan dikirim otomatis saat koneksi kembali.'}
        </Text>}
      </View>
    </View>}
    {conflicts.length > 0 && <View style={ui.card}>
      <Text style={styles.noticeTitle}>Perubahan offline ditolak server</Text>
      {conflicts.map((conflict, index) => <Text key={`${conflict.orderId}-${index}`} accessibilityRole="alert" style={ui.error}>{describe(conflict)}</Text>)}
      <Text style={ui.muted}>Status di layar sudah mengikuti server. Periksa kartunya, lalu tandai lagi bila perlu.</Text>
      <Button title="Tutup pemberitahuan" variant="secondary" onPress={onDismiss} />
    </View>}
  </>;
}

/**
 * Confirmation for the two stages that cannot be taken back: Selesai (tells the resident) and Sudah diambil (closes the order).
 * Opens from the bottom so the admin's thumb is already on the answer. Back gesture, scrim tap and "Batal" all cancel.
 */
export function ConfirmSheet({ order, target, onConfirm, onCancel, onScanInstead }: {
  order: LaundryOrder; target: LaundryStatus; onConfirm: () => void; onCancel: () => void; onScanInstead?: () => void;
}) {
  const label = STATUS_LABELS[target];
  const handOver = target === 'diambil';
  return <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onCancel}>
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Tutup dialog" onPress={onCancel} />
      <View accessibilityViewIsModal style={styles.sheet}>
        <View style={styles.handle} />
        <Text accessibilityRole="header" style={styles.sheetTitle}>Tandai {label.toLowerCase()}?</Text>
        <View style={styles.orderRow}>
          <View style={styles.roomTile}><Text numberOfLines={1} adjustsFontSizeToFit style={styles.roomTileText}>{order.roomNumber}</Text></View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.orderName}>{order.userName} · Kamar {order.roomNumber}</Text>
            <Text style={ui.muted} numberOfLines={1}>{formatKg(order.estimatedWeightKg)} · {order.id}</Text>
          </View>
        </View>
        <View style={styles.caution}>
          <MaterialCommunityIcons name="alert-outline" size={22} color={theme.colors.caution} />
          <Text style={styles.cautionText}>
            {handOver ? 'Pastikan cucian sudah diserahkan.' : 'Penghuni akan diberi tahu cuciannya siap diambil.'} Status ini <Text style={{ fontWeight: '700' }}>tidak bisa dikembalikan</Text>.
          </Text>
        </View>
        <View style={{ gap: theme.spacing.sm }}>
          <Button title={`Ya, tandai ${label.toLowerCase()}`} onPress={onConfirm} />
          {handOver && onScanInstead && <Button title="Pindai QR penghuni saja" icon="qrcode-scan" variant="secondary" onPress={onScanInstead} />}
          <Pressable accessibilityRole="button" accessibilityLabel="Batal" onPress={onCancel} style={({ pressed }) => [styles.cancel, pressed && styles.dim]}>
            <Text style={styles.cancelText}>Batal</Text>
          </Pressable>
        </View>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  dim: { opacity: 0.55 },
  icon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  iconTonal: { borderRadius: theme.radius.sm, backgroundColor: theme.colors.primarySoft },
  iconSelected: { backgroundColor: theme.colors.primarySoft },
  menu: { position: 'absolute', top: 56, right: theme.spacing.md, minWidth: 220, paddingVertical: theme.spacing.xs,
    backgroundColor: theme.colors.surface, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.colors.border },
  menuItem: { minHeight: 48, justifyContent: 'center', paddingHorizontal: theme.spacing.lg },
  bar: { backgroundColor: theme.colors.surface, borderTopWidth: 1, borderTopColor: theme.colors.border, alignItems: 'center' },
  barInner: { width: '100%', maxWidth: 880, paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.md, paddingBottom: theme.spacing.lg, gap: theme.spacing.sm },
  snackWrap: { position: 'absolute', left: 0, right: 0, bottom: theme.spacing.lg, alignItems: 'center', paddingHorizontal: theme.spacing.lg },
  snack: { width: '100%', maxWidth: 560, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md,
    paddingLeft: theme.spacing.lg, paddingRight: theme.spacing.xs, borderRadius: theme.radius.sm, backgroundColor: theme.colors.inverse },
  snackText: { flex: 1, paddingVertical: theme.spacing.md, fontSize: 15, lineHeight: 21, color: theme.colors.onInverse },
  snackAction: { minHeight: 48, justifyContent: 'center', paddingHorizontal: theme.spacing.md },
  snackActionText: { fontSize: 15, fontWeight: '700', color: theme.colors.onInverseAction },
  state: { alignItems: 'stretch' },
  notice: { flexDirection: 'row', gap: theme.spacing.md, padding: theme.spacing.md, borderRadius: theme.radius.sm, backgroundColor: theme.colors.neutralSoft },
  noticeTitle: { fontSize: theme.fontSize.body, fontWeight: '700', color: theme.colors.text },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: theme.colors.scrim },
  sheet: { width: '100%', maxWidth: 560, alignSelf: 'center', backgroundColor: theme.colors.surface,
    borderTopLeftRadius: theme.radius.lg, borderTopRightRadius: theme.radius.lg,
    paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.md, paddingBottom: theme.spacing.xl, gap: theme.spacing.lg },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: theme.colors.border },
  sheetTitle: { fontSize: 22, fontWeight: '700', color: theme.colors.text },
  orderRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, padding: theme.spacing.md,
    borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.md },
  roomTile: { width: 48, height: 48, borderRadius: theme.radius.sm, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, backgroundColor: theme.colors.neutralSoft },
  roomTileText: { fontSize: theme.fontSize.caption, fontWeight: '700', color: theme.colors.text },
  orderName: { fontSize: theme.fontSize.body, fontWeight: '700', color: theme.colors.text },
  caution: { flexDirection: 'row', gap: theme.spacing.md, padding: theme.spacing.md, borderRadius: theme.radius.sm, backgroundColor: theme.colors.cautionSoft },
  cautionText: { flex: 1, fontSize: 15, lineHeight: 22, color: theme.colors.caution },
  cancel: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontSize: theme.fontSize.body, fontWeight: '600', color: theme.colors.text },
});
