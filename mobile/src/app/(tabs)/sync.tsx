import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Badge, Banner, Button, Card, Col, KeyValue, ListRow, Row, Screen, Txt, Icon } from '@/components/ui';
import { useData } from '@/database/store';
import { useOnline } from '@/hooks/useOnline';
import { api } from '@/services/api';
import { getClockOffset } from '@/services/clock';
import { useSession } from '@/services/session';
import { syncNow } from '@/services/sync';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

interface ServerStatus {
  devices: { deviceId: string; platform: string | null; lastSyncAt: string | null }[];
  counts: Record<string, number>;
  lastMutationAt: string | null;
  totalMutations: number;
}

export default function SyncScreen() {
  const meta = useData((s) => s.meta);
  const outbox = useData((s) => s.outbox);
  const refs = useData((s) => s.templateRefs);
  const status = useSession((s) => s.status);
  const { online, serverReachable } = useOnline();
  const { colors } = useTheme();
  const [server, setServer] = useState<ServerStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    if (status !== 'signedIn') return;
    try {
      setServer(await api.request<ServerStatus>('/api/sync/status'));
    } catch {
      /* offline */
    }
  };
  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, meta.lastSyncAt]);

  const byEntity = outbox.reduce<Record<string, number>>((acc, m) => ((acc[m.entity] = (acc[m.entity] ?? 0) + 1), acc), {});
  const label = !online ? 'Offline' : status !== 'signedIn' ? 'Not signed in' : meta.status === 'syncing' ? 'Syncing…' : meta.status === 'error' ? 'Sync error' : !serverReachable ? 'Server unreachable' : outbox.length ? 'Changes pending' : 'Up to date';
  const tone = label === 'Up to date' ? 'success' : label === 'Syncing…' ? 'accent' : 'warning';

  return (
    <Screen testID="sync-screen" overline="Cross-device synchronization" title="Device Sync Status" subtitle="Study on your phone, continue on your tablet, take a full mock exam on your laptop." maxWidth={900}>
      <Card style={{ gap: space.md }}>
        <Row justify="space-between" wrap>
          <Row gap={8}>
            <Icon name={online ? 'cloud' : 'wifiOff'} size={22} color={colors.accentText} />
            <Txt variant="h2">{label}</Txt>
          </Row>
          <Badge label={label} tone={tone as any} />
        </Row>
        {status !== 'signedIn' ? (
          <Banner tone="info" message="You are in offline guest mode. Sign in to back up and sync your data." action={<Button title="Sign in" size="sm" onPress={() => router.navigate('/login')} />} />
        ) : null}
        {meta.lastError && meta.status !== 'idle' ? <Banner tone="warning" message={meta.lastError} /> : null}
        <Col gap={0}>
          <KeyValue k="Last successful sync" v={meta.lastSyncAt ? new Date(meta.lastSyncAt).toLocaleString() : 'Never'} />
          <KeyValue k="Pending local changes" v={String(outbox.length)} />
          {Object.entries(byEntity).map(([k, v]) => (
            <KeyValue key={k} k={`  · ${k.replace(/_/g, ' ')}`} v={String(v)} />
          ))}
          <KeyValue k="Offline-generated questions to register" v={String(refs.length)} />
          <KeyValue k="Conflicts resolved (newer server copy kept)" v={String(meta.conflictsResolved)} />
          <KeyValue k="This device" v={meta.deviceId} />
          <KeyValue k="Server" v={api.baseUrl || 'Not set (Settings → Server)'} />
          <KeyValue k="Clock correction" v={`${(getClockOffset() / 1000).toFixed(1)} s`} />
          <KeyValue k="Sync cursor" v={String(meta.cursor)} />
        </Col>
        <Button testID="sync-now" title="Sync now" icon="sync" loading={busy || meta.status === 'syncing'} disabled={status !== 'signedIn'} onPress={async () => { setBusy(true); await syncNow(); await refresh(); setBusy(false); }} />
      </Card>

      {meta.rejected.length ? (
        <Card style={{ gap: space.sm }}>
          <Txt variant="h3">Changes the server rejected</Txt>
          {meta.rejected.slice(0, 8).map((r, i) => (
            <Txt key={i} variant="small" color="textMuted">{new Date(r.at).toLocaleString()} · {r.entity}: {r.error}</Txt>
          ))}
        </Card>
      ) : null}

      {server ? (
        <Card style={{ gap: space.sm }}>
          <Txt variant="h3">Your devices</Txt>
          {server.devices.map((d) => (
            <ListRow key={d.deviceId} title={`${d.platform ?? 'device'} · ${d.deviceId}${d.deviceId === meta.deviceId ? ' (this device)' : ''}`} subtitle={d.lastSyncAt ? `Last sync ${new Date(d.lastSyncAt).toLocaleString()}` : ''} left={<Icon name={d.platform === 'web' ? 'grid' : 'profile'} size={18} color={colors.accentText} />} />
          ))}
          <Txt variant="h3" style={{ marginTop: space.sm }}>Records in your account</Txt>
          {Object.entries(server.counts).map(([k, v]) => (
            <KeyValue key={k} k={k.replace(/_/g, ' ')} v={String(v)} />
          ))}
        </Card>
      ) : null}

      <Card tone="alt" style={{ gap: 4 }}>
        <Txt variant="smallStrong">How conflicts are handled</Txt>
        <Txt variant="small" color="textMuted">Each change carries a timestamp from a server-corrected clock. The newest change wins; older offline copies never overwrite newer records. Submitted examinations can never be reopened by another device, and replayed changes are ignored, so nothing is duplicated.</Txt>
      </Card>
    </Screen>
  );
}
