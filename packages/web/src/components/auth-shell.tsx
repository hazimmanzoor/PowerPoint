'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Moon, Sun } from 'lucide-react';
import { BrandMark } from './brand-emblem';
import { SampleInvoice } from './sample-invoice';
import { buttonClass } from './ui';
import { useStore } from '@/lib/store';

/** Frame for signing in, registering and recovering a password. */
export function AuthShell({ title, description, children, footer }: { title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const { theme, setTheme } = useStore();
  return (
    <div className="grid min-h-[100dvh] bg-canvas lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="sticky top-0 hidden h-[100dvh] flex-col overflow-hidden bg-nav px-12 pt-12 text-nav-ink lg:flex xl:px-16">
        <Link href="/" className="inline-flex items-center gap-3 self-start rounded focus-visible:outline-nav-ink">
          <BrandMark size={36} />
          <span className="font-display text-xl">Power Point</span>
        </Link>
        <p className="text-balance mt-[min(6rem,10vh)] max-w-lg font-display text-[2.5rem] leading-[1.1] tracking-[-0.01em] xl:text-5xl xl:leading-[1.08]">Every wire, switch and rupee accounted for.</p>
        <p className="mt-5 max-w-md text-15 leading-6 text-nav-muted">GST billing, stock and customer accounts for electrical shops.</p>
        <div className="min-h-12 flex-1" />
        {/* Runs off the bottom edge on purpose, like a bill still coming out of the printer. */}
        <SampleInvoice className="-mb-14 shrink-0" />
      </aside>

      <main className="flex min-w-0 flex-col">
        <div className="safe-top bg-nav lg:hidden">
          <Link href="/" className="flex h-16 items-center gap-3 px-5 text-nav-ink focus-visible:outline-nav-ink sm:px-8">
            <BrandMark size={30} />
            <span className="font-display text-lg">Power Point</span>
          </Link>
        </div>
        <div className="flex flex-1 flex-col px-5 py-10 sm:px-8 lg:py-12">
          <button
            type="button"
            aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className={buttonClass('ghost', 'icon', 'hidden self-end lg:inline-flex')}
          >
            {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>
          <div className="mx-auto w-full max-w-[26rem] flex-1 animate-enter lg:content-center lg:pb-14">
            <h1 className="font-display text-[2rem] font-medium leading-[1.12] tracking-[-0.01em] text-ink sm:text-[2.375rem]">{title}</h1>
            {description && <p className="mt-3 text-15 leading-6 text-ink-2">{description}</p>}
            <div className="mt-8 space-y-6">{children}</div>
            {footer && <p className="mt-8 border-t border-line pt-6 text-sm text-ink-2">{footer}</p>}
          </div>
        </div>
      </main>
    </div>
  );
}
