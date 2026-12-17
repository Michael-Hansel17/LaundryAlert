import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import QRCode from 'qrcode';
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
  // Before Selesai, say where the QR will appear so the resident knows what to expect at the counter.
  if (order.status === 'diterima' || order.status === 'diproses') return <View style={ui.card}>
    <Text style={ui.subtitle}>QR pengambilan</Text>
    <Text style={ui.muted}>QR untuk mengambil cucian akan muncul di sini begitu status menjadi Selesai. Tunjukkan QR itu ke petugas saat mengambil.</Text>
  </View>;
  if (order.status !== 'selesai' || !order.pickupCode) return null;
  return <View style={[ui.card, styles.card]}>
    <Text style={[ui.subtitle, { color: theme.colors.success }]}>Cucian siap diambil</Text>
    <Text style={ui.body}>Tunjukkan QR ini ke petugas saat mengambil cucian.</Text>
    <View style={styles.center}>
      <QrCode value={pickupPayload(order.pickupCode)} label={`Kode QR pengambilan laundry ${order.id}`} />
    </View>
    <Text style={ui.muted}>Kamera petugas tidak bisa memindai? Sebutkan kodenya:</Text>
    <Text selectable accessibilityLabel={`Kode pengambilan ${order.pickupCode.split('').join(' ')}`} style={styles.code}>{formatPickupCode(order.pickupCode)}</Text>
    <Text style={ui.muted}>Jangan bagikan kode ini ke orang lain. Siapa pun yang memegangnya dapat mengambil cucianmu.</Text>
  </View>;
}

const styles = StyleSheet.create({
  card: { borderColor: theme.colors.success },
  center: { alignItems: 'center' },
  qr: { backgroundColor: '#FFFFFF', borderRadius: theme.radius.sm },
  qrRow: { height: CELL },
  dark: { position: 'absolute', top: 0, height: CELL, backgroundColor: '#000000' },
  code: { fontSize: theme.fontSize.display, fontWeight: '700', letterSpacing: 4, textAlign: 'center', color: theme.colors.text, fontVariant: ['tabular-nums'] },
});
