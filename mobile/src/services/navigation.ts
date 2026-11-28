import { router } from 'expo-router';
import type { Recommendation } from '@karylle/shared';

/** Opens the screen that carries out a study recommendation. */
export function openRecommendation(r: Recommendation) {
  const a = r.action;
  switch (a.kind) {
    case 'practice_topic':
      return router.navigate({ pathname: '/practice', params: { subject: a.subject, topic: a.topic } });
    case 'mastery_test':
      return router.navigate({ pathname: '/practice', params: { subject: a.subject, topic: a.topic, count: '5', mode: 'mastery' } });
    case 'formulas':
      return router.navigate({ pathname: '/formulas', params: { topic: a.topic } });
    case 'review_mistakes':
      return router.navigate('/mistakes');
    case 'board_simulation':
      return router.navigate('/board');
    case 'start_subject':
      return router.navigate({ pathname: '/practice', params: { subject: a.subject } });
  }
}
