import { useMemo } from 'react';
import {
  buildRecommendations,
  collectAnswerEvents,
  computeReadiness,
  computeSubjectStats,
  computeTopicStats,
  localDateKey,
  studyStreak,
  weakestAndStrongest,
  type Question,
} from '@karylle/shared';
import { liveValues, useData } from '@/database/store';
import { nowIso } from '@/services/clock';

/** All dashboard/analytics numbers, computed locally so they work offline. */
export function useAnalytics() {
  const questions = useData((s) => s.questions);
  const sessions = useData((s) => s.sessions);
  const answers = useData((s) => s.answers);
  const attempts = useData((s) => s.attempts);
  const mistakes = useData((s) => s.mistakes);
  const exams = useData((s) => s.exams);
  return useMemo(() => {
    const qmap = new Map(Object.entries(questions)) as Map<string, Question>;
    const sess = liveValues(sessions);
    const events = collectAnswerEvents(qmap, sess, liveValues(answers), liveValues(attempts));
    const topicStats = computeTopicStats(events);
    const subjectStats = computeSubjectStats(events);
    const readiness = computeReadiness(events);
    const days = new Set(events.map((e) => localDateKey(e.at)));
    const streak = studyStreak(days, localDateKey(nowIso()));
    const liveMistakes = liveValues(mistakes);
    const examList = liveValues(exams).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const hasFull = examList.some((e) => e.kind === 'full_board' && e.status === 'completed');
    const recommendations = buildRecommendations(topicStats, liveMistakes, hasFull);
    const answered = events.filter((e) => !e.unanswered);
    const correct = events.filter((e) => e.correct).length;
    const timed = events.filter((e) => e.timeSpentSeconds > 0);
    const today = localDateKey(nowIso());
    return {
      events,
      topicStats,
      subjectStats,
      readiness,
      streak,
      recommendations,
      mistakes: liveMistakes,
      openMistakes: liveMistakes.filter((m) => !m.mastered),
      exams: examList,
      totalAnswered: answered.length,
      overallAverage: events.length ? Math.round((correct / events.length) * 1000) / 10 : null,
      averageTimeSeconds: timed.length ? Math.round(timed.reduce((a, e) => a + e.timeSpentSeconds, 0) / timed.length) : null,
      answeredToday: events.filter((e) => localDateKey(e.at) === today).length,
      ...weakestAndStrongest(subjectStats),
    };
  }, [questions, sessions, answers, attempts, mistakes, exams]);
}
