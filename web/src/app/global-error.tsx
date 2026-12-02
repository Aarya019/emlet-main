'use client';

import { useEffect } from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled root-layout error:', error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ margin: 0, background: '#f8fafc', color: '#0f172a', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div style={{ maxWidth: 420, width: '100%', padding: 32, borderRadius: 12, border: '1px solid #e2e8f0', background: '#ffffff', boxShadow: '0 1px 2px rgb(15 23 42 / 0.06)', textAlign: 'center' }}>
            <h2 style={{ fontSize: 20, fontWeight: 700, color: '#0f172a', marginBottom: 8 }}>Something went wrong</h2>
            <p style={{ color: '#475569', marginBottom: 24 }}>
              The app hit an unexpected error. Please try again.
            </p>
            <button
              onClick={reset}
              style={{ padding: '12px 24px', borderRadius: 8, background: '#1a5cff', color: '#ffffff', fontWeight: 600, border: 'none', cursor: 'pointer' }}
            >
              Try again
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
