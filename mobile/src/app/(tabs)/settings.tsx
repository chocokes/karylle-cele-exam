import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { APP_NAME, OFFICIAL_REFERENCE_URL, SIMULATOR_DISCLAIMER } from '@karylle/shared';
import { Badge, Banner, Button, Card, Col, Dialog, KeyValue, Row, Screen, Segmented, TextField, Txt } from '@/components/ui';
import { resetLocalQuestionBank, updateProfile, useData } from '@/database/store';
import { useOnline } from '@/hooks/useOnline';
import { aiStatus, aiUsage } from '@/services/ai';
import { api } from '@/services/api';
import { useSession, signOut } from '@/services/session';
import { space } from '@/theme/tokens';

export default function Settings() {
  const profile = useData((s) => s.profile);
  const engine = useData((s) => s.engine);
  const qcount = useData((s) => Object.keys(s.questions).length);
  const status = useSession((s) => s.status);
  const user = useSession((s) => s.user);
  const { online } = useOnline();
  const [server, setServer] = useState(api.baseUrl);
  const [serverMsg, setServerMsg] = useState<string | null>(null);
  const [ai, setAi] = useState<Awaited<ReturnType<typeof aiStatus>> | null>(null);
  const [usage, setUsage] = useState<Awaited<ReturnType<typeof aiUsage>> | null>(null);
  const [aiErr, setAiErr] = useState<string | null>(null);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [defaultCount, setDefaultCount] = useState(String(profile?.defaultQuestionsPerSession ?? 40));

  useEffect(() => {
    if (status !== 'signedIn' || !online) return;
    aiStatus().then(setAi).catch((e) => setAiErr(e.message));
    aiUsage().then(setUsage).catch(() => undefined);
  }, [status, online]);

  const testServer = async () => {
    setServerMsg(null);
    try {
      await api.setBaseUrl(server.trim());
      const h = await api.request<{ status: string; db: string; ai: { groq: boolean; gemini: boolean }; authMode: string }>('/api/health', { auth: false });
      setServerMsg(`Connected: ${h.status} · database ${h.db} · Groq ${h.ai.groq ? 'configured' : 'not configured'} · Gemini ${h.ai.gemini ? 'configured' : 'not configured'} · auth ${h.authMode}`);
    } catch (e) {
      setServerMsg(`Could not connect: ${(e as Error).message}`);
    }
  };

  return (
    <Screen testID="settings-screen" title="Settings" maxWidth={860}>
      <Card style={{ gap: space.md }}>
        <Txt variant="h3">Appearance & learning</Txt>
        <Txt variant="smallStrong">Theme</Txt>
        <Segmented testID="theme-toggle" value={profile?.theme ?? 'system'} onChange={(v) => void updateProfile({ theme: v })} options={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        <Txt variant="smallStrong">Default explanation language</Txt>
        <Segmented value={profile?.language ?? 'en'} onChange={(v) => void updateProfile({ language: v })} options={[{ value: 'en', label: 'English' }, { value: 'fil', label: 'Filipino' }]} />
        <TextField label="Default questions per simulation session (simulator setting)" value={defaultCount} onChangeText={(t) => setDefaultCount(t.replace(/\D/g, ''))} onBlur={() => void updateProfile({ defaultQuestionsPerSession: Math.max(5, Math.min(200, Number(defaultCount) || 40)) })} keyboardType="number-pad" />
      </Card>

      <Card style={{ gap: space.md }}>
        <Txt variant="h3">Account</Txt>
        {status === 'signedIn' ? (
          <>
            <KeyValue k="Signed in as" v={user?.email ?? ''} />
            <Button testID="sign-out" title="Sign out" variant="secondary" icon="logout" onPress={() => setSignOutOpen(true)} />
          </>
        ) : (
          <>
            <Txt variant="small" color="textMuted">You are using offline guest mode. Sign in to sync your progress across your phone, tablet and computer — your guest data will be uploaded to your account.</Txt>
            <Button testID="go-sign-in" title="Sign in or create account" onPress={() => router.navigate('/login')} />
          </>
        )}
      </Card>

      <Card style={{ gap: space.md }}>
        <Txt variant="h3">Server</Txt>
        <TextField testID="server-url" label="Backend URL" value={server} onChangeText={setServer} autoCapitalize="none" hint={api.defaultUrl ? `Default: ${api.defaultUrl}` : 'e.g. https://karylle-cele-api.onrender.com'} placeholder="https://your-backend.onrender.com" />
        <Button title="Save & test connection" size="sm" variant="secondary" onPress={() => void testServer()} />
        {serverMsg ? <Banner tone={serverMsg.startsWith('Connected') ? 'success' : 'danger'} message={serverMsg} /> : null}
      </Card>

      <Card style={{ gap: space.sm }}>
        <Row justify="space-between" wrap>
          <Txt variant="h3">AI providers</Txt>
          <Badge label="Keys stay on the server" tone="success" icon="lock" />
        </Row>
        {status !== 'signedIn' || !online ? <Txt variant="small" color="textMuted">Sign in while online to see AI status.</Txt> : null}
        {aiErr ? <Txt variant="small" color="danger">{aiErr}</Txt> : null}
        {ai ? (
          <Col gap={0}>
            <KeyValue k={`Groq (${ai.providers.groq.model})`} v={ai.providers.groq.configured ? 'Configured' : 'Not configured'} />
            <KeyValue k={`Gemini (${ai.providers.gemini.model})`} v={ai.providers.gemini.configured ? 'Configured' : 'Not configured'} />
            {Object.entries(ai.routing).map(([k, v]) => (
              <KeyValue key={k} k={k.replace(/_/g, ' ')} v={v} />
            ))}
          </Col>
        ) : null}
        {usage?.items.length ? (
          <Col gap={0}>
            <Txt variant="smallStrong" style={{ marginTop: 8 }}>Usage (last {usage.windowDays} days)</Txt>
            {usage.items.map((u) => (
              <KeyValue key={`${u.provider}-${u.task}`} k={`${u.provider} · ${u.task.replace(/_/g, ' ')}`} v={`${u.ok}/${u.calls} ok · ${u.prompt_tokens + u.completion_tokens} tokens · ${u.avg_latency_ms} ms`} />
            ))}
          </Col>
        ) : null}
      </Card>

      <Card style={{ gap: space.sm }}>
        <Txt variant="h3">Offline data</Txt>
        <KeyValue k="Local storage engine" v={engine === 'sqlite' ? 'SQLite (on device)' : engine === 'indexeddb' ? 'IndexedDB (browser)' : 'Memory (not persistent)'} />
        <KeyValue k="Questions on this device" v={String(qcount)} />
        <Txt variant="small" color="textMuted">Works offline: question bank, board simulations, practice, formula library, results, mistakes and analytics. Needs internet: AI generation, AI explanations, AI Tutor, Gemini verification and syncing.</Txt>
        <Row gap={space.sm} wrap>
          <Button title="Download question bank" size="sm" variant="secondary" icon="download" onPress={() => router.navigate('/bank')} />
          <Button title="Restore starter question bank" size="sm" variant="ghost" onPress={() => void resetLocalQuestionBank()} />
        </Row>
      </Card>

      <Card style={{ gap: 6 }}>
        <Txt variant="h3">About</Txt>
        <Txt variant="small">{APP_NAME} — Civil Engineer Licensure Examination simulator based on the PRC revised examination program (March 2026).</Txt>
        <Txt variant="small" color="textMuted">{SIMULATOR_DISCLAIMER} All questions are ORIGINAL AI-GENERATED PRACTICE QUESTIONS and are not actual PRC board questions.</Txt>
        <Txt variant="caption" color="textMuted">Official reference: {OFFICIAL_REFERENCE_URL}</Txt>
      </Card>

      <Dialog
        visible={signOutOpen}
        onClose={() => setSignOutOpen(false)}
        title="Sign out?"
        actions={
          <>
            <Button title="Cancel" variant="secondary" onPress={() => setSignOutOpen(false)} />
            <Button title="Sign out, keep data" variant="secondary" onPress={async () => { setSignOutOpen(false); await signOut(false); router.replace('/login'); }} />
            <Button testID="sign-out-clear" title="Sign out & clear device" variant="danger" onPress={async () => { setSignOutOpen(false); await signOut(true); router.replace('/login'); }} />
          </>
        }
      >
        <Txt>Pending changes are synced first. Clearing removes your personal data from this device only; it stays in your account.</Txt>
      </Dialog>
    </Screen>
  );
}
