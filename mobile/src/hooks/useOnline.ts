import { useNetworkState } from 'expo-network';
import { useEffect, useState } from 'react';
import { api } from '@/services/api';

/** Device connectivity (expo-network) combined with whether the backend answered recently. */
export function useOnline(): { online: boolean; serverReachable: boolean } {
  const net = useNetworkState();
  const [reachable, setReachable] = useState(api.reachable);
  useEffect(() => api.onReachableChange(setReachable), []);
  // Only "connected" gates network features. isInternetReachable depends on Android's own Google connectivity probe
  // (VALIDATED), which fails behind captive portals and on networks that block that probe even when our backend is
  // reachable. Whether the backend answers is tracked separately from real requests (api.reachable).
  const online = net.isConnected !== false;
  return { online, serverReachable: online && reachable };
}
