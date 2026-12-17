import { useRef, useState } from 'react';
import { StyleSheet, Text, View, type TextInputInstance } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { DEMO_EMAILS, DEMO_PASSWORD } from '../../../config/constants';
import type { AuthStackParams } from '../../../navigation/types';
import { Button } from '../../../shared/components/Button';
import { Input } from '../../../shared/components/Input';
import { theme, ui } from '../../../shared/theme/theme';
import { useFormSubmit } from '../../../shared/hooks/useFormSubmit';
import { useAuth } from '../hooks/useAuth';
import { AuthIllustration, AuthLayout, AuthSwitch, authText } from './AuthLayout';

export function LoginScreen({ navigation }: NativeStackScreenProps<AuthStackParams, 'Login'>) {
  const { signIn } = useAuth();
  const { busy, error, submit } = useFormSubmit(signIn);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const passwordRef = useRef<TextInputInstance>(null);
  const login = (address = email, secret = password) => submit(address, secret);
  return <AuthLayout
    top={<View style={styles.brandRow}>
      <View style={styles.brandMark}><MaterialCommunityIcons name="washing-machine" size={30} color={theme.colors.surface} /></View>
      <Text accessibilityRole="header" style={styles.brandName}>LaundryAlert</Text>
      {__DEV__ && <View style={styles.devLog}><Button title="Log" variant="ghost" hint="Buka log diagnostik" onPress={() => navigation.navigate('Diagnostics')} /></View>}
    </View>}
    footer={<AuthSwitch prompt="Belum punya akun?" action="Daftar" onPress={() => navigation.navigate('Register')} />}>
    <AuthIllustration />
    <Text style={[authText.headline, styles.headline]}>Cucian terpantau, hari lebih tenang.</Text>
    <Input label="Email" labelHidden icon="email-outline" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" placeholder="Email" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => passwordRef.current?.focus()} />
    <Input ref={passwordRef} label="Kata sandi" labelHidden icon="lock-outline" revealable value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="current-password" placeholder="Kata sandi" returnKeyType="go" onSubmitEditing={() => { void login(); }} />
    {!!error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={ui.error}>{error}</Text>}
    <View style={styles.action}>
      <Button title="Masuk" size="large" loading={busy} loadingTitle="Memeriksa akun..." onPress={() => { void login(); }} />
    </View>
    {__DEV__ && <View style={[ui.card, styles.devCard]}>
      <Text style={ui.subtitle}>Akun contoh (development)</Text>
      <Button title="Masuk demo penghuni" disabled={busy} onPress={() => { void login(DEMO_EMAILS.resident, DEMO_PASSWORD); }} />
      <Button title="Masuk demo admin" variant="secondary" disabled={busy} onPress={() => { void login(DEMO_EMAILS.admin, DEMO_PASSWORD); }} />
    </View>}
  </AuthLayout>;
}

const styles = StyleSheet.create({
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, marginBottom: theme.spacing.lg },
  brandMark: { width: 48, height: 48, borderRadius: 14, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center' },
  brandName: { flex: 1, fontSize: theme.fontSize.subtitle + 1, fontWeight: '800', color: theme.colors.text },
  devLog: { marginRight: -theme.spacing.lg },
  headline: { marginBottom: theme.spacing.md },
  action: { marginTop: theme.spacing.xs },
  devCard: { marginTop: theme.spacing.lg },
});
