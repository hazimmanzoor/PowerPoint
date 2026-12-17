import type { ReactNode } from 'react';
import { BrandMark } from './brand-emblem';

/** Full-page message for lost pages, errors and being offline. */
export function StatusPage({ title, children, action }: { title: string; children: ReactNode; action: ReactNode }) {
  return (
    <main className="grid min-h-[100svh] place-items-center bg-canvas p-6">
      <div className="w-full max-w-md text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-lg bg-nav">
          <BrandMark size={42} />
        </span>
        <h1 className="text-balance mt-8 font-display text-[2rem] leading-[1.12] tracking-[-0.01em] text-ink sm:text-[2.5rem]">{title}</h1>
        <div className="mx-auto mt-4 max-w-sm text-15 leading-6 text-ink-2">{children}</div>
        <div className="mt-8 flex justify-center">{action}</div>
      </div>
    </main>
  );
}
