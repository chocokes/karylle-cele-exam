import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { MISTAKE_LABELS, type AiExplanation, type ChoiceLabel, type ExplanationLanguage, type Question } from '@karylle/shared';
import { useData, updateProfile } from '@/database/store';
import { useOnline } from '@/hooks/useOnline';
import { explainAnswer } from '@/services/ai';
import { ApiError } from '@/services/api';
import { useSession } from '@/services/session';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Formula, MathText } from '../math/MathText';
import { Badge, Banner, Button, Card, Col, Icon, Row, Segmented, Spinner, Txt } from '../ui';
import { SolutionPanel } from './QuestionParts';

const cache = new Map<string, { data: AiExplanation; provider: string; fallbackUsed: boolean }>();

/**
 * AI Civil Engineering teacher explanation for the student's selected answer (Groq, Gemini fallback).
 * Offline or without AI configured, it shows the stored step-by-step solution, clearly labeled.
 */
export function AiExplanationPanel({ q, selected, auto = true, onPracticeSimilar }: { q: Question; selected: ChoiceLabel | null; auto?: boolean; onPracticeSimilar?: (sq: NonNullable<AiExplanation['similar_question']>) => void }) {
  const { colors } = useTheme();
  const { online } = useOnline();
  const status = useSession((s) => s.status);
  const lang = useData((s) => s.profile?.language ?? 'en');
  const [language, setLanguage] = useState<ExplanationLanguage>(lang);
  const key = `${q.id}:${selected}:${language}`;
  const [data, setData] = useState(cache.get(key) ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSimilarAnswer, setShowSimilarAnswer] = useState(false);
  const canAi = online && status === 'signedIn';

  const load = async () => {
    if (cache.has(key)) return setData(cache.get(key)!);
    setLoading(true);
    setError(null);
    try {
      const r = await explainAnswer(q, selected, language);
      const v = { data: r.explanation, provider: r.provider, fallbackUsed: r.fallbackUsed };
      cache.set(key, v);
      setData(v);
    } catch (e) {
      const err = e as ApiError;
      setError(err.code === 'ai_not_configured' ? 'AI is not configured on your server yet (add GROQ_API_KEY / GEMINI_API_KEY). Showing the stored solution.' : `${err.message} Showing the stored solution.`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setData(cache.get(key) ?? null);
    setShowSimilarAnswer(false);
    if (auto && canAi && !cache.has(key)) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, canAi]);

  const verdict = selected == null ? 'unanswered' : selected === q.correct ? 'correct' : 'incorrect';
  const e = data?.data;
  return (
    <Col gap={space.md} testID="ai-explanation">
      <Row justify="space-between" wrap gap={space.sm}>
        <Row gap={8}>
          <Icon name="sparkles" size={20} color={colors.accentText} />
          <Txt variant="h3">AI Civil Engineering Teacher</Txt>
        </Row>
        <Segmented
          testID="lang-toggle"
          value={language}
          onChange={(v) => {
            setLanguage(v);
            void updateProfile({ language: v });
          }}
          options={[
            { value: 'en', label: 'English' },
            { value: 'fil', label: 'Filipino' },
          ]}
        />
      </Row>
      <Banner
        tone={verdict === 'correct' ? 'success' : verdict === 'incorrect' ? 'danger' : 'warning'}
        title={verdict === 'correct' ? `Correct — ${q.correct}` : verdict === 'incorrect' ? `Your answer ${selected} is incorrect. The correct answer is ${q.correct}.` : `Not answered. The correct answer is ${q.correct}.`}
        message={e?.headline ?? q.solution.finalAnswer}
        icon={verdict === 'correct' ? 'check' : 'mistakes'}
      />
      {loading ? <Spinner label="Your AI teacher is preparing an explanation…" /> : null}
      {error ? <Banner tone="warning" message={error} /> : null}
      {!canAi && !e ? <Txt variant="small" color="textMuted">AI explanations need internet and a signed-in account. Below is the stored solution for this question.</Txt> : null}
      {e ? (
        <Card style={{ gap: space.md }}>
          <Row gap={6} wrap>
            <Badge label={`AI explanation · ${data!.provider === 'groq' ? 'Groq' : 'Gemini'}${data!.fallbackUsed ? ' (fallback)' : ''}`} tone="accent" icon="sparkles" />
            {e.likely_mistake ? <Badge label={`Likely mistake: ${MISTAKE_LABELS[e.likely_mistake.category]}`} tone="danger" /> : null}
          </Row>
          {verdict !== 'correct' ? <Section title="About your answer" body={e.selected_answer_analysis} /> : null}
          <Section title={verdict === 'correct' ? 'Why it is correct' : 'Why the correct answer is right'} body={e.why_correct} />
          {e.likely_mistake ? <Section title="Your likely mistake" body={e.likely_mistake.description} /> : null}
          {e.formula ? (
            <View style={{ gap: 4 }}>
              <Txt variant="overline" color="textMuted">Formula</Txt>
              <Card tone="alt"><Formula tex={e.formula} /></Card>
              <MathText variant="small">{e.formula_explanation}</MathText>
            </View>
          ) : null}
          <View style={{ gap: 4 }}>
            <Txt variant="overline" color="textMuted">Complete solution</Txt>
            {e.solution_steps.map((s, i) => (
              <MathText key={i}>{`${i + 1}. ${s}`}</MathText>
            ))}
          </View>
          <Section title="Engineering principle" body={e.engineering_principle} />
          <Section title="Learning tip" body={e.learning_tip} />
          {e.similar_question ? (
            <Card tone="alt" style={{ gap: 6 }}>
              <Txt variant="overline" color="accentText">Similar question for practice (original AI-generated)</Txt>
              <MathText>{e.similar_question.stem}</MathText>
              {e.similar_question.choices.map((c, i) => (
                <MathText key={i} variant="small">{`${'ABCD'[i]}. ${c}`}</MathText>
              ))}
              {showSimilarAnswer ? (
                <MathText variant="small" color={colors.success}>{`Answer: ${'ABCD'[e.similar_question.correct_index]}. ${e.similar_question.brief_solution}`}</MathText>
              ) : (
                <Row gap={space.sm} wrap>
                  <Button title="Show answer" size="sm" variant="secondary" onPress={() => setShowSimilarAnswer(true)} />
                  {onPracticeSimilar ? <Button title="Practice it" size="sm" onPress={() => onPracticeSimilar(e.similar_question!)} /> : null}
                </Row>
              )}
            </Card>
          ) : null}
        </Card>
      ) : null}
      {!e && canAi && !loading ? <Button testID="ai-explain-btn" title="Get AI explanation" icon="sparkles" onPress={() => void load()} /> : null}
      <Card style={{ gap: space.sm }}>
        <Row gap={6}>
          <Icon name="book" size={18} color={colors.textMuted} />
          <Txt variant="smallStrong" color="textMuted">Stored solution {e ? '(reference)' : '(available offline)'}</Txt>
        </Row>
        <SolutionPanel q={q} selected={selected} />
      </Card>
    </Col>
  );
}

function Section({ title, body }: { title: string; body: string }) {
  if (!body) return null;
  return (
    <View style={{ gap: 4 }}>
      <Txt variant="overline" color="textMuted">{title}</Txt>
      <MathText>{body}</MathText>
    </View>
  );
}
