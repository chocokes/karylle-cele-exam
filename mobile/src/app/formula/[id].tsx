import { router, useLocalSearchParams } from 'expo-router';
import { SUBJECT_MAP, favoriteRecordId, formulaExample, getFormula, topicName } from '@karylle/shared';
import { DataTable } from '@/components/charts/Charts';
import { Formula, MathText } from '@/components/math/MathText';
import { Badge, Button, Card, Col, EmptyState, Row, Screen, Txt } from '@/components/ui';
import { toggleFavorite, useData } from '@/database/store';
import { useLayout } from '@/hooks/useLayout';
import { space } from '@/theme/tokens';

export default function FormulaDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const f = getFormula(id);
  const l = useLayout();
  const fav = useData((s) => {
    const r = s.favorites[favoriteRecordId(s.userId ?? 'local', id)];
    return !!r && !r._deleted;
  });
  if (!f) return <Screen title="Formula" onBack={() => router.back()}><EmptyState title="Formula not found" /></Screen>;
  const ex = formulaExample(f);
  return (
    <Screen testID="formula-detail" overline={`${f.category} · ${SUBJECT_MAP[f.subject].shortName}`} title={f.name} onBack={() => router.back()} maxWidth={920}
      right={<Button title={fav ? 'Favorited' : 'Add to favorites'} icon="star" size="sm" variant={fav ? 'accent' : 'secondary'} onPress={() => void toggleFavorite(f.id)} />}>
      <Card style={{ gap: space.md, alignItems: 'flex-start' }}>
        <Txt variant="overline" color="textMuted">Equation</Txt>
        <Formula tex={f.equation} size={l.isPhone ? 21 : 26} testID="formula-equation" />
        <Badge label={`Result unit: ${f.resultUnit}`} tone="accent" />
      </Card>
      <Card style={{ gap: space.sm }}>
        <Txt variant="h3">Variables & SI units</Txt>
        <DataTable columns={[{ key: 's', label: 'Symbol', flex: 1 }, { key: 'm', label: 'Meaning', flex: 3 }, { key: 'u', label: 'SI unit', flex: 1.2 }]} rows={f.variables.map((v) => ({ s: v.symbol, m: v.meaning, u: v.unit }))} />
      </Card>
      <Card style={{ gap: space.sm }}>
        <Txt variant="h3">Application</Txt>
        <Txt>{f.application}</Txt>
        <Txt variant="small" color="textMuted">CELE topic: {topicName(f.topic)}</Txt>
      </Card>
      {ex ? (
        <Card style={{ gap: space.sm }} testID="formula-example">
          <Txt variant="h3">Example problem</Txt>
          <MathText>{ex.problem}</MathText>
          <Txt variant="overline" color="textMuted">Step-by-step solution</Txt>
          <Col gap={6}>
            {ex.steps.map((s, i) => (
              <MathText key={i}>{`${i + 1}. ${s}`}</MathText>
            ))}
          </Col>
          <Txt variant="bodyStrong" color="success">Answer: {ex.answer}</Txt>
        </Card>
      ) : null}
      <Card style={{ gap: 4 }}>
        <Txt variant="overline" color="textMuted">Reference</Txt>
        <Txt variant="small">{f.reference}</Txt>
      </Card>
      <Row gap={space.sm} wrap>
        <Button title="Practice this topic" icon="practice" onPress={() => router.dismissTo({ pathname: '/practice', params: { subject: f.subject, topic: f.topic } })} />
        <Button title="Ask the tutor" icon="tutor" variant="secondary" onPress={() => router.dismissTo('/tutor')} />
      </Row>
    </Screen>
  );
}
