import { createApp } from './app';
import { loadEnv } from './config/env';
import { createContext } from './context';

const env = loadEnv();
const ctx = createContext(env);
const app = createApp(ctx);
const server = app.listen(env.PORT, () => {
  const ai = ctx.ai.status();
  ctx.log.info(
    { port: env.PORT, authMode: env.AUTH_MODE, groq: ai.groq.configured, gemini: ai.gemini.configured },
    'Karylle CELE Exam API listening',
  );
});

const shutdown = () => {
  server.close(() => ctx.db.end().finally(() => process.exit(0)));
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
