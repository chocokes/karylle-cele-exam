import type { AiExplanation, ChoiceLabel, Difficulty, ExplanationLanguage, Question, QuestionType, SubjectCode } from '@karylle/shared';
import { putConversation, putQuestions, removeConversation, useData, type ConversationCache } from '@/database/store';
import { api } from './api';

/** Client wrappers for AI features. All requests go to the backend (keys never live in the app). */

export interface GenerationSummary {
  batchId: string;
  requested: number;
  generated: number;
  verified: number;
  flagged: number;
  needsReview: number;
  pending: number;
  rejected: number;
  duplicates: number;
  provider: string | null;
  fallbackUsed: boolean;
  errors: string[];
}

export async function aiStatus() {
  return api.request<{ providers: { groq: { configured: boolean; model: string }; gemini: { configured: boolean; model: string } }; routing: Record<string, string> }>('/api/ai/status');
}

export async function generateQuestions(input: { subject: SubjectCode; topic?: string; difficulty: Difficulty; types?: QuestionType[]; count: number; verify?: boolean }) {
  const res = await api.request<{ summary: GenerationSummary; questions: Question[] }>('/api/ai/generate', {
    method: 'POST',
    body: { verify: true, ...input },
    timeoutMs: 300_000,
  });
  await putQuestions(res.questions);
  return res;
}

/** Generates `total` questions in chunks (the API accepts ≤ 20 per call). */
export async function generateMany(input: { subject: SubjectCode; topic?: string; difficulty: Difficulty; types?: QuestionType[]; total: number }, onProgress?: (done: number) => void) {
  const all: Question[] = [];
  let remaining = input.total;
  while (remaining > 0) {
    const n = Math.min(5, remaining);
    const res = await generateQuestions({ ...input, count: n });
    all.push(...res.questions);
    remaining -= n;
    onProgress?.(all.length);
    if (res.summary.generated === 0) break;
  }
  return all;
}

export interface ExplainResponse {
  explanation: AiExplanation;
  provider: string;
  model: string;
  fallbackUsed: boolean;
}

export async function explainAnswer(q: Question, selected: ChoiceLabel | null, language: ExplanationLanguage, includeSimilar = true) {
  return api.request<ExplainResponse>('/api/ai/explain', {
    method: 'POST',
    body: { questionId: q.id, selected, language, includeSimilar, question: q },
    timeoutMs: 180_000,
  });
}

export async function similarQuestions(q: Question, count = 1) {
  const res = await api.request<{ source: 'template' | 'ai'; questions: Question[] }>('/api/ai/similar', { method: 'POST', body: { questionId: q.id, count }, timeoutMs: 120_000 });
  await putQuestions(res.questions);
  return res;
}

export async function verifyQuestion(id: string) {
  const res = await api.request<{ question: Question; validation: Question['validation']; review: any }>(`/api/ai/verify/${id}`, { method: 'POST', timeoutMs: 180_000 });
  if (res.question) await putQuestions([res.question]);
  return res;
}

export async function reviewQuestion(id: string, decision: 'verified' | 'rejected' | 'needs_review', note?: string) {
  const q = await api.request<Question>(`/api/questions/${id}/review`, { method: 'POST', body: { decision, note } });
  await putQuestions([q]);
  return q;
}

export async function aiUsage() {
  return api.request<{ windowDays: number; items: { provider: string; task: string; calls: number; ok: number; fallbacks: number; prompt_tokens: number; completion_tokens: number; avg_latency_ms: number }[] }>('/api/ai/usage');
}

/* ------------------------------------------------------------------------------------------------ Tutor */

export interface TutorConversation {
  id: string;
  title: string;
  language: string;
  updatedAt: string;
  messageCount?: number;
}

export async function listConversations(): Promise<TutorConversation[]> {
  const res = await api.request<{ items: TutorConversation[] }>('/api/tutor/conversations');
  return res.items;
}

export async function loadConversation(id: string): Promise<ConversationCache> {
  const res = await api.request<{ conversation: TutorConversation; messages: ConversationCache['messages'] }>(`/api/tutor/conversations/${id}`);
  const c: ConversationCache = { id, title: res.conversation.title, updatedAt: res.conversation.updatedAt, messages: res.messages };
  await putConversation(c);
  return c;
}

export async function sendTutorMessage(input: { conversationId?: string | null; message: string; language: ExplanationLanguage; verifyWithGemini?: boolean; questionId?: string }) {
  const res = await api.request<{ conversation: TutorConversation; userMessage: ConversationCache['messages'][number]; assistantMessage: ConversationCache['messages'][number]; fallbackUsed: boolean }>(
    '/api/tutor/messages',
    { method: 'POST', body: input, timeoutMs: 240_000 },
  );
  const prev = useData.getState().conversations[res.conversation.id];
  await putConversation({
    id: res.conversation.id,
    title: res.conversation.title,
    updatedAt: res.conversation.updatedAt,
    messages: [...(prev?.messages ?? []), res.userMessage, res.assistantMessage],
  });
  return res;
}

export async function deleteConversation(id: string) {
  await api.request(`/api/tutor/conversations/${id}`, { method: 'DELETE' });
  await removeConversation(id);
}
