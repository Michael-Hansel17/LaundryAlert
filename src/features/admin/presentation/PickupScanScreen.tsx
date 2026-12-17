import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AdminStackParams } from '../../../navigation/types';
import { Button } from '../../../shared/components/Button';
import { Screen } from '../../../shared/components/Screen';
import { logger } from '../../../shared/services/logger';
import { theme } from '../../../shared/theme/theme';
import { useAdminStatus } from '../hooks/useAdminStatus';
import { PickupScanView } from './PickupScanView';

export function PickupScanScreen({ navigation }: NativeStackScreenProps<AdminStackParams, 'PickupScan'>) {
  const { repository } = useAdminStatus();
  return <Screen><PickupScanView
    confirm={(code) => repository.confirmPickup(code, new AbortController().signal)}
    renderScanner={(onScan) => <PickupCamera onScan={onScan} />}
    onDone={() => navigation.goBack()} /></Screen>;
}

// Back camera reading QR codes only, drawn inside the dark panel. Every permission outcome points to "Ketik kode".
function PickupCamera({ onScan }: { onScan: ((text: string) => void) | null }) {
  const [permission, request] = useCameraPermissions();
  const [failed, setFailed] = useState<string | null>(null);
  const [torch, setTorch] = useState(false);
  if (!permission) return <PanelMessage><ActivityIndicator color="#FFFFFF" /><Text style={styles.body}>Menyiapkan kamera...</Text></PanelMessage>;
  if (!permission.granted) return <PanelMessage>
    <View style={styles.iconCircle}><MaterialCommunityIcons name="camera-outline" size={32} color="#FFFFFF" /></View>
    <Text accessibilityRole="header" style={styles.title}>Aktifkan kamera untuk memindai</Text>
    {permission.canAskAgain
      ? <Text style={styles.body}>Kamera hanya dipakai untuk membaca QR pengambilan. Tidak ada foto yang disimpan.</Text>
      : <Text accessibilityRole="alert" style={styles.body}>Izin kamera diblokir. Aktifkan di pengaturan perangkat, atau pakai tab Ketik kode.</Text>}
    {permission.canAskAgain && <View style={styles.action}><Button title="Izinkan kamera" onPress={() => {
      void request().then((result) => logger.info('permission', 'Izin kamera untuk pindai QR', { granted: result.granted }));
    }} /></View>}
  </PanelMessage>;
  if (failed) return <PanelMessage>
    <View style={styles.iconCircle}><MaterialCommunityIcons name="camera-off-outline" size={32} color="#FFFFFF" /></View>
    <Text accessibilityRole="header" style={styles.title}>Kamera tidak dapat dibuka</Text>
    <Text accessibilityRole="alert" style={styles.body}>{failed}. Pakai tab Ketik kode untuk sementara.</Text>
  </PanelMessage>;
  return <View style={StyleSheet.absoluteFill} accessibilityLabel="Pratinjau kamera untuk memindai QR pengambilan">
    <CameraView style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
      onBarcodeScanned={onScan ? (result) => onScan(result.data) : undefined}
      onMountError={(event) => { logger.warn('camera', 'Kamera gagal dibuka', { message: event.message }); setFailed(event.message); }} />
    <View pointerEvents="none" style={styles.center}><Viewfinder scanning={!!onScan} /></View>
    {Platform.OS !== 'web' && <Pressable accessibilityRole="switch" accessibilityLabel="Senter" accessibilityState={{ checked: torch }}
      onPress={() => setTorch((on) => !on)} style={({ pressed }) => [styles.torch, torch && styles.torchOn, pressed && { opacity: 0.7 }]}>
      <MaterialCommunityIcons name={torch ? 'flashlight' : 'flashlight-off'} size={24} color={torch ? CAMERA_INK : '#FFFFFF'} />
    </Pressable>}
    <View pointerEvents="none" style={styles.pillWrap}>
      <View accessibilityLiveRegion="polite" style={styles.pill}>
        {!onScan && <ActivityIndicator size="small" color="#FFFFFF" />}
        <Text style={styles.pillText}>{onScan ? 'Arahkan ke QR di HP penghuni' : 'Memeriksa kode...'}</Text>
      </View>
    </View>
  </View>;
}

function PanelMessage({ children }: { children: ReactNode }) {
  return <View style={styles.message}>{children}</View>;
}

const FRAME = 220;
const CORNER = 40;

// Four corner brackets and a line sweeping between them while the camera is looking. Static when reduce motion is on.
function Viewfinder({ scanning }: { scanning: boolean }) {
  const sweep = useRef(new Animated.Value(0)).current;
  const [still, setStill] = useState(false);
  useEffect(() => { void AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {}); }, []);
  useEffect(() => {
    if (!scanning || still) { sweep.setValue(0.5); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(sweep, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.quad), useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(sweep, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.quad), useNativeDriver: Platform.OS !== 'web' }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [scanning, still, sweep]);
  const translateY = sweep.interpolate({ inputRange: [0, 1], outputRange: [CORNER / 2, FRAME - CORNER / 2] });
  return <View style={styles.frame}>
    <View style={[styles.corner, styles.topLeft]} />
    <View style={[styles.corner, styles.topRight]} />
    <View style={[styles.corner, styles.bottomLeft]} />
    <View style={[styles.corner, styles.bottomRight]} />
    {scanning && <Animated.View style={[styles.line, { transform: [{ translateY }] }]} />}
  </View>;
}

const CAMERA_INK = '#14171C';
const BRACKET = { position: 'absolute' as const, width: CORNER, height: CORNER, borderColor: '#FFFFFF' };

const styles = StyleSheet.create({
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.spacing.lg, padding: theme.spacing.xl },
  iconCircle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2A2E35' },
  title: { fontSize: 22, fontWeight: '700', color: '#FFFFFF', textAlign: 'center' },
  body: { fontSize: theme.fontSize.body, lineHeight: 24, color: '#C9CED6', textAlign: 'center' },
  action: { alignSelf: 'stretch', paddingHorizontal: theme.spacing.xl },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  frame: { width: FRAME, height: FRAME },
  corner: BRACKET,
  topLeft: { ...BRACKET, top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 14 },
  topRight: { ...BRACKET, top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 14 },
  bottomLeft: { ...BRACKET, bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 14 },
  bottomRight: { ...BRACKET, bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 14 },
  line: { position: 'absolute', top: 0, left: 18, right: 18, height: 2, borderRadius: 1, backgroundColor: '#6E9BFF' },
  torch: { position: 'absolute', top: theme.spacing.lg, right: theme.spacing.lg, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.55)' },
  torchOn: { backgroundColor: '#FFFFFF' },
  pillWrap: { position: 'absolute', left: 0, right: 0, bottom: theme.spacing.xl, alignItems: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm + 2, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.7)' },
  pillText: { color: '#FFFFFF', fontSize: theme.fontSize.body, fontWeight: '600' },
});
