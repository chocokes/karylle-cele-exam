import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { FORMULA_CATEGORIES, favoriteRecordId, searchFormulas, topicName, type FormulaCategory } from '@karylle/shared';
import { Formula } from '@/components/math/MathText';
import { Badge, Card, Chip, Grid, IconButton, Row, Screen, TextField, Txt } from '@/components/ui';
import { toggleFavorite, useData } from '@/database/store';
import { useLayout } from '@/hooks/useLayout';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

export default function Formulas() {
  const params = useLocalSearchParams<{ topic?: string }>();
  const l = useLayout();
  const { subject } = useTheme();
  const favorites = useData((s) => s.favorites);
  const userId = useData((s) => s.userId);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<FormulaCategory | 'favorites' | null>(null);
  const [topic, setTopic] = useState<string | null>(params.topic ?? null);
  useEffect(() => setTopic(params.topic ?? null), [params.topic]);
  const isFav = (id: string) => {
    const f = favorites[favoriteRecordId(userId ?? 'local', id)];
    return !!f && !f._deleted;
  };
  const list = useMemo(
    () =>
      searchFormulas(q, cat && cat !== 'favorites' ? cat : null).filter((f) => (cat === 'favorites' ? isFav(f.id) : true) && (!topic || f.topic === topic)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, cat, topic, favorites],
  );
  const grouped = useMemo(() => {
    const m = new Map<string, typeof list>();
    for (const f of list) {
      if (!m.has(f.category)) m.set(f.category, []);
      m.get(f.category)!.push(f);
    }
    return [...m.entries()];
  }, [list]);

  return (
    <Screen testID="formulas-screen" overline="Works offline" title="Formula Library" subtitle="Searchable engineering formulas with variables, SI units, applications and step-by-step worked examples.">
      <Card style={{ gap: space.md }}>
        <TextField testID="formula-search" placeholder="Search formulas (e.g. deflection, Manning, effective stress)" value={q} onChangeText={setQ} />
        <Row gap={space.sm} wrap>
          <Chip label="All" selected={!cat} onPress={() => setCat(null)} />
          <Chip label="★ Favorites" selected={cat === 'favorites'} onPress={() => setCat('favorites')} />
          {FORMULA_CATEGORIES.map((c) => (
            <Chip key={c} label={c} selected={cat === c} onPress={() => setCat(c)} />
          ))}
        </Row>
        {topic ? (
          <Row gap={space.sm}>
            <Badge label={`Topic: ${topicName(topic)}`} tone="accent" />
            <Chip label="Clear topic" onPress={() => { setTopic(null); router.setParams({ topic: undefined }); }} />
          </Row>
        ) : null}
        <Txt variant="small" color="textMuted" testID="formula-count">{list.length} formulas</Txt>
      </Card>
      {grouped.map(([category, items]) => (
        <View key={category} style={{ gap: space.sm }}>
          <Txt variant="h2">{category}</Txt>
          <Grid minItemWidth={300} columns={l.isDesktop ? 3 : 2} gap={space.md}>
            {items.map((f) => (
              <Card key={f.id} onPress={() => router.navigate({ pathname: '/formula/[id]', params: { id: f.id } })} style={{ gap: space.sm, minHeight: 170 }} testID={`formula-${f.id}`} accessibilityLabel={`Formula: ${f.name}`}>
                <Row justify="space-between" align="flex-start">
                  <Row gap={6} style={{ flex: 1 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: subject[f.subject] }} />
                    <Txt variant="bodyStrong" style={{ flex: 1 }} numberOfLines={2}>{f.name}</Txt>
                  </Row>
                  <IconButton icon="star" label={isFav(f.id) ? 'Remove favorite' : 'Add favorite'} active={isFav(f.id)} size={34} onPress={() => void toggleFavorite(f.id)} />
                </Row>
                <View style={{ flex: 1, justifyContent: 'center' }}>
                  <Formula tex={f.equation} size={l.isPhone ? 17 : 18} />
                </View>
                <Txt variant="caption" color="textMuted" numberOfLines={2}>{f.application}</Txt>
              </Card>
            ))}
          </Grid>
        </View>
      ))}
    </Screen>
  );
}
