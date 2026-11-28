/**
 * Live integration check for the AI providers using the keys in backend/.env.
 *   npm run ai:check -w backend
 * Makes one small call per route (Groq JSON generation, Groq text, Gemini JSON verification) and reports
 * status, model and latency. Keys are never printed.
 */
import { z } from 'zod';
import { buildAiConfig } from '../config/ai.config';
import { loadEnv } from '../config/env';
import { AiProviderService } from '../services/ai-provider.service';
import { GeminiService } from '../services/gemini.service';
import { GroqService } from '../services/groq.service';

const env = loadEnv();
const cfg = buildAiConfig(env);
const ai = new AiProviderService(cfg, new GroqService(cfg), new GeminiService(cfg), null);

async function step(name: string, fn: () => Promise<string>) {
  const t = Date.now();
  try {
    const detail = await fn();
    console.log(`✔ ${name} (${Date.now() - t} ms) ${detail}`);
    return true;
  } catch (e) {
    console.log(`✘ ${name}: ${(e as Error).message}`);
    return false;
  }
}

const status = ai.status();
console.log(`Groq configured: ${status.groq.configured} (${status.groq.model}); Gemini configured: ${status.gemini.configured} (${status.gemini.model})`);
const ok: boolean[] = [];
if (status.groq.configured) {
  ok.push(
    await step('Groq JSON (question_generation route)', async () => {
      const r = await ai.completeJson(
        'question_generation',
        [{ role: 'user', content: 'Return JSON {"answer": number} where answer is the maximum moment in kN·m of a 6 m simply supported beam with 10 kN/m UDL.' }],
        z.object({ answer: z.number() }),
        null,
      );
      return `provider=${r.provider} model=${r.model} answer=${r.data.answer}`;
    }),
  );
  ok.push(
    await step('Groq text (tutor route)', async () => {
      const r = await ai.complete('tutor', [{ role: 'user', content: 'In one sentence, what is effective stress?' }], null);
      return `provider=${r.provider} "${r.text.slice(0, 80)}…"`;
    }),
  );
}
if (status.gemini.configured) {
  ok.push(
    await step('Gemini JSON (quality_verification route)', async () => {
      const r = await ai.completeJson(
        'quality_verification',
        [{ role: 'user', content: 'Return JSON {"agrees": boolean} — is wL^2/8 the maximum moment of a simply supported beam under full UDL?' }],
        z.object({ agrees: z.boolean() }),
        null,
      );
      return `provider=${r.provider} model=${r.model} agrees=${r.data.agrees}`;
    }),
  );
}
if (!status.groq.configured && !status.gemini.configured) console.log('No AI keys configured. Add GROQ_API_KEY and GEMINI_API_KEY to backend/.env.');
process.exit(ok.every(Boolean) && ok.length ? 0 : 1);
