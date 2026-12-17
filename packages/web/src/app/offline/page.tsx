import type { Metadata } from 'next';
import { StatusPage } from '@/components/status-page';
import { buttonClass } from '@/components/button-class';

export const metadata: Metadata = { title: 'You’re offline' };

export default function OfflinePage() {
  return (
    <StatusPage
      title="You’re offline"
      action={
        // A plain link, because it has to reload the page once the connection is back.
        <a href="/dashboard" className={buttonClass('primary', 'lg')}>
          Try again
        </a>
      }
    >
      <p>Reconnect to the internet to open your shop. Private invoices and account records are never stored for offline viewing.</p>
    </StatusPage>
  );
}
