import type { Question } from '../schemas';
import { ALL_TEMPLATES, instantiateTemplate } from '../templates';
import { buildConceptualQuestions } from './conceptual';

export const SEED_INSTANCES_PER_TEMPLATE = 3;
export const SEED_BANK_VERSION = 1;

let cache: Question[] | null = null;

/** The starter question bank bundled with the app and inserted into PostgreSQL by the seed script. */
export function buildSeedBank(): Question[] {
  if (cache) return cache;
  const out: Question[] = [];
  const hashes = new Set<string>();
  for (const t of ALL_TEMPLATES) {
    let made = 0;
    for (let s = 1; made < SEED_INSTANCES_PER_TEMPLATE && s < 200; s++) {
      const q = instantiateTemplate(t, s);
      if (hashes.has(q.contentHash)) continue;
      hashes.add(q.contentHash);
      out.push(q);
      made++;
    }
  }
  out.push(...buildConceptualQuestions());
  cache = out;
  return out;
}

export { buildConceptualQuestions };
