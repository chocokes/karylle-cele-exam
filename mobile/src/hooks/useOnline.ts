import { useNetworkState } from 'expo-network';
import { useEffect, useState } from 'react';
import { api } from '@/services/api';

/** Device connectivity (expo-network) combined with whether the backend answered recently. */
export function useOnline(): { online: boolean; serverReachable: boolean } {
  const net = useNetworkState();
  const [reachable, setReachable] = useState(api.reachable);
  useEffect(() => api.onReachableChange(setReachable), []);
  const online = net.isConnected !== false && net.isInternetReachable !== false;
  return { online, serverReachable: online && reachable };
}
