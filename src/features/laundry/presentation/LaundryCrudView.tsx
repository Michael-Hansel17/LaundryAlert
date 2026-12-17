import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { LaundryOrder } from '../domain/models';
import { BottomSheet, SheetCancel } from '../../../shared/components/BottomSheet';
import { Button } from '../../../shared/components/Button';
import { Input } from '../../../shared/components/Input';
import { theme, ui } from '../../../shared/theme/theme';
import { formatKg } from '../../../shared/utils/format';

interface Props {
  order: LaundryOrder;
  onSave: (weight: string, notes: string) => Promise<unknown>;
  onDelete: () => Promise<void>;
}

type Sheet = 'edit' | 'delete' | null;

/** While the bag is still Diterima the resident may change or withdraw it; each opens its own bottom sheet. */
export function LaundryCrudView({ order, onSave, onDelete }: Props) {
  const [sheet, setSheet] = useState<Sheet>(null);
  const [weight, setWeight] = useState(String(order.estimatedWeightKg));
  const [notes, setNotes] = useState(order.notes);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const locked = useRef(false);
  async function run(action: () => Promise<unknown>, success: string) {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError(null); setMessage(null);
    try { await action(); setSheet(null); setMessage(success); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Data belum tersimpan. Silakan coba lagi.'); }
    finally { locked.current = false; setBusy(false); }
  }
  function open(next: Exclude<Sheet, null>) {
    if (next === 'edit') { setWeight(String(order.estimatedWeightKg).replace('.', ',')); setNotes(order.notes); }
    setMessage(null); setError(null); setSheet(next);
  }
  function close() { if (!busy) { setSheet(null); setError(null); } }
  if (order.status !== 'diterima') return null;
  return <>
    <View style={[ui.card, styles.card]}>
      <Text style={styles.text}>Menunggu diproses petugas. Sampai saat itu kamu masih bisa mengubah atau menghapus pengajuan ini.</Text>
      <View style={styles.actions}>
        <View style={{ flex: 1 }}><Button title="Ubah" label="Ubah pengajuan" icon="pencil-outline" variant="outline" disabled={busy} onPress={() => open('edit')} /></View>
        <View style={{ flex: 1 }}><Button title="Hapus" label="Hapus pengajuan" icon="trash-can-outline" variant="dangerOutline" disabled={busy} onPress={() => open('delete')} /></View>
      </View>
      {!!message && <View accessibilityLiveRegion="polite" style={styles.saved}>
        <MaterialCommunityIcons name="check-circle-outline" size={18} color={theme.colors.success} />
        <Text style={styles.savedText}>{message}</Text>
      </View>}
    </View>

    <BottomSheet visible={sheet === 'edit'} onClose={close} dismissible={!busy}>
      <Text accessibilityRole="header" style={styles.sheetTitle}>Ubah pengajuan</Text>
      <Input label="Berat cucian" suffix="kg" value={weight} onChangeText={setWeight} keyboardType="decimal-pad" editable={!busy} />
      <Input label="Catatan" optional value={notes} onChangeText={setNotes} multiline editable={!busy} placeholder="Contoh: jaket dicuci dengan hati-hati" />
      {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
      <View style={{ gap: theme.spacing.xs }}>
        <Button title="Simpan perubahan" loading={busy} loadingTitle="Menyimpan perubahan..." onPress={() => { void run(() => onSave(weight, notes), 'Perubahan tersimpan.'); }} />
        <SheetCancel onPress={close} disabled={busy} />
      </View>
    </BottomSheet>

    <BottomSheet visible={sheet === 'delete'} onClose={close} dismissible={!busy}>
      <View style={styles.confirm}>
        <View style={styles.dangerTile}><MaterialCommunityIcons name="trash-can-outline" size={22} color={theme.colors.danger} /></View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text accessibilityRole="header" style={styles.confirmTitle}>Hapus pengajuan ini?</Text>
          <Text style={styles.confirmText}>Kuota {formatKg(order.estimatedWeightKg)} dikembalikan ke sisa kuotamu. Tindakan ini tidak bisa dibatalkan.</Text>
        </View>
      </View>
      {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
      <View style={{ gap: theme.spacing.xs }}>
        <Button title="Ya, hapus pengajuan" variant="danger" loading={busy} loadingTitle="Menghapus pengajuan..." onPress={() => { void run(onDelete, 'Pengajuan dihapus.'); }} />
        <SheetCancel onPress={close} disabled={busy} />
      </View>
    </BottomSheet>
  </>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: theme.colors.primaryTint, borderColor: theme.colors.primarySoft },
  text: { fontSize: 15, lineHeight: 22, color: theme.colors.primary },
  actions: { flexDirection: 'row', gap: theme.spacing.sm },
  saved: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  savedText: { flex: 1, fontSize: 15, color: theme.colors.success },
  sheetTitle: { fontSize: 22, fontWeight: '700', color: theme.colors.text },
  confirm: { flexDirection: 'row', gap: theme.spacing.md, alignItems: 'flex-start' },
  dangerTile: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.dangerSoft },
  confirmTitle: { fontSize: theme.fontSize.subtitle, fontWeight: '700', color: theme.colors.text },
  confirmText: { fontSize: 15, lineHeight: 22, color: theme.colors.muted },
});
