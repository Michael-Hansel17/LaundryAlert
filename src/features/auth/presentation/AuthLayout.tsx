import { useState, type ReactNode } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '../../../shared/theme/theme';

const illustration = require('../../../../assets/auth-laundry-line.png');
// Source art is 1030 x 672.
const ART_RATIO = 1030 / 672;

/** Headerless sign-in/sign-up frame: white page, form on top, the switch-account link pinned at the bottom. */
export function AuthLayout({ top, children, footer }: { top?: ReactNode; children: ReactNode; footer: ReactNode }) {
  return <SafeAreaView style={styles.root} edges={['top', 'left', 'right', 'bottom']}>
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
        <View style={styles.content}>
          {top}
          <View style={styles.body}>{children}</View>
          <View style={styles.footer}>{footer}</View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

/** Line drawing of a resident hanging laundry; decorative, hidden from screen readers. */
export function AuthIllustration({ size = 'large' }: { size?: 'large' | 'small' }) {
  // Height is set from the measured width: react-native-web lets the bitmap's own height win over aspectRatio.
  const [width, setWidth] = useState(0);
  return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={[styles.art, size === 'small' && styles.artSmall]}>
    {width > 0 && <Image source={illustration} resizeMode="contain" style={{ width, height: width / ART_RATIO }} />}
  </View>;
}

/** "Belum punya akun? Daftar" — plain lead-in, the action in brand blue. */
export function AuthSwitch({ prompt, action, onPress }: { prompt: string; action: string; onPress: () => void }) {
  return <View style={styles.switchRow}>
    <Text style={styles.switchPrompt}>{prompt}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={action} onPress={onPress} hitSlop={10} style={({ pressed }) => pressed && { opacity: 0.55 }}>
      <Text style={styles.switchAction}>{action}</Text>
    </Pressable>
  </View>;
}

export const authText = StyleSheet.create({
  headline: { fontSize: theme.fontSize.display - 2, lineHeight: 38, fontWeight: '800', color: theme.colors.text, letterSpacing: -0.4 },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.surface },
  scroll: { flexGrow: 1, alignItems: 'center' },
  content: { flexGrow: 1, width: '100%', maxWidth: 480, paddingHorizontal: theme.spacing.xl, paddingTop: theme.spacing.xl, paddingBottom: theme.spacing.lg },
  body: { gap: theme.spacing.md },
  footer: { flexGrow: 1, justifyContent: 'flex-end', paddingTop: theme.spacing.xxl },
  art: { width: '100%', marginBottom: theme.spacing.lg },
  artSmall: { width: '72%', alignSelf: 'center', marginBottom: theme.spacing.md },
  switchRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  switchPrompt: { fontSize: theme.fontSize.body, color: theme.colors.muted },
  switchAction: { fontSize: theme.fontSize.body, fontWeight: '700', color: theme.colors.primary },
});
