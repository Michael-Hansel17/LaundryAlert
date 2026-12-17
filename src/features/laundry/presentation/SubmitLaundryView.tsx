import { useSyncExternalStore, type ReactElement, type ReactNode } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Button, type IconName } from '../../../shared/components/Button';
import { Input } from '../../../shared/components/Input';
import { QuotaCard } from '../../../shared/components/QuotaCard';
import { theme, ui } from '../../../shared/theme/theme';
import type { LaundrySubmissionController } from '../state/LaundrySubmissionController';

export interface SubmitLaundryViewProps {
  controller: LaundrySubmissionController;
  onOpenOrder: (orderId: string) => void;
  onSimulateLoadError?: () => void;
  onSimulateSubmitError?: () => void;
  // Places the scrolling content and the send bar; the screen pins the bar to the bottom edge.
  renderFrame?: (content: ReactNode, footer: ReactNode) => ReactElement;
}

const QUICK_WEIGHTS = [1, 2, 3, 5];
const inline = (content: ReactNode, footer: ReactNode) => <>{content}{footer}</>;

// Presentation only: no quota rules, persistence or asynchronous requests here.
export function SubmitLaundryView({ controller, onOpenOrder, onSimulateLoadError, onSimulateSubmitError, renderFrame = inline }: SubmitLaundryViewProps) {
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  if (state.loadStatus === 'loading') return renderFrame(<View style={ui.card}>
    <ActivityIndicator size="large" color={theme.colors.primary} accessibilityLabel="Sedang memuat data laundry" />
    <Text style={ui.subtitle}>Memuat data laundry...</Text>
    <Text style={ui.muted}>Menyiapkan kuota dan pengajuan terbarumu.</Text>
  </View>, null);
  if (state.loadStatus === 'error' || !state.data) return renderFrame(<View style={ui.card}>
    <Text style={ui.subtitle}>Data laundry gagal dimuat</Text>
    <Text accessibilityRole="alert" style={ui.error}>{state.loadError}</Text>
    <Button title="Coba lagi" onPress={() => { void controller.load(); }} />
  </View>, null);
  const { quota } = state.data;
  const submitting = state.submitStatus === 'submitting';
  const success = state.submitStatus === 'success';
  const locked = submitting || success;
  const quotaEmpty = quota.remainingKg === 0;
  const picked = state.weight.trim().replace(',', '.');

  const content = <>
    <QuotaCard quota={quota} compact />
    {success && state.submittedOrder && <View style={[ui.card, styles.success]}>
      <View style={styles.successHead}>
        <MaterialCommunityIcons name="check-circle" size={22} color={theme.colors.success} />
        <Text accessibilityLiveRegion="polite" style={[ui.subtitle, { flex: 1, color: theme.colors.success }]}>Pengajuan berhasil dikirim</Text>
      </View>
      <Text style={ui.body}>Status awal Diterima. Kuota dan daftar laundry sudah diperbarui.</Text>
      <Button title="Lihat detail laundry" onPress={() => onOpenOrder(state.submittedOrder!.id)} />
      <Button title="Buat pengajuan lagi" variant="outline" onPress={() => controller.resetForm()} />
    </View>}
    <View style={[ui.card, styles.form]}>
      <Input label="Berat cucian" size="large" suffix="kg" placeholder="0" value={state.weight} keyboardType="decimal-pad"
        onChangeText={(value) => controller.setWeight(value)} onBlur={() => controller.validateWeight()} editable={!locked}
        error={state.validationError} hint="Perkiraan berat, boleh pakai koma. Contoh: 2,5"
        accessory={<View style={styles.chips}>
          {QUICK_WEIGHTS.map((kg) => {
            const selected = picked === String(kg);
            const disabled = locked || kg > quota.remainingKg;
            return <Pressable key={kg} accessibilityRole="button" accessibilityLabel={`Isi ${kg} kg`} accessibilityState={{ selected, disabled }} disabled={disabled}
              onPress={() => { controller.setWeight(String(kg)); controller.validateWeight(); }}
              style={({ pressed }) => [styles.chip, selected && styles.chipSelected, (pressed || disabled) && styles.dim]}>
              <Text style={[styles.chipText, selected && { color: theme.colors.primary }]}>{kg} kg</Text>
            </Pressable>;
          })}
        </View>} />
      <Input label="Catatan" optional value={state.notes} onChangeText={(value) => controller.setNotes(value)} multiline editable={!locked} placeholder="Contoh: jaket dicuci dengan hati-hati" />
      <View style={{ gap: theme.spacing.sm }}>
        <View>
          <Text style={styles.label}>Foto cucian<Text style={styles.optional}> (opsional)</Text></Text>
          <Text style={ui.muted}>Bukti kondisi pakaian saat diantar.</Text>
        </View>
        {state.photo && <Image source={{ uri: state.photo }} accessibilityLabel="Pratinjau foto cucian" style={styles.photo} resizeMode="cover" />}
        <View style={styles.photoRow}>
          <PhotoButton icon="camera-outline" title="Kamera" label={state.photo ? 'Ganti foto dengan kamera' : 'Ambil foto dengan kamera'} busy={state.photoBusy} disabled={locked} onPress={() => { void controller.attachPhoto('camera'); }} />
          <PhotoButton icon="image-outline" title="Galeri" label="Pilih foto dari galeri" disabled={state.photoBusy || locked} onPress={() => { void controller.attachPhoto('library'); }} />
        </View>
        {state.photo && <Button title="Hapus foto" icon="close" variant="ghost" disabled={locked} onPress={() => controller.removePhoto()} />}
        {state.photoMessage && <Text accessibilityRole={state.photoMessage.kind === 'error' ? 'alert' : undefined} accessibilityLiveRegion="polite" style={state.photoMessage.kind === 'error' ? ui.error : ui.muted}>{state.photoMessage.text}</Text>}
      </View>
    </View>
    <Text style={[ui.muted, styles.footnote]}>Tanggal antar dicatat otomatis saat kamu mengirim.</Text>
    {__DEV__ && onSimulateLoadError && onSimulateSubmitError && <View style={ui.card}>
      <Text style={ui.subtitle}>Uji kondisi layanan</Text>
      <Text style={ui.muted}>Panel demonstrasi tugas kuliah. Kegagalan hanya terjadi sekali; percobaan berikutnya kembali normal. Panel tidak tampil pada build produksi.</Text>
      <Button title="Coba gagal muat data" variant="secondary" disabled={submitting} onPress={onSimulateLoadError} />
      <Button title="Coba gagal kirim pengajuan" variant="secondary" disabled={locked} onPress={onSimulateSubmitError} />
      <Button title="Muat ulang data" variant="ghost" disabled={submitting} onPress={() => { void controller.load(); }} />
    </View>}
  </>;

  const footer = <>
    {quotaEmpty && <Text style={ui.error}>Kuota bulan ini sudah habis. Pengajuan baru tersedia pada bulan berikutnya.</Text>}
    {state.submitError && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={ui.error}>{state.submitError}</Text>}
    {state.submitError
      ? <Button title="Coba kirim lagi" loading={submitting} loadingTitle="Mengirim pengajuan..." onPress={() => { void controller.submit(); }} />
      : <Button title={success ? 'Pengajuan terkirim' : 'Kirim pengajuan'} loading={submitting} loadingTitle="Mengirim pengajuan..." onPress={() => { void controller.submit(); }}
        disabled={success || quotaEmpty || !state.weight.trim() || !!state.validationError} />}
  </>;

  return renderFrame(content, footer);
}

function PhotoButton({ icon, title, label, onPress, disabled, busy }: { icon: IconName; title: string; label: string; onPress: () => void; disabled?: boolean; busy?: boolean }) {
  const blocked = disabled || busy;
  return <Pressable accessibilityRole="button" accessibilityLabel={busy ? 'Membuka kamera...' : label} accessibilityState={{ disabled: !!blocked, busy: !!busy }} disabled={blocked} onPress={onPress}
    style={({ pressed }) => [styles.photoButton, (pressed || blocked) && styles.dim]}>
    {busy ? <ActivityIndicator color={theme.colors.primary} /> : <MaterialCommunityIcons name={icon} size={20} color={theme.colors.primary} />}
    <Text style={styles.photoButtonText}>{title}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  form: { gap: theme.spacing.xl, paddingTop: theme.spacing.xl },
  success: { borderColor: theme.colors.successLine },
  successHead: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  chips: { flexDirection: 'row', gap: theme.spacing.sm },
  chip: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 999, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface },
  chipSelected: { borderColor: theme.colors.primary, backgroundColor: theme.colors.primarySoft },
  chipText: { fontSize: 15, fontWeight: '600', color: theme.colors.text },
  label: { fontSize: theme.fontSize.body, fontWeight: '600', color: theme.colors.text, lineHeight: 24 },
  optional: { fontWeight: '400', color: theme.colors.muted },
  photo: { width: '100%', height: 180, borderRadius: theme.radius.sm },
  photoRow: { flexDirection: 'row', gap: theme.spacing.sm },
  photoButton: { flex: 1, minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm,
    borderRadius: theme.radius.sm, borderWidth: 1, borderStyle: 'dashed', borderColor: theme.colors.primaryLine, backgroundColor: theme.colors.primaryTint },
  photoButtonText: { fontSize: theme.fontSize.body, fontWeight: '600', color: theme.colors.primary },
  footnote: { paddingHorizontal: theme.spacing.lg },
  dim: { opacity: 0.55 },
});
