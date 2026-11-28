import type { Request, Response } from 'express';
import type { AppContext } from '../context';
import { bearerToken } from '../middleware/auth';
import { LoginBody, LogoutBody, RefreshBody, RegisterBody, parse } from '../validators';

export const authController = (ctx: AppContext) => ({
  config: (_req: Request, res: Response) => {
    res.json({
      mode: ctx.env.AUTH_MODE,
      singleOwner: Boolean(ctx.env.OWNER_EMAIL),
      registrationOpen: true,
    });
  },
  register: async (req: Request, res: Response) => {
    const b = parse(RegisterBody, req.body);
    const result = await ctx.auth.register(b.email, b.password, b.displayName);
    res.status(result.confirmationRequired ? 202 : 201).json(result);
  },
  login: async (req: Request, res: Response) => {
    const b = parse(LoginBody, req.body);
    res.json(await ctx.auth.login(b.email, b.password, b.deviceLabel));
  },
  refresh: async (req: Request, res: Response) => {
    const b = parse(RefreshBody, req.body);
    res.json(await ctx.auth.refresh(b.refreshToken));
  },
  logout: async (req: Request, res: Response) => {
    const b = parse(LogoutBody, req.body ?? {});
    await ctx.auth.logout(b.refreshToken, bearerToken(req) ?? undefined);
    res.status(204).end();
  },
  me: async (req: Request, res: Response) => {
    const p = await ctx.db.query('select * from user_profiles where user_id = $1', [req.user!.id]);
    res.json({ user: req.user, profile: p.rows[0] ?? null });
  },
});
