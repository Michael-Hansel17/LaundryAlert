import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme/theme';

interface Props {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  // Locks the scrim and back gesture while a request is running.
  dismissible?: boolean;
}

/** Sheet from the bottom edge for a short task or decision. Back gesture and scrim tap close it. */
export function BottomSheet({ visible, onClose, children, dismissible = true }: Props) {
  const close = () => { if (dismissible) onClose(); };
  return <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={close}>
    <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Tutup" onPress={close} />
      <View accessibilityViewIsModal style={styles.sheet}>
        <View style={styles.handle} />
        {children}
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

/** Text-only "Batal" under a sheet's main action. */
export function SheetCancel({ onPress, disabled, title = 'Batal' }: { onPress: () => void; disabled?: boolean; title?: string }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.cancel, (pressed || disabled) && { opacity: 0.55 }]}>
    <Text style={styles.cancelText}>{title}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: theme.colors.scrim },
  sheet: { width: '100%', maxWidth: 560, alignSelf: 'center', backgroundColor: theme.colors.surface,
    borderTopLeftRadius: theme.radius.lg, borderTopRightRadius: theme.radius.lg,
    paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.md, paddingBottom: theme.spacing.xl, gap: theme.spacing.lg },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: theme.colors.border },
  cancel: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontSize: theme.fontSize.body, fontWeight: '600', color: theme.colors.text },
});
