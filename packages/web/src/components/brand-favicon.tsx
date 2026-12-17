'use client';

import { useEffect } from 'react';
import { useStore } from '@/lib/store';

/** Shows the shop's own logo in the browser tab once one is saved in settings. */
export function BrandFavicon() {
  const logoUrl = useStore((state) => state.shop?.logoUrl?.trim());
  useEffect(() => {
    if (!logoUrl) return;
    const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"], link[rel="apple-touch-icon"]'));
    const originals = links.map((link) => link.href);
    links.forEach((link) => { link.href = logoUrl; });
    return () => links.forEach((link, index) => { link.href = originals[index]; });
  }, [logoUrl]);
  return null;
}
