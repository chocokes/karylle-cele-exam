import type { Difficulty, QuestionType, SubjectCode } from '../blueprint';
import type { Question } from '../schemas';
import { instantiateTemplate, type QuestionTemplate } from './engine';
import { HYDRO_GEO_TEMPLATES } from './hydro-geo';
import { MATH_SURVEY_TEMPLATES } from './math-survey';
import { STRUCTURAL_TEMPLATES } from './structural';

export * from './engine';

export const ALL_TEMPLATES: QuestionTemplate[] = [...STRUCTURAL_TEMPLATES, ...MATH_SURVEY_TEMPLATES, ...HYDRO_GEO_TEMPLATES];

export function getTemplate(id: string): QuestionTemplate | undefined {
  return ALL_TEMPLATES.find((t) => t.id === id);
}

export interface TemplateFilter {
  subject?: SubjectCode | null;
  topics?: string[];
  difficulty?: Difficulty | null;
  types?: QuestionType[];
}

export function filterTemplates(filter: TemplateFilter): QuestionTemplate[] {
  return ALL_TEMPLATES.filter(
    (t) =>
      (!filter.subject || t.subject === filter.subject) &&
      (!filter.topics?.length || filter.topics.includes(t.topic)) &&
      (!filter.difficulty || t.difficulty === filter.difficulty) &&
      (!filter.types?.length || filter.types.includes(t.type)),
  );
}

/**
 * Generates fresh deterministic questions (offline). Seeds are derived from `seedBase` so the same
 * call is reproducible while different seedBase values give new numbers.
 */
export function generateTemplateQuestions(
  filter: TemplateFilter,
  count: number,
  seedBase: number,
  timestamp?: string,
): Question[] {
  let pool = filterTemplates(filter);
  // Relax difficulty and type filters if nothing matches so offline practice still works.
  if (pool.length === 0) pool = filterTemplates({ subject: filter.subject, topics: filter.topics });
  if (pool.length === 0) pool = filterTemplates({ subject: filter.subject });
  if (pool.length === 0) return [];
  const out: Question[] = [];
  for (let i = 0; i < count; i++) {
    const t = pool[i % pool.length];
    out.push(instantiateTemplate(t, seedBase + i * 7919 + Math.floor(i / pool.length), { timestamp }));
  }
  return out;
}

/** A "similar question with different values" for a template-backed question. */
export function similarTemplateQuestion(q: Question, seed: number, timestamp?: string): Question | null {
  if (!q.templateId) return null;
  const t = getTemplate(q.templateId);
  if (!t) return null;
  let s = seed;
  if (s === q.templateSeed) s += 1;
  return instantiateTemplate(t, s, { timestamp });
}
