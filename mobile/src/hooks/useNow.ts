import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { nowMs, onClockOffsetChange } from '@/services/clock';

/**
 * Re-renders every `intervalMs` with the trusted current time. The value is always recomputed from the clock,
 * so it stays correct after the app is backgrounded (setInterval only triggers re-renders).
 */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(nowMs());
  useEffect(() => {
    const tick = () => setNow(nowMs());
    const id = setInterval(tick, intervalMs);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && tick());
    const off = onClockOffsetChange(tick);
    const vis = () => tick();
    if (typeof document !== 'undefined') document.addEventListener?.('visibilitychange', vis);
    return () => {
      clearInterval(id);
      sub.remove();
      off();
      if (typeof document !== 'undefined') document.removeEventListener?.('visibilitychange', vis);
    };
  }, [intervalMs]);
  return now;
}
