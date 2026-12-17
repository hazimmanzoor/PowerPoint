'use client';

import { ReactNode, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import axios from 'axios';
import { Notifications } from './shared';
import { BrandFavicon } from './brand-favicon';
import { PwaRegistration } from './pwa-registration';
import { useTheme } from '@/lib/hooks';

function ThemeController() {
  useTheme();
  return null;
}

/** A refused request gets the same answer next time, so only connection and server faults are retried. */
function shouldRetry(failures: number, error: unknown) {
  const status = axios.isAxiosError(error) ? error.response?.status : undefined;
  return failures < 1 && (status === undefined || status >= 500);
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 15_000, gcTime: 5 * 60_000, retry: shouldRetry, retryDelay: 600 },
          mutations: { retry: 0 },
        },
      }),
  );
  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <ThemeController />
        <BrandFavicon />
        <PwaRegistration />
        {children}
        <Notifications />
      </QueryClientProvider>
    </MotionConfig>
  );
}
