import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import QRCode from 'qrcode';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StatusNote } from '../../../shared/components/OrderDetails';
import { theme, ui } from '../../../shared/theme/theme';
import type { LaundryOrder } from '../domain/models';
import { formatPickupCode, pickupPayload } from '../domain/pickup';

const CELL = 7;
const QUIET = 4; // modules of white border scanners need around the code

/**
 * QR drawn with plain Views (no native module), so it renders the same in Expo Go, an APK, the web and tests.
 * Each row is split into runs of dark modules, which keeps a 25x25 code to a few hundred Views.
 */
export function QrCode({ value, label }: { value: string; label: string }) {
  const rows = useMemo(() => {
    const { modules } = QRCode.create(value, { errorCorrectionLevel: 'M' });
    const result: { start: number; length: number }[][] = [];
    for (let row = 0; row < modules.size; row += 1) {
      const runs: { start: number; length: number }[] = [];
      for (let col = 0; col < modules.size; col += 1) {
        if (!modules.get(row, col)) continue;
        const last = runs[runs.length - 1];
        if (last && last.start + last.length === col) last.length += 1; else runs.push({ start: col, length: 1 });
      }
      result.push(runs);
    }
    return result;
  }, [value]);
  const side = (rows.length + QUIET * 2) * CELL;
  return <View accessible accessibilityRole="image" accessibilityLabel={label} style={[styles.qr, { width: side, height: side, padding: QUIET * CELL }]}>
    {rows.map((runs, row) => <View key={row} style={styles.qrRow}>
      {runs.map((run) => <View key={run.start} style={[styles.dark, { left: run.start * CELL, width: run.length * CELL }]} />)}
    </View>)}
  </View>;
}

// Shown to the resident while the bag waits at the counter: staff scan it (or type the code) to hand the bag over.
export function PickupQrCard({ order }: { order: LaundryOrder }) {
  // While the bag is being washed, say where the QR will appear so the resident knows what to expect at the counter.
  if (order.status === 'diproses') return <StatusNote icon="washing-machine" tone="caution" title="Sedang diproses">
    QR pengambilan muncul di sini begitu cucian selesai. Pengajuan ini sudah tidak bisa diubah.
  </StatusNote>;
  if (order.status !== 'selesai' || !order.pickupCode) return null;
  return <View style={[ui.card, styles.card]}>
    <View style={styles.head}>
      <Text accessibilityRole="header" style={styles.title}>Cucian siap diambil</Text>
      <Text style={styles.lead}>Tunjukkan QR ini ke petugas.</Text>
    </View>
    <QrCode value={pickupPayload(order.pickupCode)} label={`Kode QR pengambilan laundry ${order.id}`} />
    <View style={styles.head}>
      <Text style={styles.lead}>Kode manual</Text>
      <Text selectable accessibilityLabel={`Kode pengambilan ${order.pickupCode.split('').join(' ')}`} style={styles.code}>{formatPickupCode(order.pickupCode)}</Text>
    </View>
    <View style={styles.warning}>
      <MaterialCommunityIcons name="lock-outline" size={18} color={theme.colors.success} style={{ marginTop: 1 }} />
      <Text style={styles.warningText}>Jangan bagikan kode ini. Siapa pun yang memegangnya bisa mengambil cucianmu.</Text>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: theme.colors.successSoft, borderColor: theme.colors.successLine, alignItems: 'center', gap: theme.spacing.lg, paddingVertical: theme.spacing.xl },
  head: { alignItems: 'center', gap: 2 },
  title: { fontSize: theme.fontSize.subtitle, fontWeight: '700', color: theme.colors.success, textAlign: 'center' },
  lead: { fontSize: 15, color: theme.colors.success, textAlign: 'center' },
  qr: { backgroundColor: '#FFFFFF', borderRadius: theme.radius.md },
  qrRow: { height: CELL },
  dark: { position: 'absolute', top: 0, height: CELL, backgroundColor: '#000000' },
  code: { fontSize: theme.fontSize.display - 2, fontWeight: '700', letterSpacing: 4, textAlign: 'center', color: theme.colors.text, fontVariant: ['tabular-nums'] },
  warning: { flexDirection: 'row', gap: theme.spacing.sm, alignSelf: 'stretch' },
  warningText: { flex: 1, fontSize: theme.fontSize.caption + 1, lineHeight: 20, color: theme.colors.success },
});
