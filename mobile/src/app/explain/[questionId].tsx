import { router, useLocalSearchParams } from 'expo-router';
import type { ChoiceLabel } from '@karylle/shared';
import { AiExplanationPanel } from '@/components/exam/AiExplanationPanel';
import { ChoiceButton, QuestionMeta, QuestionStem } from '@/components/exam/QuestionParts';
import { Button, Card, Col, EmptyState, Row, Screen } from '@/components/ui';
import { useData } from '@/database/store';
import { useLayout } from '@/hooks/useLayout';
import { space } from '@/theme/tokens';

/** AI explanation screen: the question, the student's answer and the AI teacher's explanation. */
export default function ExplainScreen() {
  const { questionId, selected } = useLocalSearchParams<{ questionId: string; selected?: string }>();
  const q = useData((s) => s.questions[questionId]);
  const l = useLayout();
  const sel = (selected && ['A', 'B', 'C', 'D'].includes(selected) ? selected : null) as ChoiceLabel | null;
  if (!q) return <Screen title="Explanation" onBack={() => router.back()}><EmptyState title="Question not found" /></Screen>;
  return (
    <Screen testID="explain-screen" overline="AI explanation" title="Why this is the answer" onBack={() => router.back()} maxWidth={l.isDesktop ? 1180 : 860}>
      <Col gap={space.lg} style={l.isDesktop ? { flexDirection: 'row', alignItems: 'flex-start' } : undefined}>
        <Card style={{ gap: space.md, flex: 1 }}>
          <QuestionMeta q={q} />
          <QuestionStem q={q} />
          <Col gap={6}>
            {q.choices.map((c) => (
              <ChoiceButton key={c.label} label={c.label} text={c.text} disabled state={c.label === q.correct ? 'correct' : c.label === sel ? 'wrong' : 'dim'} />
            ))}
          </Col>
          <Row gap={space.sm} wrap>
            <Button title="Ask the tutor about this" icon="tutor" variant="secondary" onPress={() => router.dismissTo({ pathname: '/tutor', params: { questionId: q.id } })} />
          </Row>
        </Card>
        <Col style={{ flex: 1.15 }}>
          <AiExplanationPanel q={q} selected={sel} />
        </Col>
      </Col>
    </Screen>
  );
}
