import type { Metadata } from 'next';
import { StatusPage } from '@/components/status-page';
import { ButtonLink } from '@/components/ui';

export const metadata: Metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <StatusPage
      title="This page doesn’t exist"
      action={
        <ButtonLink href="/dashboard" size="lg">
          Go to dashboard
        </ButtonLink>
      }
    >
      <p>The link may be old, or the address may have a typing mistake.</p>
    </StatusPage>
  );
}
