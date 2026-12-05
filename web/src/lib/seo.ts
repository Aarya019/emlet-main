import { SITE_URL } from '@/lib/content/templates';

/**
 * Share image for pages that have no picture of their own. Next.js does not merge `openGraph`: a page that sets its own
 * `openGraph` replaces the site-wide one in app/layout.tsx completely, image included. So every page that sets `openGraph`
 * must list an image itself, or a link shared on LinkedIn or X shows no preview picture.
 */
export const DEFAULT_OG_IMAGE = {
  // A 1200x630 screenshot of the homepage hero. Reddit, X and LinkedIn crop or shrink anything smaller or squarer to a
  // thumbnail, so keep the file at exactly 1200x630 when you replace it.
  url: `${SITE_URL}/og-home.png`,
  width: 1200,
  height: 630,
  alt: 'The Emlet homepage: generate beautiful, on-brand emails in seconds',
};

/** Open Graph wants absolute URLs; a post or page may use an image from this site's own /public folder. */
export function absoluteUrl(url: string): string {
  return url.startsWith('/') ? `${SITE_URL}${url}` : url;
}

/**
 * The <title> tag for a page whose headline is too long for search results (Google cuts titles at about 60 characters).
 * With a `seoTitle` under 52 characters, the tag is "<seoTitle> | Emlet"; a longer one is used as it is, because the
 * suffix would push it past 60 and get it cut. Without one it falls back to the headline and the given suffix.
 * The headline itself stays as the on-page heading and the share title.
 */
export function titleTag(headline: string, seoTitle: string | undefined, fallbackSuffix = ' | Emlet'): string {
  if (!seoTitle) return `${headline}${fallbackSuffix}`;
  return seoTitle.length < 52 ? `${seoTitle} | Emlet` : seoTitle;
}
