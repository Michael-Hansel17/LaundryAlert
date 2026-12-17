import { useRef, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Button } from '../../../shared/components/Button';
import { Input } from '../../../shared/components/Input';
import { theme, ui } from '../../../shared/theme/theme';
import { formatKg } from '../../../shared/utils/format';
import type { LaundryOrder } from '../../laundry/domain/models';
import { PICKUP_CODE_LENGTH, parsePickupInput } from '../../laundry/domain/pickup';

type Phase =
  | { name: 'ready' }
  | { name: 'checking' }
  | { name: 'done'; order: LaundryOrder }
  | { name: 'error'; message: string };

interface Props {
  // Server check: moves the finished order with this code to `diambil`.
  confirm: (code: string) => Promise<LaundryOrder>;
  // Camera preview; gets the handler while a scan is welcome and null while one is being checked or shown.
  renderScanner: (onScan: ((text: string) => void) | null) => ReactNode;
  onDone?: () => void;
}

const message = (e: unknown) => e instanceof Error ? e.message : 'Pengambilan belum tercatat. Silakan coba lagi.';

/**
 * Hand-over at the counter: scan the resident's QR (or type the code they read out), the server checks it,
 * and the bag is marked Sudah diambil. One code at a time; a result stays until staff move on.
 */
export function PickupScanView({ confirm, renderScanner, onDone }: Props) {
  const [phase, setPhase] = useState<Phase>({ name: 'ready' });
  const [typed, setTyped] = useState('');
  // The camera reports the same QR many times a second: lock before the first await.
  const busy = useRef(false);

  const submit = async (text: string) => {
    if (busy.current) return;
    const code = parsePickupInput(text);
    if (!code) { setPhase({ name: 'error', message: 'Ini bukan kode pengambilan LaundryAlert. Minta penghuni membuka QR di detail laundry yang berstatus Selesai.' }); busy.current = true; return; }
    busy.current = true;
    setPhase({ name: 'checking' });
    try {
      const order = await confirm(code);
      setTyped('');
      setPhase({ name: 'done', order });
    } catch (e) {
      setPhase({ name: 'error', message: message(e) });
    }
  };
  const again = () => { busy.current = false; setPhase({ name: 'ready' }); };

  return <>
    <Text style={ui.title}>Serah terima cucian</Text>
    <Text style={ui.muted}>Arahkan kamera ke QR di HP penghuni. Status berubah menjadi Sudah diambil setelah kodenya dicek server.</Text>
    {renderScanner(phase.name === 'ready' ? (text) => { void submit(text); } : null)}

    {phase.name === 'checking' && <View style={ui.card} accessibilityLiveRegion="polite">
      <Text style={ui.subtitle}>Memeriksa kode...</Text>
    </View>}
    {phase.name === 'done' && <View style={[ui.card, { borderColor: theme.colors.success }]} accessibilityLiveRegion="polite">
      <Text style={[ui.subtitle, { color: theme.colors.success }]}>Cucian diserahkan</Text>
      <Text style={ui.body}>Kamar {phase.order.roomNumber} · {phase.order.userName}</Text>
      <Text style={ui.muted}>{formatKg(phase.order.estimatedWeightKg)} · {phase.order.id} · status Sudah diambil</Text>
      <Button title="Pindai berikutnya" onPress={again} />
      {onDone && <Button title="Kembali ke antrean" variant="ghost" onPress={onDone} />}
    </View>}
    {phase.name === 'error' && <View style={ui.card}>
      <Text accessibilityRole="alert" style={ui.error}>{phase.message}</Text>
      <Button title="Pindai lagi" onPress={again} />
    </View>}

    <View style={ui.card}>
      <Text style={ui.subtitle}>Masukkan kode manual</Text>
      <Input label="Kode pengambilan" hint={`${PICKUP_CODE_LENGTH} huruf/angka di bawah QR penghuni, misalnya K7Q 4M2`}
        value={typed} onChangeText={setTyped} autoCapitalize="characters" autoCorrect={false} maxLength={PICKUP_CODE_LENGTH + 2}
        returnKeyType="done" onSubmitEditing={() => { if (phase.name === 'ready') void submit(typed); }} />
      <Button title="Konfirmasi pengambilan" loading={phase.name === 'checking'} loadingTitle="Memeriksa kode..."
        disabled={phase.name !== 'ready' || typed.trim() === ''} onPress={() => { void submit(typed); }} />
    </View>
  </>;
}
