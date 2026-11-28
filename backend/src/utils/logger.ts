import pino from 'pino';

/** Structured logger. Secrets (keys, tokens, passwords, auth headers) are always redacted. */
export function createLogger(level: string) {
  return pino({
    level,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'headers.authorization',
        '*.password',
        '*.apiKey',
        '*.api_key',
        '*.accessToken',
        '*.refreshToken',
        '*.access_token',
        '*.refresh_token',
        'password',
        'apiKey',
      ],
      censor: '[redacted]',
    },
  });
}
export type Logger = ReturnType<typeof createLogger>;

/** Removes anything that looks like a credential from free-form error text before logging/returning it. */
export function scrubSecrets(text: string): string {
  return text
    .replace(/(gsk_|AIza)[A-Za-z0-9_-]{10,}/g, '[redacted-key]')
    .replace(/(key=)[^&\s"]+/gi, '$1[redacted]')
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[redacted]');
}
