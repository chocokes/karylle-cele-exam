import type { NextFunction, Request, Response } from 'express';
import type { AuthService } from '../services/auth.service';
import { unauthorized } from '../utils/http-error';

export function bearerToken(req: Request): string | null {
  const h = req.headers.authorization;
  if (!h || !h.startsWith('Bearer ')) return null;
  return h.slice(7).trim() || null;
}

export function requireAuth(auth: AuthService) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const token = bearerToken(req);
    if (!token) return next(unauthorized());
    try {
      req.user = await auth.authenticate(token);
      next();
    } catch (err) {
      next(err);
    }
  };
}
