import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Markdown } from '@/components/Markdown';
import { Badge, Banner, Button, Card, Chip, Dialog, Icon, IconButton, Row, Segmented, Spinner, Txt } from '@/components/ui';
import { EngineeringGrid } from '@/components/illustrations/EngineeringGrid';
import { useData, type ConversationCache } from '@/database/store';
import { useLayout } from '@/hooks/useLayout';
import { useOnline } from '@/hooks/useOnline';
import { deleteConversation, listConversations, loadConversation, sendTutorMessage, type TutorConversation } from '@/services/ai';
import { ApiError } from '@/services/api';
import { useSession } from '@/services/session';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';

const PROMPTS = [
  'Teach me the moment distribution method',
  "Explain Bernoulli's equation with an example",
  'How do I calculate bearing capacity using Terzaghi?',
  'Explain first-order differential equations for growth and decay',
  'Generate five reinforced concrete beam problems',
  'Check my solution: Mmax = 10(6²)/8 = 45 kN·m',
];

export default function Tutor() {
  const { questionId } = useLocalSearchParams<{ questionId?: string }>();
  const l = useLayout();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { online } = useOnline();
  const status = useSession((s) => s.status);
  const cached = useData((s) => s.conversations);
  const profileLang = useData((s) => s.profile?.language ?? 'en');
  const question = useData((s) => (questionId ? s.questions[questionId] : undefined));
  const [list, setList] = useState<TutorConversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [language, setLanguage] = useState(profileLang);
  const [verify, setVerify] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const scroll = useRef<any>(null);
  const canUse = online && status === 'signedIn';
  const active: ConversationCache | undefined = activeId ? cached[activeId] : undefined;

  useEffect(() => {
    if (!canUse) return;
    listConversations().then(setList).catch(() => undefined);
  }, [canUse]);

  useEffect(() => {
    if (question && !text) setText(`Help me understand this question: "${question.stem.slice(0, 160)}${question.stem.length > 160 ? '…' : ''}"`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question?.id]);

  const open = async (id: string) => {
    setActiveId(id);
    setHistoryOpen(false);
    setError(null);
    if (canUse) await loadConversation(id).catch((e: ApiError) => setError(e.message));
  };

  const send = async (msg?: string) => {
    const message = (msg ?? text).trim();
    if (!message || sending) return;
    setSending(true);
    setError(null);
    setText('');
    try {
      const r = await sendTutorMessage({ conversationId: activeId, message, language, verifyWithGemini: verify, questionId: question?.id });
      setActiveId(r.conversation.id);
      setList((prev) => [r.conversation, ...prev.filter((c) => c.id !== r.conversation.id)]);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    } catch (e) {
      const err = e as ApiError;
      setText(message);
      setError(err.code === 'ai_not_configured' ? 'The AI Tutor is not configured on your server yet (GROQ_API_KEY / GEMINI_API_KEY).' : err.message);
    } finally {
      setSending(false);
    }
  };

  const remove = async (id: string) => {
    await deleteConversation(id).catch(() => undefined);
    setList((prev) => prev.filter((c) => c.id !== id));
    if (activeId === id) setActiveId(null);
  };

  const conversations: TutorConversation[] = list.length ? list : Object.values(cached).map((c) => ({ id: c.id, title: c.title, language: 'en', updatedAt: c.updatedAt })).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const sidePanel = l.isDesktop || (l.isTablet && l.landscape);

  const historyList = (
    <View style={{ gap: 4 }}>
      <Button title="New conversation" icon="plus" size="sm" onPress={() => { setActiveId(null); setHistoryOpen(false); }} full />
      {conversations.length === 0 ? <Txt variant="small" color="textMuted" style={{ marginTop: 8 }}>No conversations yet.</Txt> : null}
      {conversations.map((c) => (
        <Pressable key={c.id} onPress={() => void open(c.id)} style={(s: any) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10, borderRadius: radius.md, backgroundColor: c.id === activeId ? colors.accentSoft : s.hovered ? colors.surfaceAlt : 'transparent' })}>
          <Icon name="tutor" size={16} color={colors.textMuted} />
          <Txt variant="small" numberOfLines={2} style={{ flex: 1 }}>{c.title}</Txt>
          <IconButton icon="trash" label="Delete conversation" size={30} onPress={() => void remove(c.id)} />
        </Pressable>
      ))}
    </View>
  );

  return (
    <View testID="tutor-screen" style={{ flex: 1, backgroundColor: colors.background, flexDirection: 'row' }}>
      <EngineeringGrid />
      {sidePanel ? (
        <ScrollView style={{ width: 280, flexGrow: 0, borderRightWidth: 1, borderRightColor: colors.border, backgroundColor: colors.surface }} contentContainerStyle={{ padding: space.lg, gap: space.md, paddingTop: space.xl }}>
          <Txt variant="h3">Conversations</Txt>
          {historyList}
        </ScrollView>
      ) : null}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={0}>
        <View style={{ paddingHorizontal: l.gutter, paddingTop: (l.nav === 'bottom' ? insets.top : 0) + space.lg, paddingBottom: space.sm, gap: space.sm, maxWidth: 900, width: '100%', alignSelf: 'center' }}>
          <Row justify="space-between" wrap gap={space.sm}>
            <View style={{ flexShrink: 1 }}>
              <Txt variant="overline" color="accentText">Groq-powered · Gemini check optional</Txt>
              <Txt variant={l.isPhone ? 'h1' : 'display'} accessibilityRole="header">AI Tutor</Txt>
            </View>
            <Row gap={space.sm}>
              {!sidePanel ? <Button title="History" icon="history" size="sm" variant="secondary" onPress={() => setHistoryOpen(true)} /> : null}
              <Segmented value={language} onChange={setLanguage} options={[{ value: 'en', label: 'EN' }, { value: 'fil', label: 'FIL' }]} />
            </Row>
          </Row>
          {!online ? <Banner tone="warning" icon="wifiOff" message="The AI Tutor needs internet. Saved conversations below can still be read." /> : status !== 'signedIn' ? <Banner tone="info" message="Sign in (Settings → Account) to use the AI Tutor." /> : null}
          {question ? <Badge label={`Context: ${question.subtopic}`} tone="accent" icon="book" /> : null}
        </View>
        <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: l.gutter, paddingBottom: space.lg, gap: space.md, maxWidth: 900, width: '100%', alignSelf: 'center' }} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
          {!active?.messages.length ? (
            <Card style={{ gap: space.md }}>
              <Txt variant="h3">Ask anything about the CELE</Txt>
              <Txt variant="small" color="textMuted">Step-by-step explanations, formula demonstrations, worked examples, alternative methods, solution checking and practice problems.</Txt>
              <Row gap={space.sm} wrap>
                {PROMPTS.map((p) => (
                  <Chip key={p} label={p} onPress={() => (canUse ? void send(p) : setText(p))} />
                ))}
              </Row>
            </Card>
          ) : null}
          {active?.messages.map((m) => (
            <View key={m.id} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'stretch', maxWidth: m.role === 'user' ? '88%' : '100%' }}>
              {m.role === 'user' ? (
                <View style={{ backgroundColor: colors.primary, borderRadius: radius.lg, borderBottomRightRadius: 4, padding: space.md }}>
                  <Txt style={{ color: colors.primaryText }}>{m.content}</Txt>
                </View>
              ) : (
                <Card style={{ gap: space.sm }}>
                  <Row gap={6}>
                    <Icon name="sparkles" size={16} color={colors.accentText} />
                    <Txt variant="caption" color="textMuted">Engr. Tutor{m.provider ? ` · ${m.provider}` : ''}</Txt>
                  </Row>
                  <Markdown source={m.content} />
                  {m.verification ? (
                    <Banner
                      tone={m.verification.verdict === 'consistent' ? 'success' : m.verification.verdict === 'issues_found' ? 'warning' : 'info'}
                      title={`Gemini check: ${m.verification.verdict === 'consistent' ? 'calculations consistent' : m.verification.verdict === 'issues_found' ? 'issues found' : m.verification.verdict}`}
                      message={[...(m.verification.issues ?? []), m.verification.corrected_results].filter(Boolean).join(' ') || 'No issues reported.'}
                      icon="shield"
                    />
                  ) : null}
                </Card>
              )}
            </View>
          ))}
          {sending ? <Spinner label="Engr. Tutor is thinking…" /> : null}
          {error ? <Banner tone="danger" message={error} /> : null}
        </ScrollView>
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: l.gutter, paddingTop: space.sm, paddingBottom: (l.nav === 'bottom' ? 8 : insets.bottom) + space.sm }}>
          <View style={{ maxWidth: 900, width: '100%', alignSelf: 'center', gap: 6 }}>
            <Row gap={space.sm} align="flex-end">
              <TextInput
                testID="tutor-input"
                value={text}
                onChangeText={setText}
                placeholder={canUse ? 'Ask your civil engineering question…' : 'Connect to the internet and sign in to chat'}
                placeholderTextColor={colors.textMuted}
                multiline
                editable={canUse}
                accessibilityLabel="Message to the AI tutor"
                onKeyPress={(e: any) => {
                  if (Platform.OS === 'web' && e.nativeEvent.key === 'Enter' && !e.nativeEvent.shiftKey) {
                    e.preventDefault();
                    void send();
                  }
                }}
                style={{ flex: 1, minHeight: 48, maxHeight: 160, borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: radius.lg, paddingHorizontal: 14, paddingVertical: 12, fontFamily: fonts.regular, fontSize: 15.5, color: colors.text, backgroundColor: colors.background }}
              />
              <IconButton testID="tutor-send" icon="send" label="Send" onPress={() => void send()} disabled={!canUse || sending || !text.trim()} size={48} active />
            </Row>
            <Pressable onPress={() => setVerify(!verify)} accessibilityRole="checkbox" aria-checked={verify} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', minHeight: 32 }}>
              <View style={{ width: 20, height: 20, borderRadius: 5, borderWidth: 1.5, borderColor: verify ? colors.accent : colors.borderStrong, backgroundColor: verify ? colors.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {verify ? <Icon name="check" size={14} color="#06223A" strokeWidth={3} /> : null}
              </View>
              <Txt variant="small" color="textMuted">Independently verify calculations with Gemini</Txt>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
      <Dialog visible={historyOpen} onClose={() => setHistoryOpen(false)} title="Conversations">
        {historyList}
      </Dialog>
    </View>
  );
}
