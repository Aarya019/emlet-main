import type { Metadata } from "next";
import { DM_Sans, Geist_Mono, Space_Grotesk } from "next/font/google";
import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import AuthErrorRedirect from '@/components/AuthErrorRedirect';
import ConsentManager from '@/components/ConsentManager';
import { THEME_INIT_SCRIPT } from '@/lib/theme';
import RouteTheme from '@/components/RouteTheme';
import "./globals.css";

// App type: Space Grotesk for headings and titles, DM Sans for everything else (aarya's pick, Dec 4).
// Emails and users' brand fonts are separate and unaffected.
const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL('https://www.emlet.app'),
  title: "Emlet - Generate Beautiful, On-Brand Emails in Seconds",
  description: "Describe your campaign and Emlet's AI writes and designs a brand-matched HTML marketing email in seconds. No design or coding skills needed. Try it free.",
  keywords: ["AI email generator", "high converting emails", "email marketing", "marketing email generator", "email template builder", "HTML email", "email campaigns"],
  alternates: {
    // './' resolves to each page's own URL (without the query string), so pages that do not set a canonical
    // are not all declared duplicates of the homepage. A page can still override it.
    canonical: './',
  },
  openGraph: {
    title: "Emlet - Generate Beautiful, On-Brand Emails in Seconds",
    description: "Generate beautiful, on-brand emails in seconds with AI. Just describe your campaign and get brand-matched HTML emails ready to send.",
    url: "https://www.emlet.app",
    siteName: "Emlet",
    type: "website",
    images: [
      {
        url: "https://www.emlet.app/og-home.png",
        width: 1200,
        height: 630,
        alt: "The Emlet homepage: generate beautiful, on-brand emails in seconds",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Emlet - Generate Beautiful, On-Brand Emails in Seconds",
    description: "Generate beautiful, on-brand emails in seconds with AI. Just describe your campaign and get brand-matched HTML emails ready to send.",
    images: ["https://www.emlet.app/og-home.png"],
  },
};

const organizationJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'Emlet',
  url: 'https://www.emlet.app',
  logo: 'https://www.emlet.app/icon.png',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // suppressHydrationWarning: the theme script below sets data-theme on <html> before React hydrates it.
    // The script picks each page's theme before first paint; light is the CSS default, so no attribute is written here.
    // The font variables live on <html> because globals.css maps --font-sans and --font-heading on :root (which is <html>).
    // On <body> they were out of reach there, so the browser fell back to a system font.
    <html lang="en" suppressHydrationWarning className={`${dmSans.variable} ${spaceGrotesk.variable} ${geistMono.variable}`}>
      <head>
        {/* Applies the saved theme (light by default) before first paint, so there is no flash. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
        />
      </head>
      <body
        className="antialiased"
      >
        {children}
        <AuthErrorRedirect />
        <RouteTheme />
        {/* Google Analytics + the attribution cookie, behind cookie consent where the law requires it. */}
        <ConsentManager />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
