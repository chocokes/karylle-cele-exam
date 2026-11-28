import { Pressable, View } from 'react-native';
import {
  AI_QUESTION_LABEL,
  DIFFICULTY_LABELS,
  MISTAKE_LABELS,
  QUESTION_TYPE_LABELS,
  SUBJECT_MAP,
  topicName,
  type ChoiceLabel,
  type MistakeCategory,
  type Question,
} from '@karylle/shared';
import { useLayout } from '@/hooks/useLayout';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { Formula, MathText } from '../math/MathText';
import { Badge, Card, Col, Icon, Row, Txt } from '../ui';

export function ValidationBadge({ q }: { q: Question }) {
  const s = q.validation.status;
  const map: Record<string, [string, 'success' | 'warning' | 'danger' | 'neutral' | 'accent']> = {
    verified: ['Gemini-verified', 'success'],
    verified_deterministic: ['Math verified (calculator)', 'success'],
    pending: ['Not yet independently verified', 'neutral'],
    needs_review: ['Needs review', 'warning'],
    flagged: ['Flagged — answer disputed', 'danger'],
    rejected: ['Rejected', 'danger'],
  };
  const [label, tone] = map[s] ?? [s, 'neutral'];
  return <Badge label={label} tone={tone} icon={tone === 'success' ? 'shield' : tone === 'danger' ? 'mistakes' : 'info'} />;
}

export function QuestionMeta({ q, compact }: { q: Question; compact?: boolean }) {
  const { subject } = useTheme();
  return (
    <Row gap={6} wrap>
      <Badge label={AI_QUESTION_LABEL} tone="navy" />
      {!compact ? <ValidationBadge q={q} /> : null}
      <Row gap={4}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: subject[q.subject] }} />
        <Txt variant="caption" color="textMuted">{SUBJECT_MAP[q.subject].shortName}</Txt>
      </Row>
      <Txt variant="caption" color="textMuted">· {topicName(q.topic)}</Txt>
      {!compact ? <Txt variant="caption" color="textMuted">· {DIFFICULTY_LABELS[q.difficulty]} · {QUESTION_TYPE_LABELS[q.type]}</Txt> : null}
    </Row>
  );
}

export type ChoiceState = 'idle' | 'selected' | 'correct' | 'wrong' | 'dim';

export function ChoiceButton({ label, text, state, onPress, disabled, testID, shortcut }: { label: ChoiceLabel; text: string; state: ChoiceState; onPress?: () => void; disabled?: boolean; testID?: string; shortcut?: boolean }) {
  const { colors } = useTheme();
  const l = useLayout();
  const tone = {
    idle: { border: colors.border, bg: colors.surface, chip: colors.surfaceAlt, chipText: colors.text },
    selected: { border: colors.accent, bg: colors.accentSoft, chip: colors.accent, chipText: '#06223A' },
    correct: { border: colors.success, bg: colors.successSoft, chip: colors.success, chipText: '#fff' },
    wrong: { border: colors.danger, bg: colors.dangerSoft, chip: colors.danger, chipText: '#fff' },
    dim: { border: colors.border, bg: colors.surface, chip: colors.surfaceAlt, chipText: colors.textMuted },
  }[state];
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      aria-checked={state === 'selected' || state === 'correct'} aria-disabled={!!disabled}
      accessibilityLabel={`Choice ${label}: ${text}${state === 'correct' ? ' (correct answer)' : state === 'wrong' ? ' (your answer, incorrect)' : ''}`}
      style={(s: any) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        minHeight: l.isPhone ? 60 : 56,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: radius.lg,
        borderWidth: 2,
        borderColor: s.hovered && state === 'idle' && !disabled ? colors.borderStrong : tone.border,
        backgroundColor: tone.bg,
        opacity: state === 'dim' ? 0.7 : 1,
      })}
    >
      <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: tone.chip, alignItems: 'center', justifyContent: 'center' }}>
        {state === 'correct' ? (
          <Icon name="check" size={18} color="#fff" strokeWidth={2.6} />
        ) : state === 'wrong' ? (
          <Icon name="x" size={18} color="#fff" strokeWidth={2.6} />
        ) : (
          <Txt style={{ fontFamily: fonts.bold, color: tone.chipText }}>{label}</Txt>
        )}
      </View>
      <View style={{ flex: 1 }}>
        <MathText variant="body" selectable={false}>{text}</MathText>
      </View>
      {shortcut && !l.isPhone ? <Txt variant="caption" color="textMuted">{label.toLowerCase()}</Txt> : null}
    </Pressable>
  );
}

export function QuestionStem({ q, number, total }: { q: Question; number?: number; total?: number }) {
  return (
    <Col gap={space.sm}>
      {number ? <Txt variant="overline" color="accentText">Question {number}{total ? ` of ${total}` : ''}</Txt> : null}
      <MathText variant="question" testID="question-stem">{q.stem}</MathText>
    </Col>
  );
}

export function SolutionPanel({ q, selected, showMistake = true }: { q: Question; selected?: ChoiceLabel | null; showMistake?: boolean }) {
  const { colors } = useTheme();
  const sel = selected ? q.choices.find((c) => c.label === selected) : null;
  const wrong = sel && !sel.isCorrect;
  return (
    <Col gap={space.md} testID="solution-panel">
      {showMistake && wrong ? (
        <Card tone="alt" style={{ gap: 6, borderColor: colors.danger }}>
          <Row gap={6}>
            <Icon name="mistakes" size={18} color={colors.danger} />
            <Txt variant="smallStrong" color="danger">
              Likely mistake: {MISTAKE_LABELS[(sel!.mistakeCategory ?? 'conceptual') as MistakeCategory]}
            </Txt>
          </Row>
          {sel!.rationale ? <MathText variant="small">{`You chose ${sel!.label} (${sel!.text}). ${sel!.rationale}`}</MathText> : null}
        </Card>
      ) : null}
      {q.formula ? (
        <View style={{ gap: 4 }}>
          <Txt variant="overline" color="textMuted">Formula</Txt>
          <Card tone="alt" style={{ paddingVertical: space.md }}>
            <Formula tex={q.formula} size={19} />
          </Card>
        </View>
      ) : null}
      <View style={{ gap: 6 }}>
        <Txt variant="overline" color="textMuted">Step-by-step solution</Txt>
        {q.solution.steps.map((s, i) => (
          <Row key={i} align="flex-start" gap={10}>
            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
              <Txt variant="caption" color="accentText">{i + 1}</Txt>
            </View>
            <View style={{ flex: 1 }}>
              <MathText variant="body">{s}</MathText>
            </View>
          </Row>
        ))}
        <Row gap={6} style={{ marginTop: 4 }}>
          <Icon name="check" size={18} color={colors.success} strokeWidth={2.4} />
          <Txt variant="bodyStrong" color="success">Answer: {q.correct}. {q.solution.finalAnswer}</Txt>
        </Row>
      </View>
      <View style={{ gap: 4 }}>
        <Txt variant="overline" color="textMuted">Why it works</Txt>
        <MathText>{q.explanation}</MathText>
      </View>
      {q.commonMistakes.length ? (
        <View style={{ gap: 4 }}>
          <Txt variant="overline" color="textMuted">Common mistakes</Txt>
          {q.commonMistakes.map((m, i) => (
            <MathText key={i} variant="small">{`• ${m}`}</MathText>
          ))}
        </View>
      ) : null}
      <View style={{ gap: 2 }}>
        <Txt variant="overline" color="textMuted">Learning objective & sources</Txt>
        <Txt variant="small" color="textMuted">{q.learningObjective}</Txt>
        {q.sources.map((s, i) => (
          <Txt key={i} variant="caption" color="textMuted">
            {s.title}{s.detail ? ` — ${s.detail}` : ''}
          </Txt>
        ))}
        <Txt variant="caption" color="textMuted">Validation: {q.validation.notes ?? q.validation.status}</Txt>
      </View>
    </Col>
  );
}
