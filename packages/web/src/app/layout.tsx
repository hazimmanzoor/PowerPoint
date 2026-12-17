import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { Providers } from '@/components/providers';

/** Both fonts are served from this app, so pages never wait for (or report to) another host. */
const sans = localFont({
  src: './fonts/inter.woff2',
  weight: '400 700',
  variable: '--font-sans',
  display: 'swap',
});
const display = localFont({
  src: './fonts/bodoni-moda.woff2',
  weight: '400 700',
  variable: '--font-display',
  display: 'swap',
  adjustFontFallback: 'Times New Roman',
});

const description = 'GST billing, stock, purchases and customer accounts for electrical shops.';

export const metadata: Metadata = {
  title: { default: 'Power Point Electricals | GST billing and stock', template: '%s | Power Point Electricals' },
  description,
  applicationName: 'Power Point',
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/icons/pwa-192.png', type: 'image/png', sizes: '192x192' },
    ],
    apple: '/icons/pwa-192.png',
  },
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'Power Point' },
  openGraph: { type: 'website', siteName: 'Power Point Electricals', title: 'Power Point Electricals', description },
};

/** Pinch zoom is off because the shop asked for it: see 15 December in PROJECT_PROGRESS.md. */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#0a0a0a',
};

/** Runs before the first paint, so a saved dark theme never flashes white. */
const themeScript = `(function(){try{var s=JSON.parse(localStorage.getItem('electric-shop-store')||'{}');var t=(s.state||{}).theme||'light';document.documentElement.classList.toggle('dark',t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches))}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className={`${sans.variable} ${display.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
