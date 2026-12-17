import { forwardRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, Text, TextInput, View, StyleSheet, type TextInputInstance, type TextInputProps } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { theme, ui } from '../theme/theme';
import type { IconName } from './Button';

interface Extra {
  label: string;
  hint?: string;
  // Adds a lighter "(opsional)" after the label; the spoken label includes it.
  optional?: boolean;
  // Unit drawn inside the field on the right, e.g. "kg".
  suffix?: string;
  // Large value text for the one number a form is about.
  size?: 'default' | 'large';
  // Inline error: red border and the message in place of the hint.
  error?: string | null;
  // Drawn between the field and its hint/error, e.g. quick-pick chips.
  accessory?: ReactNode;
  // Leading glyph inside the field, e.g. "email-outline".
  icon?: IconName;
  // Keeps the label for screen readers only; the placeholder names the field on screen.
  labelHidden?: boolean;
  // With secureTextEntry: an eye button that shows or hides the typed text.
  revealable?: boolean;
}

export const Input = forwardRef<TextInputInstance, TextInputProps & Extra>(function Input({ label, hint, optional, suffix, size = 'default', error, accessory, icon, labelHidden, revealable, ...props }, ref) {
  const spoken = optional ? `${label} (opsional)` : label;
  // Focus is drawn on the whole field (unit included), not as the browser's ring around the bare text box.
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const secure = props.secureTextEntry && !(revealable && revealed);
  return <View style={{ gap: theme.spacing.sm }}>
    {!labelHidden && <Text maxFontSizeMultiplier={1.6} style={styles.label}>{label}{optional && <Text style={styles.optional}> (opsional)</Text>}</Text>}
    <View style={[styles.field, !!icon && styles.fieldWithIcon, props.multiline && styles.multiline, focused && styles.fieldFocused, !!error && styles.fieldError]}>
      {icon && <MaterialCommunityIcons name={icon} size={22} color={focused ? theme.colors.primary : theme.colors.muted} />}
      <TextInput ref={ref} accessibilityLabel={spoken} accessibilityHint={hint} maxFontSizeMultiplier={1.6} placeholderTextColor={theme.colors.muted} {...props} secureTextEntry={secure}
        onFocus={(event) => { setFocused(true); props.onFocus?.(event); }} onBlur={(event) => { setFocused(false); props.onBlur?.(event); }}
        style={[styles.input, size === 'large' && styles.large, props.multiline && styles.multilineInput, props.style]} />
      {suffix && <Text style={styles.suffix}>{suffix}</Text>}
      {revealable && props.secureTextEntry && <Pressable accessibilityRole="button" accessibilityLabel={revealed ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
        hitSlop={8} onPress={() => setRevealed((v) => !v)} style={styles.reveal}>
        <MaterialCommunityIcons name={revealed ? 'eye-off-outline' : 'eye-outline'} size={22} color={theme.colors.text} />
      </Pressable>}
    </View>
    {accessory}
    {error ? <View accessible accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.errorRow}>
      <MaterialCommunityIcons name="alert-circle-outline" size={18} color={theme.colors.danger} style={{ marginTop: 1 }} />
      <Text style={styles.errorText}>{error}</Text>
    </View> : hint && <Text style={ui.muted}>{hint}</Text>}
  </View>;
});

const styles = StyleSheet.create({
  label: { fontSize: theme.fontSize.body, fontWeight: '600', color: theme.colors.text, lineHeight: 24 },
  optional: { fontWeight: '400', color: theme.colors.muted },
  field: { minHeight: 50, flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.sm, paddingRight: theme.spacing.md },
  // Icon fields: taller, rounder, the glyph sitting in the left padding.
  fieldWithIcon: { minHeight: 56, borderRadius: 14, paddingLeft: theme.spacing.lg, gap: 2 },
  reveal: { padding: theme.spacing.xs, marginRight: -theme.spacing.xs },
  fieldFocused: { borderColor: theme.colors.primary },
  fieldError: { borderColor: theme.colors.danger },
  multiline: { minHeight: 80, alignItems: 'stretch' },
  input: { flex: 1, minWidth: 0, minHeight: 48, padding: theme.spacing.md, fontSize: theme.fontSize.body, color: theme.colors.text,
    // react-native-web accepts "none"; the native types only list visible styles.
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  large: { minHeight: 56, fontSize: 22, fontWeight: '600' },
  multilineInput: { minHeight: 80, textAlignVertical: 'top' },
  suffix: { fontSize: theme.fontSize.body, color: theme.colors.muted },
  errorRow: { flexDirection: 'row', gap: 6, alignItems: 'flex-start' },
  errorText: { flex: 1, fontSize: theme.fontSize.caption + 1, lineHeight: 20, color: theme.colors.danger },
});
