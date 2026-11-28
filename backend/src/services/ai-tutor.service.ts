import { z } from 'zod';
import type { TutorMessageRequest } from '@karylle/shared';
import type { Db } from '../db/pool';
import { getQuestion } from '../db/question-repo';
import { notFound } from '../utils/http-error';
import type { ChatMessage } from './ai-errors';
import type { AiProviderService } from './ai-provider.service';
import { tutorSystemPrompt, tutorVerificationMessages } from './ai-prompts';

const VerificationSchema = z.object({
  verdict: z.enum(['consistent', 'issues_found', 'uncertain']),
  issues: z.array(z.string()).max(20).default([]),
  corrected_results: z.string().nullable().optional(),
  confidence: z.number().min(0).max(1).default(0.5),
});

export interface TutorMessageRow {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  provider: string | null;
  model: string | null;
  verification: unknown;
  createdAt: string;
}

function mapMessage(r: any): TutorMessageRow {
  return {
    id: r.id,
    conversationId: r.conversation_id,
    role: r.role,
    content: r.content,
    provider: r.provider,
    model: r.model,
    verification: r.verification,
    createdAt: new Date(r.created_at).toISOString(),
  };
}

function mapConversation(r: any) {
  return {
    id: r.id,
    title: r.title,
    language: r.language,
    questionId: r.question_id,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
    messageCount: r.message_count ?? undefined,
  };
}

export class AiTutorService {
  constructor(
    private db: Db,
    private ai: AiProviderService,
  ) {}

  async listConversations(userId: string) {
    const res = await this.db.query(
      `select c.*, (select count(*)::int from ai_tutor_messages m where m.conversation_id = c.id) as message_count
       from ai_tutor_conversations c where c.user_id = $1 and not c.deleted order by c.updated_at desc limit 100`,
      [userId],
    );
    return res.rows.map(mapConversation);
  }

  async getConversation(userId: string, id: string) {
    const c = await this.db.query('select * from ai_tutor_conversations where id = $1 and user_id = $2 and not deleted', [id, userId]);
    if (!c.rowCount) throw notFound('Conversation not found');
    const m = await this.db.query('select * from ai_tutor_messages where conversation_id = $1 order by created_at, id', [id]);
    return { conversation: mapConversation(c.rows[0]), messages: m.rows.map(mapMessage) };
  }

  async deleteConversation(userId: string, id: string) {
    const r = await this.db.query('update ai_tutor_conversations set deleted = true, updated_at = now() where id = $1 and user_id = $2', [id, userId]);
    if (!r.rowCount) throw notFound('Conversation not found');
  }

  async sendMessage(userId: string, req: TutorMessageRequest) {
    let conversationId = req.conversationId ?? null;
    if (conversationId) {
      const c = await this.db.query('select id from ai_tutor_conversations where id = $1 and user_id = $2 and not deleted', [conversationId, userId]);
      if (!c.rowCount) throw notFound('Conversation not found');
    } else {
      const title = req.message.replace(/\s+/g, ' ').trim().slice(0, 70);
      const c = await this.db.query(
        'insert into ai_tutor_conversations (user_id, title, language, question_id) values ($1,$2,$3,$4) returning id',
        [userId, title || 'New conversation', req.language, req.questionId ?? null],
      );
      conversationId = c.rows[0].id as string;
    }
    const history = await this.db.query(
      'select role, content from ai_tutor_messages where conversation_id = $1 order by created_at desc, id desc limit 20',
      [conversationId],
    );
    const messages: ChatMessage[] = [{ role: 'system', content: tutorSystemPrompt(req.language) }];
    if (req.questionId) {
      const q = await getQuestion(this.db, req.questionId, userId);
      if (q) {
        messages.push({
          role: 'system',
          content: `Context — the student is asking about this practice question:\n${q.stem}\nChoices: ${q.choices.map((c) => `${c.label}. ${c.text}`).join(' | ')}\nAnswer key: ${q.correct}\nStored solution: ${q.solution.steps.join(' / ')}`,
        });
      }
    }
    for (const h of history.rows.reverse()) messages.push({ role: h.role, content: h.content });
    messages.push({ role: 'user', content: req.message });

    const userMsg = await this.db.query(
      'insert into ai_tutor_messages (conversation_id, role, content) values ($1, $2, $3) returning *',
      [conversationId, 'user', req.message],
    );
    const reply = await this.ai.complete('tutor', messages, userId);
    let verification: unknown = null;
    if (req.verifyWithGemini) {
      try {
        const v = await this.ai.completeJson('math_verification', tutorVerificationMessages(req.message, reply.text), VerificationSchema, userId);
        verification = { ...v.data, provider: v.provider, model: v.model };
      } catch (err) {
        verification = { verdict: 'unavailable', issues: [(err as Error).message.slice(0, 200)] };
      }
    }
    const assistant = await this.db.query(
      'insert into ai_tutor_messages (conversation_id, role, content, provider, model, verification) values ($1,$2,$3,$4,$5,$6) returning *',
      [conversationId, 'assistant', reply.text, reply.provider, reply.model, verification ? JSON.stringify(verification) : null],
    );
    await this.db.query('update ai_tutor_conversations set updated_at = now(), language = $2 where id = $1', [conversationId, req.language]);
    const conv = await this.db.query('select * from ai_tutor_conversations where id = $1', [conversationId]);
    return {
      conversation: mapConversation(conv.rows[0]),
      userMessage: mapMessage(userMsg.rows[0]),
      assistantMessage: mapMessage(assistant.rows[0]),
      fallbackUsed: reply.fallbackUsed,
    };
  }
}
