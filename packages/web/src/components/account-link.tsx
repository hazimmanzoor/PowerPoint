'use client';

import { useEffect, useState } from 'react';
import { ButtonLink, type ButtonProps } from './ui';
import { useStore } from '@/lib/store';

/** Sends people who already have a shop straight to it, and everyone else to the given page. */
export function AccountLink({ href, label, ...props }: { href: string; label: string; className?: string } & Pick<ButtonProps, 'variant' | 'size' | 'rightIcon'>) {
  const user = useStore((state) => state.user);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const known = ready && !!user;
  return (
    <ButtonLink href={known ? '/dashboard' : href} {...props}>
      {known ? 'Open dashboard' : label}
    </ButtonLink>
  );
}
