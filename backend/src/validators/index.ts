import { z } from 'zod';
import {
  DifficultySchema,
  ExplainRequestSchema,
  GenerateQuestionsRequestSchema,
  LoginRequestSchema,
  QuestionTypeSchema,
  RegisterRequestSchema,
  SubjectCodeSchema,
  SyncMutationSchema,
  TutorMessageRequestSchema,
  ValidationStatusSchema,
} from '@karylle/shared';
import { badRequest } from '../utils/http-error';

export function parse<S extends z.ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const r = schema.safeParse(data);
  if (!r.success) {
    throw badRequest(
      'Request validation failed',
      r.error.issues.slice(0, 20).map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return r.data;
}

export const LoginBody = LoginRequestSchema.extend({ deviceLabel: z.string().max(80).optional() });
export const RegisterBody = RegisterRequestSchema;
export const RefreshBody = z.object({ refreshToken: z.string().min(10).max(4000) });
export const LogoutBody = z.object({ refreshToken: z.string().max(4000).optional() });

export const QuestionListQuery = z.object({
  subject: SubjectCodeSchema.optional(),
  topic: z.string().max(20).optional(),
  difficulty: DifficultySchema.optional(),
  type: QuestionTypeSchema.optional(),
  status: ValidationStatusSchema.optional(),
  search: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const ReviewBody = z.object({
  decision: z.enum(['verified', 'rejected', 'needs_review']),
  note: z.string().max(2000).optional(),
});

export const UuidParam = z.object({ id: z.string().uuid() });
export const ExamParam = z.object({ examId: z.string().uuid() });

export const GenerateBody = GenerateQuestionsRequestSchema.extend({ count: z.number().int().min(1).max(20).default(5) });
export const ExplainBody = ExplainRequestSchema;
export const TutorBody = TutorMessageRequestSchema;
export const SimilarBody = z.object({ questionId: z.string().uuid(), count: z.number().int().min(1).max(5).default(1) });

export const PushBody = z.object({
  deviceId: z.string().min(4).max(80),
  platform: z.string().max(40).optional(),
  mutations: z.array(SyncMutationSchema).max(500),
  templateRefs: z.array(z.object({ templateId: z.string().max(80), seed: z.number().int() })).max(500).optional(),
});
export const PullQuery = z.object({
  cursor: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(1000).default(500),
});
