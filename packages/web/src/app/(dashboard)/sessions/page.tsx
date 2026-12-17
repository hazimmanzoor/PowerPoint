'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, LocateFixed, LogOut, MonitorSmartphone, Smartphone } from 'lucide-react';
import { ChangePassword } from '@/components/change-password';
import { ConfirmDialog, PageHeader, QueryError } from '@/components/shared';
import { SignOutDialog } from '@/components/sign-out';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Detail, Skeleton } from '@/components/ui';
import { roleLabel } from '@/lib/constants';
import { getErrorMessage } from '@/lib/errors';
import { authService } from '@/lib/services';
import { signOut } from '@/lib/session';
import { useStore } from '@/lib/store';
import { formatDateTime, plural } from '@/lib/utils';

type Session = Awaited<ReturnType<typeof authService.sessions>>[number];

/** "Chrome on Windows · Asia/Calcutta time zone" is stored as one text. */
function describe(session: Session) {
  const [device, zone] = (session.deviceName || 'Unknown device').split(' · ');
  return { device, zone: zone?.replace(/ time zone$/, '').replace(/_/g, ' ') };
}
const hasLocation = (session: Session) => typeof session.locationLatitude === 'number' && typeof session.locationLongitude === 'number';

function Device({ session, onSignOut, onShare, sharing }: { session: Session; onSignOut: () => void; onShare: () => void; sharing: boolean }) {
  const { device, zone } = describe(session);
  const Icon = /android|iphone|ios|mobile|expo/i.test(`${device} ${session.userAgent}`) ? Smartphone : MonitorSmartphone;
  return (
    <li className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
      <Icon className="hidden h-5 w-5 shrink-0 text-ink-3 sm:block" strokeWidth={1.6} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-medium">
          {device}
          {session.isCurrent && <Badge variant="success">This device</Badge>}
        </p>
        <p className="mt-1 text-13 text-ink-2">
          Last used {formatDateTime(session.lastUsedAt || session.createdAt)}
          {zone && ` · ${zone}`}
        </p>
        <p className="mt-0.5 text-13 text-ink-3">
          Signed in {formatDateTime(session.createdAt)}, until {formatDateTime(session.expiresAt)}
        </p>
        {hasLocation(session) && (
          <p className="mt-0.5 text-13 text-ink-3">
            Location{' '}
            <a className="text-link" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${session.locationLatitude}&mlon=${session.locationLongitude}#map=15/${session.locationLatitude}/${session.locationLongitude}`}>
              {session.locationLatitude!.toFixed(4)}, {session.locationLongitude!.toFixed(4)}
            </a>
            {session.locationUpdatedAt && `, shared ${formatDateTime(session.locationUpdatedAt)}`}
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {session.isCurrent && (
          <Button size="sm" variant="ghost" loading={sharing} onClick={onShare} leftIcon={<LocateFixed className="h-3.5 w-3.5" />}>
            {hasLocation(session) ? 'Update location' : 'Share location'}
          </Button>
        )}
        <Button size="sm" variant="outline" aria-label={`Sign out ${session.isCurrent ? 'this device' : device}`} onClick={onSignOut}>
          Sign out
        </Button>
      </div>
    </li>
  );
}

export default function AccountPage() {
  const queryClient = useQueryClient();
  const { user, shop, notify } = useStore();
  const query = useQuery({ queryKey: ['auth', 'sessions'], queryFn: authService.sessions });
  const [changingPassword, setChangingPassword] = useState(false);
  const [ending, setEnding] = useState<Session | null>(null);
  const [endingAll, setEndingAll] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] });

  const endOne = useMutation({
    mutationFn: (session: Session) => authService.revokeSession(session.id),
    onSuccess: async (_, session) => {
      setEnding(null);
      notify({ title: 'Device signed out', message: describe(session).device, type: 'success' });
      await refresh();
    },
    onError: async (error) => {
      setEnding(null);
      notify({ title: 'The device was not signed out', message: getErrorMessage(error), type: 'error' });
      await refresh();
    },
  });
  const endAll = useMutation({
    mutationFn: () => signOut(queryClient, authService.revokeAllSessions),
    onError: (error) => {
      setEndingAll(false);
      notify({ title: 'You are still signed in', message: getErrorMessage(error), type: 'error' });
    },
  });
  const share = useMutation({
    mutationFn: async () => {
      if (!navigator.geolocation) throw new Error('This browser cannot tell where it is.');
      const { coords } = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(
          resolve,
          (reason) => reject(new Error(reason.code === reason.PERMISSION_DENIED ? 'Allow location for this site in your browser, then try again.' : 'Your location could not be found. Try again in a moment.')),
          { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
        ),
      );
      await authService.shareSessionLocation({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy });
    },
    onSuccess: async () => {
      notify({ title: 'Location saved for this device', type: 'success' });
      await refresh();
    },
    onError: (error) => notify({ title: 'Location was not shared', message: getErrorMessage(error), type: 'warning' }),
  });
  const sessions = query.data || [];

  return (
    <>
      <PageHeader title="Your account" description="Your password, and the devices you are signed in on." />
      <Card className="mb-5">
        <CardContent className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <dl className="grid min-w-0 flex-1 gap-x-8 gap-y-4 sm:grid-cols-3">
            <Detail label="Name">{user?.name}</Detail>
            <Detail label="Email">{user?.email}</Detail>
            <Detail label="Role">
              {roleLabel(user?.role)}
              {shop?.name && ` at ${shop.name}`}
            </Detail>
          </dl>
          <Button variant="outline" className="self-start sm:self-auto" onClick={() => setChangingPassword(true)} leftIcon={<KeyRound className="h-4 w-4" />}>
            Change password
          </Button>
        </CardContent>
      </Card>
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Active devices</CardTitle>
          {sessions.length > 1 && (
            <Button size="sm" variant="ghost" onClick={() => setEndingAll(true)} leftIcon={<LogOut className="h-3.5 w-3.5" />}>
              Sign out all devices
            </Button>
          )}
        </CardHeader>
        {query.error ? (
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        ) : query.isLoading ? (
          <div className="space-y-3 p-5">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {sessions.map((session) => (
              <Device key={session.id} session={session} sharing={share.isPending} onShare={() => share.mutate()} onSignOut={() => setEnding(session)} />
            ))}
          </ul>
        )}
      </Card>
      <p className="mt-3 max-w-prose px-1 text-13 leading-5 text-ink-3">
        If you don&apos;t recognise a device, sign it out and change your password. Location is only shared when you press the button, and only people signed in as you can see it.
      </p>

      <ChangePassword open={changingPassword} onClose={() => setChangingPassword(false)} />
      <SignOutDialog open={!!ending?.isCurrent} onClose={() => setEnding(null)} />
      <ConfirmDialog
        open={!!ending && !ending.isCurrent}
        onClose={() => setEnding(null)}
        onConfirm={() => ending && endOne.mutate(ending)}
        loading={endOne.isPending}
        title="Sign out this device?"
        description={ending ? `${describe(ending).device}, last used ${formatDateTime(ending.lastUsedAt || ending.createdAt)}. It needs your password to sign in again.` : ''}
        confirmLabel="Sign out"
      />
      <ConfirmDialog
        open={endingAll}
        onClose={() => setEndingAll(false)}
        onConfirm={() => endAll.mutate()}
        loading={endAll.isPending}
        title={`Sign out all ${plural(sessions.length, 'device')}?`}
        description="This one is signed out too, and an unfinished bill kept on it is removed. Saved records are not affected."
        confirmLabel="Sign out all devices"
      />
    </>
  );
}
