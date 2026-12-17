'use client';

import { useEffect, useId, useState } from 'react';
import { cn } from '@/lib/utils';
import { useStore } from '@/lib/store';

/** The shop's silver and gold hexagon, redrawn as a vector so it stays sharp at icon sizes. */
export function BrandMark({ size = 40, className }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={cn('shrink-0', className)} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#ffffff" />
          <stop offset=".55" stopColor="#c9ccd1" />
          <stop offset="1" stopColor="#8d9198" />
        </linearGradient>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#ffe49a" />
          <stop offset=".5" stopColor="#e7b548" />
          <stop offset="1" stopColor="#b57f1c" />
        </linearGradient>
      </defs>
      <path d="M32 4 7 18.5v27L24 55.4" fill="none" stroke={`url(#${id}s)`} strokeWidth="5" />
      <path d="M32 60 57 45.5v-27L40 8.6" fill="none" stroke={`url(#${id}g)`} strokeWidth="5" />
      <path d="M42.5 8 20 35.2h10.4L21.5 56 44 28.8H33.6z" fill={`url(#${id}g)`} />
    </svg>
  );
}

/** The shop's own logo when one is saved in settings, otherwise the Power Point mark. Sits on ink. */
export function BrandEmblem({ size = 40, alt, className }: { size?: number; alt?: string; className?: string }) {
  const shop = useStore((state) => state.shop);
  const logoUrl = shop?.logoUrl?.trim();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [logoUrl]);
  const label = alt ?? `${shop?.name || 'Power Point Electricals'} logo`;

  if (logoUrl && !failed) {
    return (
      <img
        src={logoUrl}
        alt={label}
        width={size}
        height={size}
        onError={() => setFailed(true)}
        className={cn('shrink-0 rounded bg-white object-contain', className)}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true} className={cn('grid shrink-0 place-items-center', className)} style={{ width: size, height: size }}>
      <BrandMark size={size} />
    </span>
  );
}
