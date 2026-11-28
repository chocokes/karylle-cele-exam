import type { Request, Response } from 'express';
import type { AppContext } from '../context';
import { answerReviewPdf, examReportPdf } from '../services/report.service';
import { ExamParam, parse } from '../validators';

function sendPdf(res: Response, buf: Buffer, filename: string) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(buf);
}

export const reportsController = (ctx: AppContext) => ({
  examSummary: async (req: Request, res: Response) => {
    const { examId } = parse(ExamParam, req.params);
    sendPdf(res, await examReportPdf(ctx.db, req.user!.id, examId), `karylle-cele-report-${examId.slice(0, 8)}.pdf`);
  },
  answerReview: async (req: Request, res: Response) => {
    const { examId } = parse(ExamParam, req.params);
    sendPdf(res, await answerReviewPdf(ctx.db, req.user!.id, examId), `karylle-cele-answer-review-${examId.slice(0, 8)}.pdf`);
  },
});
