import { useEffect, useState } from 'react';
import { api } from '@/services/api';

/** Browser connectivity (navigator.onLine + events) combined with backend reachability. */
export function useOnline(): { online: boolean; serverReachable: boolean } {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [reachable, setReachable] = useState(api.reachable);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    const off = api.onReachableChange(setReachable);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
      off();
    };
  }, []);
  return { online, serverReachable: online && reachable };
}
