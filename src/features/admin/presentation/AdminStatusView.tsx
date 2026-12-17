import { useSyncExternalStore } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '../../../shared/components/Button';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { EmptyState } from '../../../shared/components/EmptyState';
import { LaundryCard } from '../../../shared/components/LaundryCard';
import { CardList } from '../../../shared/components/Screen';
import { OrderDetails } from '../../../shared/components/OrderDetails';
import { theme, ui } from '../../../shared/theme/theme';
import { LAUNDRY_STATUSES, STATUS_LABELS, type LaundryOrder, type LaundryStatus } from '../../laundry/domain/models';
import { nextStatus } from '../../laundry/domain/rules';
import type { AdminStatusController, CardSave } from '../state/AdminStatusController';
import type { AdminQueueFilter } from '../domain/models';
import type { SyncConflict } from '../data/statusSync';
interface Props {
  controller: AdminStatusController;
  onOpenOrder?: (id: string) => void;
  // Queue only: opens the QR scanner used when a resident collects a finished bag.
  onScanPickup?: () => void;
  onSimulateLoadError?: () => void;
  onSimulateSubmitError?: () => void;
}
export function AdminStatusView({ controller, onOpenOrder, onScanPickup, onSimulateLoadError, onSimulateSubmitError }: Props) {
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  if (state.loadStatus === 'loading') return <View style={ui.card}>
    <ActivityIndicator accessibilityLabel="Sedang memuat antrean admin" color={theme.colors.primary} size="large" />
    <Text style={ui.subtitle}>Memuat data admin...</Text>
  </View>;
  if (state.loadStatus === 'error') return <View style={ui.card}>
    <Text style={ui.subtitle}>Data admin gagal dimuat</Text>
    <Text accessibilityRole="alert" style={ui.error}>{state.loadError}</Text>
    <Button title="Coba lagi" onPress={() => { void controller.load(); }} />
  </View>;
  const order = state.orders.find((entry) => entry.id === state.orderId);
  const submitting = state.submitStatus === 'submitting';
  const filtered = queueFor(state.orders, state.filter);
  const confirmingOrder = state.confirming && state.orders.find((entry) => entry.id === state.confirming!.orderId);
  return <>
    <Text style={ui.title}>{state.orderId ? 'Kelola status laundry' : 'Antrean laundry'}</Text>
    {(state.offline || state.pendingCount > 0) && <View style={ui.card} accessibilityLiveRegion="polite">
      <Text style={ui.subtitle}>{state.offline ? 'Tidak ada koneksi ke server' : 'Menunggu sinkronisasi'}</Text>
      {state.offline && <Text style={ui.body}>Menampilkan data terakhir yang tersimpan di perangkat.</Text>}
      {state.pendingCount > 0 && <Text style={ui.body}>
        {state.pendingCount} perubahan status belum terkirim. {state.syncing ? 'Sedang mengirim...' : 'Akan dikirim otomatis saat koneksi kembali.'}
      </Text>}
    </View>}
    {state.conflicts.length > 0 && <View style={ui.card}>
      <Text style={ui.subtitle}>Perubahan offline ditolak server</Text>
      {state.conflicts.map((conflict, index) => <Text key={`${conflict.orderId}-${index}`} accessibilityRole="alert" style={ui.error}>
        {conflictLine(conflict, state.orders)}
      </Text>)}
      <Text style={ui.muted}>Status di layar sudah mengikuti server. Periksa kartunya, lalu tandai lagi bila perlu.</Text>
      <Button title="Tutup pemberitahuan" variant="secondary" onPress={() => controller.dismissConflicts()} />
    </View>}
    {state.orderId ? !order ? <EmptyState title="Laundry tidak ditemukan" message="Kembali ke antrean dan pilih laundry yang tersedia." /> : <>
      <OrderDetails order={order} action={<StatusAction controller={controller} order={order} />} />
    </> : <>
      {onScanPickup && <View style={ui.card}>
        <Text style={ui.subtitle}>Penghuni datang mengambil cucian?</Text>
        <Text style={ui.muted}>Pindai QR di HP penghuni. Status langsung menjadi Sudah diambil setelah kodenya cocok.</Text>
        <Button title="Pindai QR pengambilan" onPress={onScanPickup} />
      </View>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow} contentContainerStyle={styles.chips}>
        {QUEUE_FILTERS.map((filter) => {
          const selected = state.filter === filter;
          const count = queueFor(state.orders, filter).length;
          return <Pressable key={filter} accessibilityRole="button" accessibilityLabel={`${filterLabel(filter)}, ${count} laundry`} accessibilityState={{ selected }}
            onPress={() => controller.setFilter(filter)} style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && { opacity: 0.7 }]}>
            <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>{filterLabel(filter)}</Text>
            <Text style={[styles.chipCount, selected && styles.chipLabelSelected]}>{count}</Text>
          </Pressable>;
        })}
      </ScrollView>
      <Text style={ui.muted}>{filtered.length} laundry {filterLabel(state.filter).toLowerCase()} · per tahap, terlama di atas</Text>
      {filtered.length === 0 && (state.filter === 'aktif'
        ? <EmptyState title="Tidak ada laundry aktif" message="Semua cucian sudah diambil. Pengajuan baru dari penghuni akan muncul di sini." />
        : <EmptyState title={`Tidak ada laundry ${filterLabel(state.filter).toLowerCase()}`} message="Pilih filter lain untuk melihat pengajuan." />)}
      <QueueFeedback state={state} />
      <CardList>{filtered.map((entry) => {
        const next = nextStatus(entry.status);
        const card = state.cards[entry.id];
        return <LaundryCard key={entry.id} order={entry} showResident onPress={() => onOpenOrder?.(entry.id)}
          action={(next || card) && <CardAction controller={controller} order={entry} card={card} next={next} />} />;
      })}</CardList>
    </>}
    {confirmingOrder && <ConfirmDialog visible {...confirmCopy(confirmingOrder, state.confirming!.target)}
      onConfirm={() => { void controller.confirmAdvance(); }} onCancel={() => controller.cancelAdvance()} />}
    <Button title="Muat ulang data admin" variant="secondary" disabled={controller.busy} onPress={() => { void controller.load(); }} />
    {__DEV__ && <View style={ui.card}>
      <Text style={ui.subtitle}>Uji kondisi layanan admin</Text>
      <Text style={ui.muted}>Simulasi satu kegagalan request berikutnya. Panel hanya tersedia pada development.</Text>
      {onSimulateLoadError && <Button title="Coba gagal muat admin" variant="secondary" disabled={submitting} onPress={onSimulateLoadError} />}
      {order && nextStatus(order.status) && onSimulateSubmitError && <Button title="Coba gagal simpan status" variant="secondary" disabled={submitting} onPress={onSimulateSubmitError} />}
    </View>}
  </>;
}

// The one move an admin can make: forward exactly one stage. Result and errors stay next to the button.
function StatusAction({ controller, order }: { controller: AdminStatusController; order: LaundryOrder }) {
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const next = nextStatus(order.status);
  const submitting = state.submitStatus === 'submitting';
  const saved = state.submitStatus === 'success' && <Text accessibilityLiveRegion="polite" style={[ui.body, !state.queued && { color: theme.colors.success }]}>{state.queued
    ? 'Status disimpan di perangkat karena tidak ada koneksi. Perubahan akan dikirim otomatis saat koneksi kembali.'
    : `Status ${STATUS_LABELS[order.status]} tersimpan. ${order.status === 'selesai' ? 'Pemberitahuan tersedia untuk penghuni.' : 'Data penghuni sudah diperbarui.'}`}</Text>;
  if (!next) return <View style={ui.card}>
    {saved}
    <Text style={ui.body}>Laundry sudah diambil. Tidak ada perubahan status berikutnya.</Text>
  </View>;
  return <View style={ui.card}>
    {saved}
    <Text style={ui.subtitle}>Tahap berikutnya: {STATUS_LABELS[next]}</Text>
    {next === 'selesai' && <Text style={ui.muted}>Penghuni akan diberi tahu cuciannya siap diambil.</Text>}
    {!!state.validationError && <Text accessibilityRole="alert" style={ui.error}>{state.validationError}</Text>}
    {!!state.submitError && <Text accessibilityRole="alert" style={ui.error}>{state.submitError}</Text>}
    {state.submitStatus === 'error'
      ? <Button title="Coba kirim lagi" loadingTitle="Menyimpan status..." onPress={() => { void controller.submit(); }} />
      : <Button title={`Tandai ${STATUS_LABELS[next]}`} loading={submitting} loadingTitle="Menyimpan status..."
        hint={`Mengubah status dari ${STATUS_LABELS[order.status]} ke ${STATUS_LABELS[next]}`} onPress={() => { void controller.requestAdvance(); }} />}
  </View>;
}

// A queue card's own save: Tandai, then a short undo window, then saving, or an error kept on the card for retry.
function CardAction({ controller, order, card, next }: { controller: AdminStatusController; order: LaundryOrder; card?: CardSave; next?: LaundryStatus | null }) {
  if (card?.phase === 'scheduled') return <View accessibilityLiveRegion="polite" style={styles.undoRow}>
    <Text style={[ui.body, styles.undoText]}>Ditandai {STATUS_LABELS[card.target]}. Dikirim sebentar lagi.</Text>
    <Button title="Urungkan" variant="ghost" hint={`Batalkan perubahan ke ${STATUS_LABELS[card.target]} sebelum dikirim`} onPress={() => controller.undo(order.id)} />
  </View>;
  const target = card?.target ?? next;
  if (!target) return null;
  return <>
    {card?.phase === 'error' && <Text accessibilityRole="alert" style={ui.error}>Belum tersimpan. {card.error}</Text>}
    <Button title={`${card?.phase === 'error' ? 'Coba lagi: ' : ''}Tandai ${STATUS_LABELS[target]}`} variant="secondary"
      loading={card?.phase === 'saving'} loadingTitle="Menyimpan status..."
      hint={`Mengubah status dari ${STATUS_LABELS[order.status]} ke ${STATUS_LABELS[target]}`}
      onPress={() => { void controller.requestAdvance(order.id); }} />
  </>;
}

// Filter chips: one scrollable row, outlined at rest, Detergent Blue outline + tint when selected.
const styles = StyleSheet.create({
  chipRow: { flexGrow: 0 },
  chips: { gap: theme.spacing.sm, alignItems: 'center' },
  chip: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.lg, borderRadius: theme.radius.sm,
    borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface },
  chipSelected: { borderColor: theme.colors.primary, backgroundColor: theme.colors.primarySoft },
  chipLabel: { fontSize: theme.fontSize.body, color: theme.colors.text },
  chipLabelSelected: { color: theme.colors.primary, fontWeight: '600' },
  undoRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingLeft: theme.spacing.md, borderRadius: theme.radius.sm, backgroundColor: theme.colors.primarySoft },
  undoText: { flex: 1 },
  chipCount: { fontSize: theme.fontSize.caption, fontWeight: '700', color: theme.colors.muted },
});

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

// Last queue change that went through. Cards move after a save, so the line names the room.
function QueueFeedback({ state }: { state: ReturnType<AdminStatusController['getSnapshot']> }) {
  const order = state.lastSaved && state.orders.find((entry) => entry.id === state.lastSaved!.orderId);
  if (!order) return null;
  const who = `Kamar ${order.roomNumber} · ${order.userName}`;
  return <Text accessibilityLiveRegion="polite" style={[ui.body, !state.lastSaved!.queued && { color: theme.colors.success }]}>{state.lastSaved!.queued
    ? `${who}: ${STATUS_LABELS[order.status]} disimpan di perangkat dan dikirim otomatis saat koneksi kembali.`
    : `${who}: status ${STATUS_LABELS[order.status]} tersimpan.`}</Text>;
}

function confirmCopy(order: LaundryOrder, target: LaundryStatus | null) {
  const who = `${order.userName} · Kamar ${order.roomNumber}`;
  const label = target ? STATUS_LABELS[target] : '';
  return {
    title: `Tandai ${label}?`,
    message: target === 'diambil'
      ? `Pastikan cucian ${who} sudah diserahkan. Status tidak bisa dikembalikan.`
      : `${who} akan diberi tahu cuciannya siap diambil. Status tidak bisa dikembalikan.`,
    confirmTitle: `Tandai ${label}`,
  };
}
