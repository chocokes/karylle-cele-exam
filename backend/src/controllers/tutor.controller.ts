import type { Request, Response } from 'express';
import type { AppContext } from '../context';
import { serviceUnavailable } from '../utils/http-error';
import { TutorBody, UuidParam, parse } from '../validators';

export const tutorController = (ctx: AppContext) => ({
  list: async (req: Request, res: Response) => {
    res.json({ items: await ctx.tutor.listConversations(req.user!.id) });
  },
  get: async (req: Request, res: Response) => {
    const { id } = parse(UuidParam, req.params);
    res.json(await ctx.tutor.getConversation(req.user!.id, id));
  },
  remove: async (req: Request, res: Response) => {
    const { id } = parse(UuidParam, req.params);
    await ctx.tutor.deleteConversation(req.user!.id, id);
    res.status(204).end();
  },
  send: async (req: Request, res: Response) => {
    const b = parse(TutorBody, req.body);
    if (!ctx.ai.isAvailable('tutor')) throw serviceUnavailable('The AI Tutor is not configured on the server (GROQ_API_KEY / GEMINI_API_KEY).', 'ai_not_configured');
    res.json(await ctx.tutor.sendMessage(req.user!.id, b));
  },
});
