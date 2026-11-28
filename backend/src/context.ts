import { buildAiConfig } from './config/ai.config';
import type { Env } from './config/env';
import { createPool, type Db } from './db/pool';
import type { FetchLike } from './services/ai-errors';
import { AiExplanationService } from './services/ai-explanation.service';
import { AiProviderService } from './services/ai-provider.service';
import { AiQuestionGeneratorService } from './services/ai-question-generator.service';
import { AiTutorService } from './services/ai-tutor.service';
import { AiValidationService } from './services/ai-validation.service';
import { AuthService } from './services/auth.service';
import { GeminiService } from './services/gemini.service';
import { GroqService } from './services/groq.service';
import { SyncService } from './services/sync.service';
import { createLogger, type Logger } from './utils/logger';

export interface AppContext {
  env: Env;
  db: Db;
  log: Logger;
  auth: AuthService;
  ai: AiProviderService;
  generator: AiQuestionGeneratorService;
  validator: AiValidationService;
  explainer: AiExplanationService;
  tutor: AiTutorService;
  sync: SyncService;
}

export interface ContextOverrides {
  db?: Db;
  groqFetch?: FetchLike;
  geminiFetch?: FetchLike;
  authFetch?: FetchLike;
  logger?: Logger;
}

export function createContext(env: Env, o: ContextOverrides = {}): AppContext {
  const log = o.logger ?? createLogger(env.LOG_LEVEL);
  const db = o.db ?? createPool(env.DATABASE_URL, env.DATABASE_SSL);
  const aiCfg = buildAiConfig(env);
  const ai = new AiProviderService(aiCfg, new GroqService(aiCfg, o.groqFetch), new GeminiService(aiCfg, o.geminiFetch), db, log);
  return {
    env,
    db,
    log,
    auth: new AuthService(env, db, o.authFetch),
    ai,
    generator: new AiQuestionGeneratorService(db, ai, log),
    validator: new AiValidationService(ai),
    explainer: new AiExplanationService(ai),
    tutor: new AiTutorService(db, ai),
    sync: new SyncService(db),
  };
}
