import { SITE_URL } from '@/lib/content/templates';

/**
 * Share image for pages that have no picture of their own. Next.js does not merge `openGraph`: a page that sets its own
 * `openGraph` replaces the site-wide one in app/layout.tsx completely, image included. So every page that sets `openGraph`
 * must list an image itself, or a link shared on LinkedIn or X shows no preview picture.
 */
export const DEFAULT_OG_IMAGE = {
  url: `${SITE_URL}/og-image.png`,
  alt: 'Emlet - Generate High Converting Marketing Emails in Seconds',
};

/** Open Graph wants absolute URLs; a post or page may use an image from this site's own /public folder. */
export function absoluteUrl(url: string): string {
  return url.startsWith('/') ? `${SITE_URL}${url}` : url;
}

/**
 * The <title> tag for a page whose headline is too long for search results (Google cuts titles at about 60 characters).
 * With a short `seoTitle`, the tag is "<seoTitle> | Emlet"; without one it falls back to the headline and the given suffix.
 * The headline itself stays as the on-page heading and the share title.
 */
export function titleTag(headline: string, seoTitle: string | undefined, fallbackSuffix = ' | Emlet'): string {
  return seoTitle ? `${seoTitle} | Emlet` : `${headline}${fallbackSuffix}`;
}
