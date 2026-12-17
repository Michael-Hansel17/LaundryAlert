import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { theme } from '../theme/theme';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

type Variant = 'primary' | 'secondary' | 'ghost' | 'outline' | 'danger' | 'dangerOutline';

interface Props {
  title: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  loading?: boolean;
  loadingTitle?: string;
  hint?: string;
  // Leading glyph, drawn in the label's colour. Hidden while loading (the spinner takes its place).
  icon?: IconName;
  // Spoken name when the visible title is a short verb ("Ubah" reads "Ubah pengajuan").
  label?: string;
}

const LABEL_COLORS: Record<Variant, string> = {
  primary: theme.colors.surface, secondary: theme.colors.primary, ghost: theme.colors.primary, outline: theme.colors.primary,
  danger: theme.colors.surface, dangerOutline: theme.colors.danger,
};

export function Button({ title, onPress, variant = 'primary', disabled = false, loading = false, loadingTitle = 'Memproses...', hint, icon, label }: Props) {
  const blocked = disabled || loading;
  // A filled button that simply cannot be used yet turns grey rather than a faded blue/red, so it never reads as tappable.
  const inert = disabled && !loading && (variant === 'primary' || variant === 'danger');
  const color = inert ? theme.colors.muted : LABEL_COLORS[variant];
  return <Pressable accessibilityRole="button" accessibilityLabel={loading ? loadingTitle : label ?? title} accessibilityHint={hint} accessibilityState={{ disabled: blocked, busy: loading }} onPress={onPress} disabled={blocked}
    style={({ pressed }) => [styles.base, styles[variant], inert ? styles.inert : (blocked || pressed) && styles.dim]}>
    {loading ? <ActivityIndicator color={color} /> : icon && <MaterialCommunityIcons name={icon} size={20} color={color} />}
    <Text maxFontSizeMultiplier={1.6} style={[styles.label, { color }]}>{loading ? loadingTitle : title}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  base: { minHeight: 48, paddingVertical: theme.spacing.md, paddingHorizontal: theme.spacing.lg, borderRadius: theme.radius.sm, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: theme.spacing.sm },
  primary: { backgroundColor: theme.colors.primary },
  secondary: { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.border, borderWidth: 1 },
  ghost: { backgroundColor: 'transparent' },
  outline: { backgroundColor: theme.colors.surface, borderColor: theme.colors.primaryLine, borderWidth: 1 },
  danger: { backgroundColor: theme.colors.danger },
  dangerOutline: { backgroundColor: theme.colors.surface, borderColor: theme.colors.dangerLine, borderWidth: 1 },
  label: { fontSize: theme.fontSize.body, fontWeight: '600', textAlign: 'center' },
  dim: { opacity: 0.55 },
  inert: { backgroundColor: theme.colors.neutralSoft },
});
