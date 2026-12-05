/**
 * Background photos for Outlook on Windows.
 *
 * Outlook's desktop app ignores CSS background images, so hero and call-to-action blocks with a photo behind
 * them showed only a flat colour there. The sent email now also carries a VML picture for Outlook (see
 * outlook-vml.ts). Outlook can't draw the see-through tint that sits over the photo (it keeps white text
 * readable), so Outlook gets a copy of the photo with that tint already drawn in, from /api/email-bg.
 *
 * That route only copies photos from the image hosts Emlet itself uses (stock photos and the user's uploads),
 * so it can't be used to fetch anything else. A photo from any other address keeps the flat colour in Outlook.
 */

const SUPABASE_HOST = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').hostname.toLowerCase();
  } catch {
    return '';
  }
})();

/** True for photo addresses the tinted copy can be made from. */
export function tintablePhoto(src: string): boolean {
  try {
    const u = new URL(src);
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return false;
    const host = u.hostname.toLowerCase();
    if (host === 'images.pexels.com' || host === 'cdn.pixabay.com' || host === 'pixabay.com') return true;
    return !!SUPABASE_HOST && host === SUPABASE_HOST && u.pathname.startsWith('/storage/v1/object/public/');
  } catch {
    return false;
  }
}

const HEX8 = /#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})\b/gi;

/**
 * The tint as CSS the image renderer can draw: a linear-gradient or a single colour, with #rrggbbaa written as
 * rgba(). Returns null for anything else.
 */
export function cleanTint(css: string | null | undefined): string | null {
  const v = (css ?? '').trim();
  if (!v || v.length > 240 || !/^[a-z0-9#(),.%\s-]+$/i.test(v)) return null;
  if (!/^(linear-gradient\(|#|rgba?\()/i.test(v)) return null;
  return v.replace(HEX8, (_m, r: string, g: string, b: string, a: string) =>
    `rgba(${parseInt(r, 16)},${parseInt(g, 16)},${parseInt(b, 16)},${Math.round((parseInt(a, 16) / 255) * 1000) / 1000})`);
}
