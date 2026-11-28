import type { Request, Response } from 'express';
import type { AppContext } from '../context';
import { PullQuery, PushBody, parse } from '../validators';

export const syncController = (ctx: AppContext) => ({
  push: async (req: Request, res: Response) => {
    const b = parse(PushBody, req.body);
    res.json(await ctx.sync.push(req.user!.id, b));
  },
  pull: async (req: Request, res: Response) => {
    const q = parse(PullQuery, req.query);
    res.json(await ctx.sync.pull(req.user!.id, q.cursor, q.limit));
  },
  status: async (req: Request, res: Response) => {
    res.json(await ctx.sync.status(req.user!.id));
  },
});
