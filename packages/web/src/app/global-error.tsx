'use client';

/** Shown when the layout itself fails, so it can't rely on the app's styles or components. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en-IN">
      <body style={{ margin: 0, minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#0a0a0a', color: '#fff', fontFamily: 'system-ui, sans-serif' }}>
        <main style={{ maxWidth: 420, padding: 24, textAlign: 'center' }}>
          <img src="/icons/pwa-192.png" alt="Power Point Electricals" width={72} height={72} style={{ borderRadius: 12 }} />
          <h1 style={{ margin: '28px 0 0', fontFamily: 'Georgia, serif', fontWeight: 400, fontSize: 32, lineHeight: 1.15 }}>Something went wrong</h1>
          <p style={{ margin: '14px 0 0', color: '#a8a8a2', fontSize: 15, lineHeight: 1.6 }}>Everything you have saved is safe. Reload to carry on.</p>
          <button onClick={reset} style={{ marginTop: 28, height: 48, padding: '0 24px', border: 0, borderRadius: 4, background: '#fff', color: '#0a0a0a', fontSize: 15, fontWeight: 500, cursor: 'pointer' }}>
            Reload
          </button>
        </main>
      </body>
    </html>
  );
}
