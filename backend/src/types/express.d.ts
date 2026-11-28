import type { AuthUser } from '../services/auth.service';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      requestId?: string;
    }
  }
}
export {};
