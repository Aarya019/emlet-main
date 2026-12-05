import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      // One host for search: emlet.app (no www) sends every page to the same path on www.emlet.app, which is
      // what the canonicals, sitemap and robots.txt already name. Only an exact match on the bare domain, so
      // www, Vercel previews and localhost never match and nothing can loop. /api stays on both hosts: a
      // webhook (Paddle) or an email tool's sign-in callback set up on the bare domain must not get a redirect.
      // permanent: true answers 308, which search engines treat the same as a 301.
      {
        source: '/',
        has: [{ type: 'host', value: 'emlet.app' }],
        destination: 'https://www.emlet.app/',
        permanent: true,
      },
      {
        source: '/:path((?!api(?:/|$)).+)',
        has: [{ type: 'host', value: 'emlet.app' }],
        destination: 'https://www.emlet.app/:path',
        permanent: true,
      },
      {
        source: '/pricing',
        destination: '/#pricing',
        permanent: true,
      },
      // Old landing page; it no longer exists, so anyone (or any crawler) arriving there gets the homepage.
      { source: '/lander', destination: '/', permanent: true },
      { source: '/lander/:path*', destination: '/', permanent: true },
      // The two event invitation posts were merged into one (Dec 2026).
      {
        source: '/blog/event-invitation-email-what-to-include',
        destination: '/blog/event-invitation-email-examples',
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        // Demo clips on the landing page: cache for a day in browsers and the CDN so repeat visits don't re-download them.
        source: '/videos/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
      },
      {
        // Template library preview images (made by scripts/render-template-previews.ts): a day in browsers and the CDN, a week stale-while-revalidate.
        source: '/template-previews/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
      },
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.paddle.com https://sandbox-cdn.paddle.com https://public.profitwell.com https://vercel.live https://www.googletagmanager.com https://challenges.cloudflare.com",
              "style-src 'self' 'unsafe-inline' https://cdn.paddle.com https://sandbox-cdn.paddle.com https://fonts.googleapis.com",
              "frame-src https://buy.paddle.com https://checkout.paddle.com https://*.paddle.com https://sandbox-buy.paddle.com https://sandbox-checkout.paddle.com https://www.youtube.com https://www.youtube-nocookie.com https://challenges.cloudflare.com",
              "connect-src 'self' https://*.paddle.com https://checkout-service.paddle.com https://sandbox-checkout-service.paddle.com https://*.supabase.co https://www.youtube.com https://www.google-analytics.com https://analytics.google.com https://challenges.cloudflare.com",
              "img-src 'self' data: blob: https://*.paddle.com https://*.supabase.co https://images.pexels.com https://pixabay.com https://cdn.pixabay.com https://i.ytimg.com https://*.gstatic.com https://*.googleusercontent.com https://api.iconify.design https://www.googletagmanager.com",
              "font-src 'self' data: https://fonts.gstatic.com",
              "frame-ancestors 'self'",
            ].join('; '),
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
