import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, type TextInputInstance } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AuthStackParams } from '../../../navigation/types';
import { useAuth } from '../hooks/useAuth';
import { Button } from '../../../shared/components/Button';
import { Input } from '../../../shared/components/Input';
import { theme, ui } from '../../../shared/theme/theme';
import { useFormSubmit } from '../../../shared/hooks/useFormSubmit';
import { AuthIllustration, AuthLayout, AuthSwitch, authText } from './AuthLayout';

type Fields = { name: string; email: string; roomNumber: string; password: string };

export function RegisterScreen({ navigation }: NativeStackScreenProps<AuthStackParams, 'Register'>) {
  const { signUp } = useAuth();
  const { busy, error, submit } = useFormSubmit(signUp);
  const [input, setInput] = useState<Fields>({ name: '', email: '', roomNumber: '', password: '' });
  const refs = [useRef<TextInputInstance>(null), useRef<TextInputInstance>(null), useRef<TextInputInstance>(null)];
  const next = (i: number) => () => refs[i]?.current?.focus();
  const set = (key: keyof Fields) => (value: string) => setInput((current) => ({ ...current, [key]: value }));
  // One password field with a show/hide toggle stands in for typing it twice.
  const register = () => submit({ ...input, confirmPassword: input.password });
  const back = () => navigation.goBack();
  return <AuthLayout
    top={<Pressable accessibilityRole="button" accessibilityLabel="Kembali" onPress={back} hitSlop={12} style={({ pressed }) => [styles.back, pressed && { opacity: 0.55 }]}>
      <MaterialCommunityIcons name="arrow-left" size={26} color={theme.colors.text} />
    </Pressable>}
    footer={<AuthSwitch prompt="Sudah punya akun?" action="Masuk" onPress={back} />}>
    <AuthIllustration size="small" />
    <Text accessibilityRole="header" style={[authText.headline, styles.headline]}>Buat akun penghuni</Text>
    <Input label="Nama lengkap" labelHidden icon="account-outline" placeholder="Nama lengkap" returnKeyType="next" submitBehavior="submit" onSubmitEditing={next(0)} value={input.name} onChangeText={set('name')} autoComplete="name" />
    <Input ref={refs[0]} label="Email" labelHidden icon="email-outline" placeholder="Email" returnKeyType="next" submitBehavior="submit" onSubmitEditing={next(1)} value={input.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" />
    <Input ref={refs[1]} label="Nomor kamar" labelHidden icon="door" placeholder="Nomor kamar, contoh B-102" returnKeyType="next" submitBehavior="submit" onSubmitEditing={next(2)} value={input.roomNumber} onChangeText={set('roomNumber')} autoCapitalize="characters" />
    <Input ref={refs[2]} label="Kata sandi" labelHidden icon="lock-outline" revealable placeholder="Kata sandi" hint="Minimal 6 karakter" returnKeyType="go" onSubmitEditing={() => { void register(); }} value={input.password} onChangeText={set('password')} secureTextEntry autoCapitalize="none" autoComplete="new-password" />
    {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
    <Button title="Daftar dan masuk" size="large" loading={busy} loadingTitle="Mendaftarkan..." onPress={() => { void register(); }} />
  </AuthLayout>;
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', padding: theme.spacing.xs, marginLeft: -theme.spacing.xs, marginBottom: theme.spacing.sm },
  headline: { marginBottom: theme.spacing.sm },
});
