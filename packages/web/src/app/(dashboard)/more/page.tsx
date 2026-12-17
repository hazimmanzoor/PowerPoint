'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronRight, LogOut, UserRound } from 'lucide-react';
import { allowedGroups, SETTINGS_NAV, type NavItem } from '@/components/navigation';
import { PageHeader } from '@/components/shared';
import { SignOutDialog } from '@/components/sign-out';
import { Button } from '@/components/ui';
import { roleLabel } from '@/lib/constants';
import { useCan } from '@/lib/permissions';
import { useStore } from '@/lib/store';
import { initials } from '@/lib/utils';

const ACCOUNT: NavItem = { label: 'Your account', href: '/sessions', icon: UserRound, permission: 'view', hint: 'Password and active devices' };

/** Every section of the app with a line on what it is for. The last tab on a phone. */
export default function MorePage() {
  const can = useCan();
  const { user, shop } = useStore();
  const [signingOut, setSigningOut] = useState(false);
  const groups = [...allowedGroups(can).filter((group) => group.label), { label: 'Set up', items: [SETTINGS_NAV, ACCOUNT].filter((item) => can[item.permission]) }];
  return (
    <>
      <PageHeader title="More" />
      <div className="mb-8 flex items-center gap-4">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-line-strong bg-surface text-sm font-semibold">{initials(user?.name)}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{user?.name}</p>
          <p className="truncate text-13 text-ink-3">{[roleLabel(user?.role), shop?.name].filter(Boolean).join(' · ')}</p>
        </div>
        <Button variant="outline" onClick={() => setSigningOut(true)} leftIcon={<LogOut className="h-4 w-4" />}>
          Sign out
        </Button>
      </div>
      <div className="grid grid-cols-1 items-start gap-x-5 gap-y-7 md:grid-cols-2 xl:grid-cols-3">
        {groups.map((group) => (
          <section key={group.label} aria-label={group.label}>
            <h2 className="eyebrow mb-2.5">{group.label}</h2>
            <ul className="panel divide-y divide-line overflow-hidden">
              {group.items.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="flex min-h-16 items-center gap-3.5 px-4 py-3 transition-colors hover:bg-hover focus-visible:outline-offset-[-2px]">
                    <item.icon className="h-[18px] w-[18px] shrink-0 text-ink-2" strokeWidth={1.7} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{item.label}</span>
                      <span className="block truncate text-13 text-ink-3">{item.hint}</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <SignOutDialog open={signingOut} onClose={() => setSigningOut(false)} />
    </>
  );
}
