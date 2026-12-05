/**
 * Reads an image's pixel size from the first bytes of the file, without downloading all of it.
 *
 * Used for logos: the renderer only knows the height a logo should show at, and Outlook for Windows needs a
 * width attribute as well, or it can draw the file at its own size. Knowing the file's shape gives the width
 * that keeps the logo in proportion.
 *
 * Server only. A failed or slow read just returns null and the email renders as before.
 */

export interface ImageSize { width: number; height: number }

const MAX_BYTES = 64 * 1024;
const TIMEOUT_MS = 2500;
const cache = new Map<string, ImageSize | null>();

/** Only public https addresses: no IP addresses, no localhost or internal-looking hosts. */
function fetchable(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (!host.includes('.') || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return false;
    if (/^[\d.]+$/.test(host) || host.includes(':') || host.startsWith('[')) return false;
    return true;
  } catch {
    return false;
  }
}

/** Records a known size (for example when the file was just uploaded, or in tests), so no read is needed. */
export function rememberImageSize(url: string, size: ImageSize): void {
  cache.set(url, size);
}

export async function imageSize(url: string): Promise<ImageSize | null> {
  if (cache.has(url)) return cache.get(url)!;
  if (!fetchable(url)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    // No redirects: a redirect could point anywhere, and image hosts serve files directly.
    const res = await fetch(url, { headers: { Range: `bytes=0-${MAX_BYTES - 1}` }, redirect: 'manual', signal: controller.signal });
    if (res.status !== 200 && res.status !== 206) return null; // not cached: may work next time
    const bytes = await readUpTo(res, MAX_BYTES);
    const size = parseImageSize(bytes);
    if (cache.size > 500) cache.clear();
    cache.set(url, size);
    return size;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function readUpTo(res: Response, max: number): Promise<Uint8Array> {
  if (!res.body) return new Uint8Array(await res.arrayBuffer()).slice(0, max);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < max) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    total += value.length;
  }
  reader.cancel().catch(() => {});
  const out = new Uint8Array(Math.min(total, max));
  let at = 0;
  for (const c of chunks) {
    const part = c.subarray(0, Math.min(c.length, out.length - at));
    out.set(part, at);
    at += part.length;
    if (at >= out.length) break;
  }
  return out;
}

const ok = (width: number, height: number): ImageSize | null =>
  width > 0 && height > 0 && width < 20000 && height < 20000 ? { width, height } : null;

/** Width and height from a PNG, GIF, JPEG, WebP or SVG file's first bytes. */
export function parseImageSize(b: Uint8Array): ImageSize | null {
  const u16be = (i: number) => (b[i] << 8) | b[i + 1];
  const u16le = (i: number) => b[i] | (b[i + 1] << 8);
  const u24le = (i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
  const u32be = (i: number) => ((b[i] << 24) >>> 0) + ((b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]);
  const ascii = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));

  // PNG: IHDR holds width and height.
  if (b.length >= 24 && b[0] === 0x89 && ascii(1, 3) === 'PNG') return ok(u32be(16), u32be(20));
  // GIF
  if (b.length >= 10 && ascii(0, 3) === 'GIF') return ok(u16le(6), u16le(8));
  // JPEG: walk the segments to the frame header.
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const marker = b[i + 1];
      if (marker === 0xff) { i++; continue; }
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return ok(u16be(i + 7), u16be(i + 5));
      if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { i += 2; continue; }
      i += 2 + u16be(i + 2);
    }
    return null;
  }
  // WebP
  if (b.length >= 30 && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') {
    const kind = ascii(12, 4);
    if (kind === 'VP8 ') return ok(u16le(26) & 0x3fff, u16le(28) & 0x3fff);
    if (kind === 'VP8L') {
      const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
      return ok((bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1);
    }
    if (kind === 'VP8X') return ok(u24le(24) + 1, u24le(27) + 1);
    return null;
  }
  // SVG: width/height in pixels, else the viewBox's shape.
  const text = new TextDecoder().decode(b.subarray(0, Math.min(b.length, 8192)));
  const svg = /<svg\b[^>]*>/i.exec(text)?.[0];
  if (svg) {
    const attr = (name: string) => new RegExp(`\\s${name}\\s*=\\s*["']\\s*([\\d.]+)\\s*(px)?\\s*["']`, 'i').exec(svg);
    const w = attr('width');
    const h = attr('height');
    if (w && h) return ok(Math.round(Number(w[1])), Math.round(Number(h[1])));
    const vb = /\sviewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/i.exec(svg);
    if (vb) return ok(Math.round(Number(vb[1]) * 100) / 100, Math.round(Number(vb[2]) * 100) / 100);
  }
  return null;
}
