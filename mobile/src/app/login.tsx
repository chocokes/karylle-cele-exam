import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppMark, TrussIllustration } from '@/components/illustrations/Structures';
import { EngineeringGrid } from '@/components/illustrations/EngineeringGrid';
import { Banner, Button, Card, Row, Segmented, TextField, Txt } from '@/components/ui';
import { useLayout } from '@/hooks/useLayout';
import { api, ApiError } from '@/services/api';
import { continueAsGuest, register, signIn } from '@/services/session';
import { palette, space } from '@/theme/tokens';

export default function Login() {
  const l = useLayout();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [showServer, setShowServer] = useState(!api.configured);
  const [server, setServer] = useState(api.baseUrl);

  const submit = async () => {
    setError(null);
    setInfo(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter a valid email address.');
    if (password.length < 8) return setError('Password must be at least 8 characters.');
    if (mode === 'register' && !name.trim()) return setError('Enter your name.');
    if (!server.trim()) {
      setShowServer(true);
      return setError('Enter your server address first (the URL of your deployed backend, e.g. https://karylle-cele-api.onrender.com).');
    }
    setBusy(true);
    try {
      if (server !== api.baseUrl) await api.setBaseUrl(server.trim());
      if (mode === 'signin') await signIn(email.trim().toLowerCase(), password);
      else {
        const r = await register(email.trim().toLowerCase(), password, name.trim());
        if (r === 'confirm_email') {
          setInfo('Check your email to confirm your account, then sign in.');
          setMode('signin');
          return;
        }
      }
      router.replace('/home');
    } catch (e) {
      const err = e as ApiError;
      setError(err.isNetwork ? `Cannot reach the server at ${api.baseUrl || '(not set)'}. Check the address (free servers can take up to a minute to wake up — try again) or continue offline.` : err.message);
    } finally {
      setBusy(false);
    }
  };

  const guest = async () => {
    await continueAsGuest();
    router.replace('/home');
  };

  const wide = !l.isPhone;
  return (
    <View testID="login" style={{ flex: 1, backgroundColor: palette.navy900 }}>
      <StatusBar style="light" />
      <EngineeringGrid />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: l.gutter, paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.xl }}>
          <View style={{ width: '100%', maxWidth: 980, alignSelf: 'center', flexDirection: wide ? 'row' : 'column', gap: space.xxl, alignItems: 'center' }}>
            <View style={{ flex: wide ? 1 : undefined, gap: space.md, alignItems: wide ? 'flex-start' : 'center' }}>
              <AppMark size={64} />
              <Txt variant="display" style={{ color: '#fff', textAlign: wide ? 'left' : 'center' }}>Karylle CELE Exam</Txt>
              <Txt style={{ color: '#B9C9DE', textAlign: wide ? 'left' : 'center', maxWidth: 420 }}>
                Sign in to sync your exams, mistakes and progress between your phone, tablet and computer.
              </Txt>
              {wide ? <TrussIllustration width={380} /> : null}
            </View>
            <Card style={{ flex: wide ? 1 : undefined, width: wide ? undefined : '100%', maxWidth: 460, gap: space.md, padding: space.xl }}>
              <Segmented
                testID="auth-mode"
                value={mode}
                onChange={(m) => {
                  setMode(m);
                  setError(null);
                }}
                options={[
                  { value: 'signin', label: 'Sign in' },
                  { value: 'register', label: 'Create account' },
                ]}
              />
              {info ? <Banner tone="success" message={info} /> : null}
              {error ? <Banner tone="danger" message={error} /> : null}
              {mode === 'register' ? <TextField testID="auth-name" label="Name" value={name} onChangeText={setName} autoComplete="name" placeholder="e.g. Karylle Santos" /> : null}
              <TextField testID="auth-email" label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="you@example.com" />
              <TextField testID="auth-password" label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} placeholder="At least 8 characters" onSubmitEditing={submit} returnKeyType="go" />
              <Button testID="auth-submit" title={mode === 'signin' ? 'Sign in' : 'Create account'} onPress={submit} loading={busy} full size="lg" />
              <Button testID="auth-guest" title="Continue offline without an account" variant="ghost" onPress={guest} full />
              <Row justify="space-between">
                <Txt variant="caption" color="textMuted">Server: {api.baseUrl ? api.baseUrl.replace(/^https?:\/\//, '') : 'not set'}</Txt>
                <Button title={showServer ? 'Hide' : 'Change server'} size="sm" variant="ghost" onPress={() => setShowServer(!showServer)} />
              </Row>
              {showServer ? <TextField testID="auth-server" label="Backend URL" value={server} onChangeText={setServer} autoCapitalize="none" hint="The address of your Karylle CELE Exam backend, e.g. https://karylle-cele-api.onrender.com. Not needed for offline mode." placeholder="https://your-backend.onrender.com" /> : null}
            </Card>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
