import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '../../../shared/components/Button';
import { EmptyState } from '../../../shared/components/EmptyState';
import { StatusBadge } from '../../../shared/components/StatusBadge';
import { useLayout } from '../../../shared/components/Screen';
import { theme, ui } from '../../../shared/theme/theme';
import { formatDate, formatKg, formatShortDate } from '../../../shared/utils/format';
import { LAUNDRY_STATUSES, STATUS_LABELS, type LaundryOrder, type LaundryStatus } from '../../laundry/domain/models';
import { nextStatus } from '../../laundry/domain/rules';
import type { AdminStatusController, CardSave } from '../state/AdminStatusController';
import type { AdminQueueFilter } from '../domain/models';
import type { SyncConflict } from '../data/statusSync';
import { BottomBar, ConfirmSheet, IconButton, Snackbar, StateCard, SyncNotices } from './AdminParts';
import { AdminOrderDetail } from './AdminOrderDetail';

interface Props {
  controller: AdminStatusController;
  onOpenOrder?: (id: string) => void;
  // Opens the QR scanner used when a resident collects a finished bag (queue bar, detail bar, hand-over sheet).
  onScanPickup?: () => void;
  // Queue header, right of refresh and history: the screen's overflow menu.
  headerMenu?: ReactNode;
}

type Snapshot = ReturnType<AdminStatusController['getSnapshot']>;

export function AdminStatusView({ controller, onOpenOrder, onScanPickup, headerMenu }: Props) {
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const confirmingOrder = state.confirming && state.orders.find((entry) => entry.id === state.confirming!.orderId);
  const sheet = confirmingOrder && <ConfirmSheet order={confirmingOrder} target={state.confirming!.target}
    onConfirm={() => { void controller.confirmAdvance(); }} onCancel={() => controller.cancelAdvance()}
    onScanInstead={onScanPickup && (() => { controller.cancelAdvance(); onScanPickup(); })} />;
  const notices = <SyncNotices offline={state.offline} pendingCount={state.pendingCount} syncing={state.syncing} conflicts={state.conflicts}
    describe={(conflict) => conflictLine(conflict, state.orders)} onDismiss={() => controller.dismissConflicts()} />;
  const status = state.loadStatus === 'loading'
    ? <StateCard loading title="Memuat data admin..." />
    : state.loadStatus === 'error' && <StateCard title="Data admin gagal dimuat">
      <Text accessibilityRole="alert" style={ui.error}>{state.loadError}</Text>
      <Button title="Coba lagi" onPress={() => { void controller.load(); }} />
    </StateCard>;

  if (state.orderId) return <>
    {status ? <View style={styles.pad}>{status}</View>
      : <AdminOrderDetail controller={controller} state={state} notices={notices} onScanPickup={onScanPickup} />}
    {sheet}
  </>;
  return <>
    <Queue controller={controller} state={state} status={status} notices={notices}
      onOpenOrder={onOpenOrder} onScanPickup={onScanPickup} headerMenu={headerMenu} />
    {sheet}
  </>;
}

function Queue({ controller, state, status, notices, onOpenOrder, onScanPickup, headerMenu }: {
  controller: AdminStatusController; state: Snapshot; status: ReactNode; notices: ReactNode;
  onOpenOrder?: (id: string) => void; onScanPickup?: () => void; headerMenu?: ReactNode;
}) {
  const { isWide } = useLayout();
  const filtered = queueFor(state.orders, state.filter);
  const history = state.filter === 'diambil';
  return <View style={styles.root}>
    <View style={styles.header}>
      <View style={styles.headerRow}>
        <Text accessibilityRole="header" style={styles.h1}>Antrean</Text>
        <View style={styles.headerActions}>
          <IconButton icon="refresh" label="Muat ulang data admin" disabled={controller.busy} onPress={() => { void controller.load(); }} />
          <IconButton icon="history" label="Riwayat: Sudah diambil" selected={history} onPress={() => controller.setFilter(history ? 'aktif' : 'diambil')} />
          {headerMenu}
        </View>
      </View>
      {!status && <FilterChips state={state} onSelect={(filter) => controller.setFilter(filter)} />}
    </View>
    <View style={styles.body}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.content, onScanPickup && styles.contentUnderSnack]}>
          {status || <>
            {notices}
            <Text style={ui.muted}>{filtered.length} laundry {filterLabel(state.filter).toLowerCase()} · terlama di atas</Text>
            {filtered.length === 0 && (state.filter === 'aktif'
              ? <EmptyState title="Tidak ada laundry aktif" message="Semua cucian sudah diambil. Pengajuan baru dari penghuni akan muncul di sini." />
              : <EmptyState title={`Tidak ada laundry ${filterLabel(state.filter).toLowerCase()}`} message="Pilih filter lain untuk melihat pengajuan." />)}
            <View style={[styles.list, isWide && styles.listWide]}>
              {filtered.map((entry) => <View key={entry.id} style={isWide ? styles.cell : undefined}>
                <QueueCard order={entry} card={state.cards[entry.id]} onOpen={() => onOpenOrder?.(entry.id)}
                  onAdvance={() => { void controller.requestAdvance(entry.id); }} />
              </View>)}
            </View>
          </>}
        </View>
      </ScrollView>
      <QueueSnackbar controller={controller} state={state} />
    </View>
    {onScanPickup && <BottomBar><Button title="Pindai QR pengambilan" icon="qrcode-scan" onPress={onScanPickup} /></BottomBar>}
  </View>;
}

// One scrollable row. Selected is a solid ink pill so the current list reads at a glance; the rest stay outlined.
function FilterChips({ state, onSelect }: { state: Snapshot; onSelect: (filter: AdminQueueFilter) => void }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow} contentContainerStyle={styles.chips}>
    {QUEUE_FILTERS.map((filter) => {
      const selected = state.filter === filter;
      const count = queueFor(state.orders, filter).length;
      return <Pressable key={filter} accessibilityRole="button" accessibilityLabel={`${filterLabel(filter)}, ${count} laundry`} accessibilityState={{ selected }}
        hitSlop={{ top: 4, bottom: 4 }} onPress={() => onSelect(filter)} style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && { opacity: 0.7 }]}>
        <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>{filterLabel(filter)}</Text>
        <Text style={[styles.chipCount, selected && styles.chipCountSelected]}>{count}</Text>
      </Pressable>;
    })}
  </ScrollView>;
}

// Staff hand a bag forward with one verb. The status it lands on is in the hint and in the undo snackbar.
const VERBS: Partial<Record<LaundryStatus, string>> = { diproses: 'Proses', selesai: 'Selesaikan', diambil: 'Serahkan' };

/**
 * One bag in the queue. Name and room lead (staff find a bag by room), stage and drop-off time underneath,
 * the next move on the right. The info block opens the detail; the action sits outside its tap target.
 */
function QueueCard({ order, card, onOpen, onAdvance }: { order: LaundryOrder; card?: CardSave; onOpen: () => void; onAdvance: () => void }) {
  const pending = card?.phase === 'scheduled' || card?.phase === 'saving';
  const shown = pending ? card!.target : order.status;
  const target = card?.target ?? nextStatus(order.status);
  const label = [`Kamar ${order.roomNumber}, ${order.userName}`, formatKg(order.estimatedWeightKg), STATUS_LABELS[shown], `diantar ${formatDate(order.submittedAt)}`].join(', ');
  return <View style={[styles.card, pending && styles.cardPending, card?.phase === 'error' && styles.cardError]}>
    <View style={styles.cardRow}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Buka detail: ${label}`} onPress={onOpen}
        style={({ pressed }) => [styles.cardInfo, pressed && { opacity: 0.7 }]}>
        <Text style={styles.name} numberOfLines={1}>{order.userName}</Text>
        <Text style={styles.meta} numberOfLines={1}>Kamar {order.roomNumber} · {formatKg(order.estimatedWeightKg)}</Text>
        <View style={styles.cardTags}>
          <StatusBadge status={shown} label={shown === 'selesai' ? 'Siap diambil' : undefined} />
          <Text style={ui.muted}>{formatShortDate(order.submittedAt)}</Text>
        </View>
      </Pressable>
      {pending
        ? <View accessible accessibilityRole="button" accessibilityLabel="Menyimpan status..." accessibilityState={{ disabled: true, busy: true }} style={styles.saving}>
          <Text style={styles.savingText}>Menyimpan...</Text>
        </View>
        : target && <Pressable accessibilityRole="button"
          accessibilityLabel={card?.phase === 'error' ? `Coba lagi, ${VERBS[target]}` : VERBS[target]}
          accessibilityHint={`Tandai ${STATUS_LABELS[target]} untuk Kamar ${order.roomNumber}`} onPress={onAdvance}
          style={({ pressed }) => [styles.action, pressed && { opacity: 0.55 }]}>
          <Text style={styles.actionText}>{card?.phase === 'error' ? 'Coba lagi' : VERBS[target]}</Text>
        </Pressable>}
    </View>
    {card?.phase === 'error' && <Text accessibilityRole="alert" style={ui.error}>Belum tersimpan. {card.error}</Text>}
  </View>;
}

// The newest tap still inside its undo window wins the snackbar; otherwise the last change that went through, for a few seconds.
function QueueSnackbar({ controller, state }: { controller: AdminStatusController; state: Snapshot }) {
  const [dismissed, setDismissed] = useState<Snapshot['lastSaved']>(null);
  useEffect(() => {
    if (!state.lastSaved) return;
    const saved = state.lastSaved;
    const timer = setTimeout(() => setDismissed(saved), SAVED_MS);
    return () => clearTimeout(timer);
  }, [state.lastSaved]);
  const scheduled = Object.entries(state.cards).filter(([, card]) => card.phase === 'scheduled').pop();
  const scheduledOrder = scheduled && state.orders.find((entry) => entry.id === scheduled[0]);
  if (scheduled && scheduledOrder) return <Snackbar action={{ label: 'Urungkan', hint: `Batalkan perubahan ke ${STATUS_LABELS[scheduled[1].target]} sebelum dikirim`, onPress: () => controller.undo(scheduledOrder.id) }}>
    {scheduledOrder.roomNumber} ditandai <Text style={{ fontWeight: '700' }}>{STATUS_LABELS[scheduled[1].target]}</Text>
  </Snackbar>;
  const order = state.lastSaved && state.lastSaved !== dismissed && state.orders.find((entry) => entry.id === state.lastSaved!.orderId);
  if (!order) return null;
  const who = `Kamar ${order.roomNumber} · ${order.userName}`;
  return <Snackbar>{state.lastSaved!.queued
    ? `${who}: ${STATUS_LABELS[order.status]} disimpan di perangkat dan dikirim otomatis saat koneksi kembali.`
    : `${who}: status ${STATUS_LABELS[order.status]} tersimpan.`}</Snackbar>;
}

const SAVED_MS = 4000;

// Aktif covers every bag staff still handle, so "Semua" is not offered: Aktif plus Sudah diambil is the whole list.
const QUEUE_FILTERS: readonly AdminQueueFilter[] = ['aktif', ...LAUNDRY_STATUSES];
const filterLabel = (filter: AdminQueueFilter) => filter === 'aktif' ? 'Aktif' : filter === 'semua' ? 'Semua' : STATUS_LABELS[filter];

/** Work order: earliest stage first (Diterima before Diproses before Selesai), then the bag that has waited longest. */
export function queueFor(orders: readonly LaundryOrder[], filter: AdminQueueFilter) {
  return orders
    .filter((entry) => filter === 'semua' || (filter === 'aktif' ? entry.status !== 'diambil' : entry.status === filter))
    .slice()
    .sort((a, b) => LAUNDRY_STATUSES.indexOf(a.status) - LAUNDRY_STATUSES.indexOf(b.status) || a.submittedAt.localeCompare(b.submittedAt));
}

// Staff know bags by room, so a rejected offline change names the room and resident; the order id is the fallback.
export function conflictLine(conflict: SyncConflict, orders: readonly LaundryOrder[]) {
  const order = orders.find((entry) => entry.id === conflict.orderId);
  const who = order ? `Kamar ${order.roomNumber} · ${order.userName}` : `Laundry ${conflict.orderId}`;
  return `${who}: perubahan ke ${STATUS_LABELS[conflict.target]} ditolak. ${conflict.message}`;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.background },
  pad: { flex: 1, padding: theme.spacing.lg, backgroundColor: theme.colors.background },
  header: { backgroundColor: theme.colors.surface, borderBottomWidth: 1, borderBottomColor: theme.colors.border, paddingBottom: theme.spacing.md },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 64, paddingLeft: theme.spacing.lg, paddingRight: theme.spacing.xs },
  h1: { fontSize: theme.fontSize.title, fontWeight: '700', color: theme.colors.text },
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  body: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center' },
  content: { width: '100%', maxWidth: 880, padding: theme.spacing.lg, gap: theme.spacing.md },
  // Room for the snackbar so it never covers the last card's action.
  contentUnderSnack: { paddingBottom: 96 },
  chipRow: { flexGrow: 0 },
  chips: { gap: theme.spacing.sm, alignItems: 'center', paddingHorizontal: theme.spacing.lg },
  chip: { height: 40, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.lg, borderRadius: 20,
    borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface },
  chipSelected: { borderColor: theme.colors.inverse, backgroundColor: theme.colors.inverse },
  chipLabel: { fontSize: 15, fontWeight: '600', color: theme.colors.text },
  chipLabelSelected: { color: theme.colors.onInverse },
  chipCount: { fontSize: theme.fontSize.caption, fontWeight: '700', color: theme.colors.muted },
  chipCountSelected: { color: theme.colors.inverse, backgroundColor: theme.colors.onInverse, borderRadius: 10, minWidth: 20, paddingHorizontal: 6, textAlign: 'center', overflow: 'hidden' },
  list: { gap: theme.spacing.md },
  listWide: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '48.5%' },
  card: { backgroundColor: theme.colors.surface, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.colors.border, padding: theme.spacing.lg, gap: theme.spacing.md },
  cardPending: { borderColor: theme.colors.primary },
  cardError: { borderColor: theme.colors.danger },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
  cardInfo: { flex: 1, gap: 2 },
  name: { fontSize: 17, lineHeight: 24, fontWeight: '700', color: theme.colors.text },
  meta: { fontSize: 15, lineHeight: 21, color: theme.colors.muted },
  cardTags: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, marginTop: theme.spacing.sm },
  action: { minHeight: 48, minWidth: 120, alignItems: 'center', justifyContent: 'center', paddingHorizontal: theme.spacing.lg, borderRadius: theme.radius.sm, backgroundColor: theme.colors.primarySoft },
  actionText: { fontSize: theme.fontSize.body, fontWeight: '700', color: theme.colors.primary },
  saving: { minHeight: 48, minWidth: 120, alignItems: 'center', justifyContent: 'center', paddingHorizontal: theme.spacing.sm },
  savingText: { fontSize: 15, color: theme.colors.muted },
});
