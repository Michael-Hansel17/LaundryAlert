import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { theme, ui } from '../theme/theme';
import { Button } from './Button';

interface Props {
  visible: boolean;
  title: string;
  message: string;
  confirmTitle: string;
  cancelTitle?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

// Interrupts only for decisions that cannot be taken back. Back gesture, scrim tap and "Batal" all cancel.
export function ConfirmDialog({ visible, title, message, confirmTitle, cancelTitle = 'Batal', onConfirm, onCancel }: Props) {
  return <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onCancel}>
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Tutup dialog" onPress={onCancel} />
      <View accessibilityViewIsModal style={[ui.card, styles.dialog]}>
        <Text accessibilityRole="header" style={ui.subtitle}>{title}</Text>
        <Text style={ui.body}>{message}</Text>
        <View style={styles.actions}>
          <Button title={confirmTitle} onPress={onConfirm} />
          <Button title={cancelTitle} variant="ghost" onPress={onCancel} />
        </View>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: theme.colors.scrim, alignItems: 'center', justifyContent: 'center', padding: theme.spacing.xl },
  dialog: { width: '100%', maxWidth: 480, gap: theme.spacing.lg },
  actions: { gap: theme.spacing.sm },
});
