'use client';

import { BackupSettings } from '@/components/settings-backup';
import { InvoiceSettings } from '@/components/settings-invoice';
import { ShopSettings } from '@/components/settings-shop';
import { TeamSettings } from '@/components/settings-team';
import { PageHeader } from '@/components/shared';
import { Tabs } from '@/components/ui';
import { useUrlState } from '@/lib/hooks';
import { useCan } from '@/lib/permissions';

export default function SettingsPage() {
  const can = useCan();
  const [state, setState] = useUrlState({ tab: 'shop' });
  const tabs = [
    { value: 'shop', label: 'Shop Details' },
    { value: 'tax', label: 'Tax & Invoice' },
    ...(can.own ? [{ value: 'users', label: 'Users' }] : []),
    ...(can.manage ? [{ value: 'backup', label: 'Backup' }] : []),
  ];
  const tab = tabs.some(({ value }) => value === state.tab) ? state.tab : 'shop';
  return (
    <>
      <PageHeader title="Settings" description="Your shop, your invoices and the people who work with you." />
      <Tabs label="Settings" className="mb-5" items={tabs} value={tab} onChange={(next) => setState({ tab: next })} />
      {/* Both forms stay in place, so a look at the other tab doesn't lose what was typed. */}
      <div hidden={tab !== 'shop'}>
        <ShopSettings />
      </div>
      <div hidden={tab !== 'tax'}>
        <InvoiceSettings />
      </div>
      {tab === 'users' && <TeamSettings />}
      {tab === 'backup' && <BackupSettings />}
    </>
  );
}
