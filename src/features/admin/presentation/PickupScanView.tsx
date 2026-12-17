import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Button } from '../../../shared/components/Button';
import { theme, ui } from '../../../shared/theme/theme';
import { formatKg } from '../../../shared/utils/format';
import type { LaundryOrder } from '../../laundry/domain/models';
import { PICKUP_CODE_LENGTH, parsePickupInput } from '../../laundry/domain/pickup';

type ErrorKind = 'invalid' | 'unknown' | 'failed';
type Phase =
  | { name: 'ready' }
  | { name: 'checking' }
  | { name: 'done'; order: LaundryOrder }
  | { name: 'error'; kind: ErrorKind; message: string };
type Mode = 'scan' | 'type';

interface Props {
  // Server check: moves the finished order with this code to `diambil`.
  confirm: (code: string) => Promise<LaundryOrder>;
  // Camera preview inside the dark panel; gets the handler while a scan is welcome and null while one is checked or shown.
  renderScanner: (onScan: ((text: string) => void) | null) => ReactNode;
  // Back to the admin queue ("Kembali ke antrean", "Cari di antrean").
  onDone?: () => void;
}

const message = (e: unknown) => e instanceof Error ? e.message : 'Pengambilan belum tercatat. Silakan coba lagi.';
// A code the server does not know (404) gets the "not recognised" help; anything else (no connection, server error) shows its message.
const kindOf = (e: unknown): ErrorKind => {
  const status = (e as { status?: number } | null)?.status;
  return status === 404 || /tidak dikenali/i.test(message(e)) ? 'unknown' : 'failed';
};

const ERROR_COPY: Record<ErrorKind, { title: string; body?: string; tips: string[] }> = {
  unknown: {
    title: 'Kode tidak dikenali',
    body: 'QR ini tidak cocok dengan pesanan aktif, atau cucian sudah diambil sebelumnya.',
    tips: ['Minta penghuni memuat ulang QR di HP-nya', 'Cek pesanan di antrean, mungkin sudah diambil'],
  },
  invalid: {
    title: 'Bukan QR pengambilan',
    body: 'QR ini bukan dari aplikasi LaundryAlert.',
    tips: ['Minta penghuni membuka detail laundry yang berstatus Selesai', 'Arahkan kamera ke QR di layar HP penghuni, bukan QR lain'],
  },
  failed: {
    title: 'Pengambilan belum tercatat',
    tips: ['Periksa koneksi HP ini ke server', 'Coba pindai lagi beberapa saat lagi'],
  },
};

/**
 * Hand-over at the counter. Two ways in (scan the resident's QR, or type the 6-character code under it);
 * the server checks the code and the result opens as a bottom sheet over the scanner.
 */
export function PickupScanView({ confirm, renderScanner, onDone }: Props) {
  const [mode, setMode] = useState<Mode>('scan');
  const [phase, setPhase] = useState<Phase>({ name: 'ready' });
  const [typed, setTyped] = useState('');
  // The camera reports the same QR many times a second: lock before the first await.
  const busy = useRef(false);
  const { height } = useWindowDimensions();
  const panelHeight = Math.max(360, Math.min(640, height - 250));

  const submit = async (text: string) => {
    if (busy.current) return;
    busy.current = true;
    const code = parsePickupInput(text);
    if (!code) { setPhase({ name: 'error', kind: 'invalid', message: '' }); return; }
    setPhase({ name: 'checking' });
    try {
      const order = await confirm(code);
      setTyped('');
      setPhase({ name: 'done', order });
    } catch (e) {
      setPhase({ name: 'error', kind: kindOf(e), message: message(e) });
    }
  };
  const reset = (next: Mode = mode) => { busy.current = false; setPhase({ name: 'ready' }); setMode(next); };
  const checking = phase.name === 'checking';
  const complete = typed.length === PICKUP_CODE_LENGTH;

  return <>
    <View accessibilityRole="tablist" style={styles.segments}>
      <Segment icon="qrcode" label="Pindai QR" selected={mode === 'scan'} onPress={() => setMode('scan')} />
      <Segment icon="keyboard-outline" label="Ketik kode" selected={mode === 'type'} onPress={() => setMode('type')} />
    </View>

    {mode === 'scan' ? <>
      <View style={[styles.panel, { height: panelHeight }]}>
        {renderScanner(phase.name === 'ready' ? (text) => { void submit(text); } : null)}
      </View>
      <Text style={styles.footnote}>Status otomatis menjadi <Text style={styles.strong}>Sudah diambil</Text> setelah kode dicek.</Text>
    </> : <>
      <View style={ui.card}>
        <View style={ui.row}>
          <Text style={styles.label}>Kode pengambilan</Text>
          <Text style={ui.muted}>{typed.length}/{PICKUP_CODE_LENGTH}</Text>
        </View>
        <TextInput accessibilityLabel="Kode pengambilan" accessibilityHint="6 huruf atau angka di bawah QR di HP penghuni"
          value={typed} onChangeText={(text) => setTyped(text.replace(/[^0-9a-z]/gi, '').toUpperCase().slice(0, PICKUP_CODE_LENGTH))}
          placeholder="K7Q4M2" placeholderTextColor="#8A94A6" autoCapitalize="characters" autoCorrect={false} spellCheck={false}
          maxLength={PICKUP_CODE_LENGTH} returnKeyType="done" editable={!checking} maxFontSizeMultiplier={1.4}
          onSubmitEditing={() => { if (complete) void submit(typed); }} style={styles.codeInput} />
        <Text style={ui.muted}>6 huruf/angka di bawah QR di HP penghuni.</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={checking ? 'Memeriksa kode...' : 'Konfirmasi pengambilan'}
          accessibilityState={{ disabled: !complete || checking, busy: checking }} disabled={!complete || checking}
          onPress={() => { void submit(typed); }}
          style={({ pressed }) => [styles.confirm, complete ? styles.confirmReady : styles.confirmOff, pressed && { opacity: 0.55 }]}>
          {checking && <ActivityIndicator color={theme.colors.surface} />}
          <Text maxFontSizeMultiplier={1.6} style={[styles.confirmLabel, !complete && { color: theme.colors.muted }]}>
            {checking ? 'Memeriksa kode...' : 'Konfirmasi pengambilan'}
          </Text>
        </Pressable>
      </View>
      {onDone && <Text style={styles.footnote}>
        Penghuni tidak bisa membuka QR? <Text accessibilityRole="link" onPress={onDone} style={styles.link}>Cari di antrean</Text>
      </Text>}
    </>}

    <Sheet visible={phase.name === 'done' || phase.name === 'error'} onClose={() => reset()}>
      {phase.name === 'done' && <>
        <SheetHeader tone="success" icon="check" title="Cucian diserahkan" subtitle="Status diubah ke Sudah diambil" />
        <View style={styles.table}>
          <Row label="Kamar" value={phase.order.roomNumber} />
          <Row label="Penghuni" value={phase.order.userName} />
          <Row label="No. pesanan" value={phase.order.id} />
          <Row label="Berat" value={formatKg(phase.order.estimatedWeightKg)} last />
        </View>
        <Button title="Pindai berikutnya" onPress={() => reset('scan')} />
        {onDone && <Button title="Kembali ke antrean" variant="ghost" onPress={() => { reset(); onDone(); }} />}
      </>}
      {phase.name === 'error' && <>
        <SheetHeader tone="danger" icon="alert-circle-outline" title={ERROR_COPY[phase.kind].title}
          subtitle={ERROR_COPY[phase.kind].body ?? phase.message} />
        <View style={styles.tips}>
          <Text style={styles.tipsTitle}>Coba ini</Text>
          {ERROR_COPY[phase.kind].tips.map((tip) => <View key={tip} style={styles.tipRow}>
            <Text style={styles.tipText}>{'•'}</Text><Text style={[styles.tipText, { flex: 1 }]}>{tip}</Text>
          </View>)}
        </View>
        <Button title={mode === 'scan' ? 'Pindai lagi' : 'Coba lagi'} onPress={() => reset()} />
        <Button title={mode === 'scan' ? 'Ketik kode manual' : 'Pindai QR'} variant="ghost" onPress={() => reset(mode === 'scan' ? 'type' : 'scan')} />
      </>}
    </Sheet>
  </>;
}

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

function Segment({ icon, label, selected, onPress }: { icon: IconName; label: string; selected: boolean; onPress: () => void }) {
  const color = selected ? theme.colors.text : theme.colors.muted;
  return <Pressable accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress}
    style={({ pressed }) => [styles.segment, selected && styles.segmentSelected, pressed && { opacity: 0.7 }]}>
    <MaterialCommunityIcons name={icon} size={22} color={color} />
    <Text maxFontSizeMultiplier={1.4} style={[styles.segmentLabel, { color }, selected && { fontWeight: '700' }]}>{label}</Text>
  </Pressable>;
}

// Result layer over the scanner: scrim, then a sheet anchored to the bottom. Back gesture and scrim tap close it.
function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  return <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
    <View style={styles.sheetBackdrop}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Tutup" onPress={onClose} />
      <View accessibilityViewIsModal style={styles.sheet}>
        <View style={styles.handle} />
        {children}
      </View>
    </View>
  </Modal>;
}

function SheetHeader({ tone, icon, title, subtitle }: { tone: 'success' | 'danger'; icon: IconName; title: string; subtitle: string }) {
  const success = tone === 'success';
  return <View accessibilityLiveRegion="polite" style={styles.sheetHeader}>
    <View style={[styles.badge, { backgroundColor: success ? SUCCESS_SOFT : theme.colors.dangerSoft }]}>
      <MaterialCommunityIcons name={icon} size={30} color={success ? theme.colors.success : theme.colors.danger} />
    </View>
    <View style={{ flex: 1, gap: theme.spacing.xs }}>
      <Text accessibilityRole={success ? 'header' : 'alert'} style={styles.sheetTitle}>{title}</Text>
      <Text style={[ui.body, { color: success ? theme.colors.success : theme.colors.muted }]}>{subtitle}</Text>
    </View>
  </View>;
}

function Row({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return <View style={[styles.tableRow, !last && styles.tableDivider]}>
    <Text style={[ui.body, { color: theme.colors.muted }]}>{label}</Text>
    <Text style={[ui.body, styles.tableValue]} numberOfLines={1}>{value}</Text>
  </View>;
}

// status-selesai-bg in DESIGN.md: the soft green behind the success mark.
const SUCCESS_SOFT = '#E0F5EA';

const styles = StyleSheet.create({
  segments: { flexDirection: 'row', padding: theme.spacing.xs, gap: theme.spacing.xs, borderRadius: theme.radius.md, backgroundColor: '#E9ECF2' },
  segment: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm, borderRadius: theme.radius.sm },
  segmentSelected: { backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border },
  segmentLabel: { fontSize: theme.fontSize.body },
  panel: { borderRadius: theme.radius.lg, overflow: 'hidden', backgroundColor: '#14171C' },
  footnote: { fontSize: theme.fontSize.body - 1, lineHeight: 22, color: theme.colors.muted, textAlign: 'center' },
  strong: { fontWeight: '700', color: theme.colors.text },
  link: { color: theme.colors.primary, fontWeight: '700', textDecorationLine: 'underline' },
  label: { fontSize: theme.fontSize.body, fontWeight: '700', color: theme.colors.text },
  codeInput: { minHeight: 64, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.md, backgroundColor: theme.colors.surface,
    textAlign: 'center', fontSize: 30, fontWeight: '700', letterSpacing: 8, color: theme.colors.text, paddingHorizontal: theme.spacing.md },
  confirm: { minHeight: 52, borderRadius: theme.radius.sm, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.lg },
  confirmReady: { backgroundColor: theme.colors.primary },
  confirmOff: { backgroundColor: '#E5E8EE' },
  confirmLabel: { fontSize: theme.fontSize.body, fontWeight: '700', color: theme.colors.surface },
  sheetBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: theme.colors.scrim },
  sheet: { backgroundColor: theme.colors.surface, borderTopLeftRadius: theme.radius.lg, borderTopRightRadius: theme.radius.lg,
    paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.md, paddingBottom: theme.spacing.xxl, gap: theme.spacing.lg, width: '100%', maxWidth: 560, alignSelf: 'center' },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: theme.colors.border },
  sheetHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.lg },
  badge: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  sheetTitle: { fontSize: 22, fontWeight: '700', color: theme.colors.text },
  table: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.md },
  tableRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.md },
  tableDivider: { borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  tableValue: { fontWeight: '700', flexShrink: 1, textAlign: 'right' },
  tips: { backgroundColor: theme.colors.background, borderRadius: theme.radius.md, padding: theme.spacing.lg, gap: theme.spacing.xs },
  tipsTitle: { fontSize: theme.fontSize.body, fontWeight: '700', color: theme.colors.text, marginBottom: theme.spacing.xs },
  tipRow: { flexDirection: 'row', gap: theme.spacing.sm },
  tipText: { fontSize: theme.fontSize.body, lineHeight: 23, color: theme.colors.muted },
});
