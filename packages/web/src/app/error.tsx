'use client';

import { useEffect } from 'react';
import { StatusPage } from '@/components/status-page';
import { Button } from '@/components/ui';
import { reportError } from '@/lib/errors';

export default function ErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => reportError(error, 'Route boundary'), [error]);
  return (
    <StatusPage title="This page stopped working" action={<Button size="lg" onClick={reset}>Try again</Button>}>
      <p>Everything you have saved is safe. If it keeps happening, reload the page.</p>
    </StatusPage>
  );
}
