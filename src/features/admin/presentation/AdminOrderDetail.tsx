import type { ReactNode } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Button } from '../../../shared/components/Button';
import { EmptyState } from '../../../shared/components/EmptyState';
import { STATUS_COLORS } from '../../../shared/components/StatusBadge';
import { theme, ui } from '../../../shared/theme/theme';
import { formatDate, formatKg } from '../../../shared/utils/format';
import { LAUNDRY_STATUSES, STATUS_LABELS, type LaundryOrder, type LaundryStatus } from '../../laundry/domain/models';
import { nextStatus } from '../../laundry/domain/rules';
import type { AdminStatusController } from '../state/AdminStatusController';
import { BottomBar, IconButton } from './AdminParts';

type Snapshot = ReturnType<AdminStatusController['getSnapshot']>;

// What staff need to hear in the pill: a finished bag is waiting at the counter.
const PILL_LABELS: Record<LaundryStatus, string> = { ...STATUS_LABELS, selesai: 'Selesai · siap diambil' };

/** One bag: who and what on top, how far it has come below, and its single next move pinned to the bottom bar. */
export function AdminOrderDetail({ controller, state, notices, onScanPickup }: {
  controller: AdminStatusController; state: Snapshot; notices: ReactNode; onScanPickup?: () => void;
}) {
  const order = state.orders.find((entry) => entry.id === state.orderId);
  if (!order) return <View style={styles.root}><View style={styles.content}>
    <EmptyState title="Laundry tidak ditemukan" message="Kembali ke antrean dan pilih laundry yang tersedia." />
  </View></View>;
  return <View style={styles.root}>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scroll}>
      <View style={styles.content}>
        {notices}
        <SavedNotice state={state} order={order} />
        <Summary order={order} />
        <Progress order={order} />
      </View>
    </ScrollView>
    <BottomBar><NextAction controller={controller} state={state} order={order} onScanPickup={onScanPickup} /></BottomBar>
  </View>;
}

function SavedNotice({ state, order }: { state: Snapshot; order: LaundryOrder }) {
  if (state.submitStatus !== 'success') return null;
  const queued = state.queued;
  return <View accessibilityLiveRegion="polite" style={[styles.saved, queued && { backgroundColor: theme.colors.neutralSoft }]}>
    <MaterialCommunityIcons name={queued ? 'cloud-upload-outline' : 'check-circle-outline'} size={22} color={queued ? theme.colors.muted : theme.colors.success} />
    <Text style={[styles.savedText, queued && { color: theme.colors.text }]}>{queued
      ? 'Status disimpan di perangkat karena tidak ada koneksi. Perubahan akan dikirim otomatis saat koneksi kembali.'
      : `Status ${STATUS_LABELS[order.status]} tersimpan. ${order.status === 'selesai' ? 'Pemberitahuan tersedia untuk penghuni.' : 'Data penghuni sudah diperbarui.'}`}</Text>
  </View>;
}

function Summary({ order }: { order: LaundryOrder }) {
  const colors = STATUS_COLORS[order.status];
  return <View style={ui.card}>
    <View style={styles.summaryTop}>
      <View style={[styles.pill, { backgroundColor: colors.backgroundColor }]}>
        <View style={[styles.dot, { backgroundColor: colors.color }]} />
        <Text style={[styles.pillText, { color: colors.color }]}>{PILL_LABELS[order.status]}</Text>
      </View>
      <Text selectable numberOfLines={1} style={[ui.muted, styles.orderId]}>{order.id}</Text>
    </View>
    <View style={{ gap: 2 }}>
      <Text style={styles.name}>{order.userName}</Text>
      <Text style={styles.room}>Kamar {order.roomNumber}</Text>
    </View>
    <View style={styles.divider} />
    <View style={styles.fields}>
      <Field label="Berat" value={formatKg(order.estimatedWeightKg)} />
      <Field label="Diantar" value={formatDate(order.submittedAt)} />
    </View>
    <View style={{ gap: 2 }}>
      <Text style={styles.fieldLabel}>Catatan</Text>
      <Text style={ui.body}>{order.notes || 'Tidak ada catatan khusus.'}</Text>
    </View>
    {order.photoUri && <Image source={{ uri: order.photoUri }} accessibilityLabel="Foto cucian" style={styles.photo} resizeMode="cover" />}
  </View>;
}

function Field({ label, value }: { label: string; value: string }) {
  return <View style={styles.field}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <Text style={styles.fieldValue}>{value}</Text>
  </View>;
}

// Stages as a connected line: done in green with its time, the next stage ringed in blue, later ones waiting in grey.
function Progress({ order }: { order: LaundryOrder }) {
  const next = nextStatus(order.status);
  return <View style={ui.card}>
    <Text accessibilityRole="header" style={ui.subtitle}>Perkembangan</Text>
    <View>
      {LAUNDRY_STATUSES.map((status, index) => {
        const entry = order.statusHistory.find((event) => event.status === status);
        const isNext = status === next;
        const last = index === LAUNDRY_STATUSES.length - 1;
        const followingDone = !last && order.statusHistory.some((event) => event.status === LAUNDRY_STATUSES[index + 1]);
        return <View key={status} style={styles.step}
          accessible accessibilityLabel={`${STATUS_LABELS[status]}: ${entry ? formatDate(entry.at) : isNext ? 'tahap berikutnya' : 'menunggu tahap sebelumnya'}`}>
          <View style={styles.rail}>
            {entry
              ? <View style={[styles.node, styles.nodeDone]}><MaterialCommunityIcons name="check" size={16} color={theme.colors.surface} /></View>
              : <View style={[styles.node, styles.nodeOpen, isNext && styles.nodeNext]}>{isNext && <View style={styles.nodeCore} />}</View>}
            {!last && <View style={[styles.line, entry && followingDone && styles.lineDone]} />}
          </View>
          <View style={[styles.stepText, !last && { paddingBottom: theme.spacing.lg }]}>
            <Text style={[styles.stepLabel, !entry && !isNext && { color: theme.colors.muted, fontWeight: '400' }, isNext && { color: theme.colors.primary }]}>{STATUS_LABELS[status]}</Text>
            <Text style={ui.muted}>{entry ? formatDate(entry.at) : isNext ? 'Tahap berikutnya' : 'Menunggu tahap sebelumnya'}</Text>
          </View>
        </View>;
      })}
    </View>
  </View>;
}

// The one move an admin can make: forward exactly one stage. Errors stay right above the button.
function NextAction({ controller, state, order, onScanPickup }: { controller: AdminStatusController; state: Snapshot; order: LaundryOrder; onScanPickup?: () => void }) {
  const next = nextStatus(order.status);
  if (!next) return <View style={styles.final}>
    <MaterialCommunityIcons name="check-all" size={22} color={theme.colors.muted} />
    <Text style={[ui.body, { flex: 1, color: theme.colors.muted }]}>Laundry sudah diambil. Tidak ada perubahan status berikutnya.</Text>
  </View>;
  const submitting = state.submitStatus === 'submitting';
  return <>
    {!!state.validationError && <Text accessibilityRole="alert" style={ui.error}>{state.validationError}</Text>}
    {!!state.submitError && <Text accessibilityRole="alert" style={ui.error}>{state.submitError}</Text>}
    <View>
      <Text style={styles.nextLine}>Tahap berikutnya: <Text style={styles.nextStrong}>{STATUS_LABELS[next]}</Text></Text>
      {next === 'selesai' && <Text style={ui.muted}>Penghuni akan diberi tahu cuciannya siap diambil.</Text>}
    </View>
    <View style={styles.actions}>
      {next === 'diambil' && onScanPickup && <IconButton icon="qrcode-scan" tone="tonal" label="Pindai QR penghuni" hint="Buka pemindai QR pengambilan" onPress={onScanPickup} />}
      <View style={{ flex: 1 }}>
        {state.submitStatus === 'error'
          ? <Button title="Coba kirim lagi" loadingTitle="Menyimpan status..." onPress={() => { void controller.submit(); }} />
          : <Button title={`Tandai ${STATUS_LABELS[next]}`} loading={submitting} loadingTitle="Menyimpan status..."
            hint={`Mengubah status dari ${STATUS_LABELS[order.status]} ke ${STATUS_LABELS[next]}`} onPress={() => { void controller.requestAdvance(); }} />}
      </View>
    </View>
  </>;
}

const NODE = 24;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.background },
  scroll: { flexGrow: 1, alignItems: 'center' },
  content: { width: '100%', maxWidth: 880, padding: theme.spacing.lg, gap: theme.spacing.md },
  saved: { flexDirection: 'row', gap: theme.spacing.md, padding: theme.spacing.md, borderRadius: theme.radius.sm, backgroundColor: theme.colors.successSoft },
  savedText: { flex: 1, fontSize: 15, lineHeight: 22, color: theme.colors.success },
  summaryTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.md },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: theme.spacing.md, borderRadius: 999, flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  pillText: { fontSize: 14, fontWeight: '700' },
  orderId: { flexShrink: 0 },
  name: { fontSize: 24, lineHeight: 30, fontWeight: '700', color: theme.colors.text },
  room: { fontSize: theme.fontSize.body, color: theme.colors.muted },
  divider: { height: 1, backgroundColor: theme.colors.border },
  fields: { flexDirection: 'row', flexWrap: 'wrap', rowGap: theme.spacing.md },
  field: { flexGrow: 1, flexBasis: 140, gap: 2 },
  fieldLabel: { fontSize: theme.fontSize.caption, color: theme.colors.muted },
  fieldValue: { fontSize: theme.fontSize.body, fontWeight: '700', color: theme.colors.text },
  photo: { width: '100%', height: 200, borderRadius: theme.radius.sm },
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
  final: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, minHeight: 48 },
  nextLine: { fontSize: theme.fontSize.caption + 1, color: theme.colors.muted },
  nextStrong: { fontWeight: '700', color: theme.colors.text },
  actions: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
});
