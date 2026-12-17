import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { theme } from '../theme/theme';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

interface Props {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  loadingTitle?: string;
  hint?: string;
  // Leading glyph, drawn in the label's colour. Hidden while loading (the spinner takes its place).
  icon?: IconName;
}

export function Button({ title, onPress, variant = 'primary', disabled = false, loading = false, loadingTitle = 'Memproses...', hint, icon }: Props) {
  const blocked = disabled || loading;
  const color = variant === 'primary' ? theme.colors.surface : theme.colors.primary;
  return <Pressable accessibilityRole="button" accessibilityLabel={loading ? loadingTitle : title} accessibilityHint={hint} accessibilityState={{ disabled: blocked, busy: loading }} onPress={onPress} disabled={blocked}
    style={({ pressed }) => [styles.base, styles[variant], (blocked || pressed) && styles.dim]}>
    {loading ? <ActivityIndicator color={color} /> : icon && <MaterialCommunityIcons name={icon} size={22} color={color} />}
    <Text maxFontSizeMultiplier={1.6} style={[styles.label, { color }]}>{loading ? loadingTitle : title}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  base: { minHeight: 48, paddingVertical: theme.spacing.md, paddingHorizontal: theme.spacing.lg, borderRadius: theme.radius.sm, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: theme.spacing.sm },
  primary: { backgroundColor: theme.colors.primary },
  secondary: { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.border, borderWidth: 1 },
  ghost: { backgroundColor: 'transparent' },
  label: { fontSize: theme.fontSize.body, fontWeight: '600', textAlign: 'center' },
  dim: { opacity: 0.55 },
});
