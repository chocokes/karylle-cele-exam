import { AiExplanationSchema, type AiExplanation, type ChoiceLabel, type ExplanationLanguage, type Question } from '@karylle/shared';
import type { AiProviderService } from './ai-provider.service';
import { explanationMessages } from './ai-prompts';

export interface ExplanationResult {
  explanation: AiExplanation;
  provider: string;
  model: string;
  fallbackUsed: boolean;
}

/** AI teacher explanations for correct and incorrect answers (Groq primary, Gemini fallback). */
export class AiExplanationService {
  constructor(private ai: AiProviderService) {}

  async explain(userId: string, q: Question, selected: ChoiceLabel | null, language: ExplanationLanguage, includeSimilar: boolean): Promise<ExplanationResult> {
    const res = await this.ai.completeJson('explanation', explanationMessages(q, selected, language, includeSimilar), AiExplanationSchema, userId);
    // The verdict is a fact we know; never let the model contradict it.
    const verdict: AiExplanation['verdict'] = selected == null ? 'unanswered' : selected === q.correct ? 'correct' : 'incorrect';
    const explanation: AiExplanation = {
      ...res.data,
      verdict,
      likely_mistake: verdict === 'correct' ? null : res.data.likely_mistake,
      similar_question: includeSimilar ? res.data.similar_question : null,
    };
    return { explanation, provider: res.provider, model: res.model, fallbackUsed: res.fallbackUsed };
  }
}
