import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AdminStackParams } from '../../../navigation/types';
import { Button } from '../../../shared/components/Button';
import { Screen } from '../../../shared/components/Screen';
import { logger } from '../../../shared/services/logger';
import { theme, ui } from '../../../shared/theme/theme';
import { useAdminStatus } from '../hooks/useAdminStatus';
import { PickupScanView } from './PickupScanView';

export function PickupScanScreen({ navigation }: NativeStackScreenProps<AdminStackParams, 'PickupScan'>) {
  const { repository } = useAdminStatus();
  return <Screen><PickupScanView
    confirm={(code) => repository.confirmPickup(code, new AbortController().signal)}
    renderScanner={(onScan) => <PickupCamera onScan={onScan} />}
    onDone={() => navigation.goBack()} /></Screen>;
}

// Back camera reading QR codes only. Every permission outcome leaves the manual code entry below usable.
function PickupCamera({ onScan }: { onScan: ((text: string) => void) | null }) {
  const [permission, request] = useCameraPermissions();
  const [failed, setFailed] = useState<string | null>(null);
  if (!permission) return <View style={[ui.card, styles.placeholder]}><Text style={ui.muted}>Menyiapkan kamera...</Text></View>;
  if (!permission.granted) return <View style={ui.card}>
    <Text style={ui.subtitle}>Izinkan kamera untuk memindai QR</Text>
    {permission.canAskAgain
      ? <Text style={ui.muted}>Kamera hanya dipakai untuk membaca QR pengambilan. Tidak ada foto yang disimpan.</Text>
      : <Text accessibilityRole="alert" style={ui.error}>Izin kamera diblokir. Aktifkan di pengaturan perangkat, atau masukkan kode secara manual di bawah.</Text>}
    {permission.canAskAgain && <Button title="Izinkan kamera" onPress={() => {
      void request().then((result) => logger.info('permission', 'Izin kamera untuk pindai QR', { granted: result.granted }));
    }} />}
  </View>;
  if (failed) return <View style={ui.card}><Text accessibilityRole="alert" style={ui.error}>Kamera tidak dapat dibuka: {failed}. Masukkan kode secara manual di bawah.</Text></View>;
  return <View style={styles.frame} accessibilityLabel="Pratinjau kamera untuk memindai QR pengambilan">
    <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
      onBarcodeScanned={onScan ? (result) => onScan(result.data) : undefined}
      onMountError={(event) => { logger.warn('camera', 'Kamera gagal dibuka', { message: event.message }); setFailed(event.message); }} />
    <View pointerEvents="none" style={styles.target} />
    {!onScan && <View pointerEvents="none" style={styles.paused}><Text style={styles.pausedText}>Pemindaian dijeda</Text></View>}
  </View>;
}

const styles = StyleSheet.create({
  placeholder: { height: 280, alignItems: 'center', justifyContent: 'center' },
  frame: { height: 300, borderRadius: theme.radius.md, overflow: 'hidden', backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center' },
  target: { width: 200, height: 200, borderWidth: 3, borderColor: '#FFFFFF', borderRadius: theme.radius.md },
  paused: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  pausedText: { color: '#FFFFFF', fontSize: theme.fontSize.body, fontWeight: '600' },
});
