/**
 * Reads what a brand's own website shows: its stylesheets (for colours), its logo, its photos, and for Shopify
 * stores its real products (name, price, photo, link) from the public /products.json feed every Shopify store has.
 *
 * Every request goes through safeFetch (no private addresses, checked on each redirect) with a short timeout,
 * and every failure returns an empty result: a site we can't read never stops an email from being made.
 */
import { safeFetch } from '@/lib/net/safe-fetch';
import { extractSiteColors, type SiteColors } from './site-colors';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

export interface StorePhoto {
  url: string;
  /** What the photo shows, from its alt text or product name. */
  alt: string;
  /** Where it came from: a product photo, the share image, a large photo on the home page. */
  source: 'product' | 'share-image' | 'page';
}

export interface StoreProduct {
  name: string;
  price?: string;
  oldPrice?: string;
  url: string;
  imageUrl?: string;
  /** A second photo of the same product, when the store has one (good for a hero). */
  altImageUrl?: string;
  type?: string;
}

export function normalizeSiteUrl(raw: string): URL | null {
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u : null;
  } catch {
    return null;
  }
}

async function fetchText(url: string, timeoutMs: number, maxBytes = 600_000): Promise<string | null> {
  try {
    const res = await safeFetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,text/css,application/json;q=0.9,*/*;q=0.5' } }, timeoutMs);
    if (!res.ok) return null;
    const text = await res.text();
    return text.slice(0, maxBytes);
  } catch {
    return null;
  }
}

const absolute = (href: string, base: URL): string | null => {
  try {
    const u = new URL(href.replace(/&amp;/g, '&'), base);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
};

/** Stylesheet hosts that are never the brand's own (fonts, widgets, app embeds). */
const THIRD_PARTY_CSS = /(fonts\.googleapis|fonts\.gstatic|use\.typekit|cdnjs|jsdelivr|unpkg|bootstrapcdn|fontawesome|klaviyo|judge\.me|yotpo|stamped|loox|okendo|intercom|tidio|zendesk|onetrust|cookie|hotjar|gorgias|recharge|privy|omnisend|shopifycloud\/(?!.*theme)|\/apps\/|extensions\/)/i;

/** The page's own stylesheets, theme files first. */
export function ownStylesheets(html: string, base: URL): string[] {
  const urls: string[] = [];
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/rel=["']?[^"'>]*stylesheet/i.test(tag) && !/as=["']?style/i.test(tag)) continue;
    const href = /href=["']([^"']+)["']/i.exec(tag)?.[1];
    const abs = href ? absolute(href, base) : null;
    if (!abs || THIRD_PARTY_CSS.test(abs)) continue;
    urls.push(abs);
  }
  const host = base.hostname.replace(/^www\./, '');
  const rank = (u: string) => {
    if (/\/cdn\/shop\/t\/|\/s\/files\/.*\/t\/|\/assets\/(base|theme|main|styles?|global|app)/i.test(u)) return 0; // Shopify / theme assets
    if (u.includes(host)) return 1;
    return 2;
  };
  return [...new Set(urls)].sort((a, b) => rank(a) - rank(b)).slice(0, 6);
}

/** Inline <style> blocks and style="" attributes on the page. */
function inlineCss(html: string): string {
  const blocks = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]);
  return blocks.join('\n');
}

const EMAIL_SAFE_IMAGE = /\.(jpe?g|png|gif)(\?|#|$)/i;

/** Shopify's CDN resizes and converts on request; ask it for a JPEG at a sensible width. */
function sizedShopifyImage(url: string, width: number): string {
  if (!/cdn\.shopify\.com|\/cdn\/shop\//.test(url)) return url;
  try {
    const u = new URL(url);
    u.searchParams.set('width', String(width));
    return u.toString();
  } catch {
    return url;
  }
}

/**
 * The brand's logo: the header's <img> that calls itself a logo, then the logo in the page's structured data.
 * SVG and WebP are skipped because Gmail and Outlook can't show them. Returns null when there is none, so the
 * caller can keep its fallback.
 */
export function extractLogo(html: string, base: URL): string | null {
  const candidates: Array<{ url: string; score: number }> = [];
  const headerEnd = html.search(/<\/header>/i);
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0];
    const src = /\b(?:src|data-src)=["']([^"']+)["']/i.exec(tag)?.[1];
    if (!src || src.startsWith('data:')) continue;
    const hint = `${/class=["']([^"']*)["']/i.exec(tag)?.[1] ?? ''} ${/alt=["']([^"']*)["']/i.exec(tag)?.[1] ?? ''} ${src}`.toLowerCase();
    if (!/logo/.test(hint)) continue;
    const abs = absolute(src.startsWith('//') ? `https:${src}` : src, base);
    if (!abs || !EMAIL_SAFE_IMAGE.test(abs)) continue;
    let score = 1;
    if (headerEnd > 0 && (m.index ?? 0) < headerEnd) score += 2;
    if (/footer|payment|partner|badge/.test(hint)) score -= 2;
    candidates.push({ url: sizedShopifyImage(abs, 400), score });
  }
  const ld = /"logo"\s*:\s*(?:\{[^}]*"url"\s*:\s*)?"([^"]+)"/i.exec(html)?.[1];
  if (ld) {
    const abs = absolute(ld.replace(/\\\//g, '/'), base);
    if (abs && EMAIL_SAFE_IMAGE.test(abs)) candidates.push({ url: sizedShopifyImage(abs, 400), score: 1.5 });
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.score > 0 ? candidates[0].url : null;
}

/** The share image and the big photos on a page (not icons, logos, payment badges or tracking pixels). */
export function extractPagePhotos(html: string, base: URL, max = 8): StorePhoto[] {
  const photos: StorePhoto[] = [];
  const seen = new Set<string>();
  const push = (url: string | null, alt: string, source: StorePhoto['source']) => {
    if (!url || !EMAIL_SAFE_IMAGE.test(url)) return;
    const key = url.split('?')[0];
    if (seen.has(key)) return;
    seen.add(key);
    photos.push({ url: sizedShopifyImage(url, 1200), alt: alt.trim().slice(0, 120), source });
  };
  const og = /<meta\b[^>]*property=["']og:image(?::secure_url)?["'][^>]*>/i.exec(html)?.[0];
  const ogUrl = og ? /content=["']([^"']+)["']/i.exec(og)?.[1] : null;
  const ogAlt = /<meta\b[^>]*property=["']og:image:alt["'][^>]*content=["']([^"']*)["']/i.exec(html)?.[1] ?? '';
  if (ogUrl) push(absolute(ogUrl.startsWith('//') ? `https:${ogUrl}` : ogUrl, base), ogAlt, 'share-image');

  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    if (photos.length >= max) break;
    const tag = m[0];
    const hint = `${/class=["']([^"']*)["']/i.exec(tag)?.[1] ?? ''} ${/alt=["']([^"']*)["']/i.exec(tag)?.[1] ?? ''}`.toLowerCase();
    if (/logo|icon|badge|payment|avatar|flag|sprite|star|rating|spinner|pixel/.test(hint)) continue;
    const width = Number(/\bwidth=["']?(\d+)/i.exec(tag)?.[1] ?? 0);
    const srcset = /\b(?:srcset|data-srcset)=["']([^"']+)["']/i.exec(tag)?.[1];
    // Largest candidate in srcset, else src.
    let src = /\b(?:src|data-src)=["']([^"']+)["']/i.exec(tag)?.[1] ?? null;
    let best = width;
    if (srcset) {
      for (const part of srcset.split(',')) {
        const [u, w] = part.trim().split(/\s+/);
        const n = Number((w ?? '').replace(/w$/, ''));
        if (u && n >= best) { best = n; src = u; }
      }
    }
    if (!src || src.startsWith('data:') || best < 500) continue;
    push(absolute(src.startsWith('//') ? `https:${src}` : src, base), /alt=["']([^"']*)["']/i.exec(tag)?.[1] ?? '', 'page');
  }
  return photos;
}

interface ShopifyProductJson {
  title?: string;
  handle?: string;
  product_type?: string;
  variants?: Array<{ price?: string; compare_at_price?: string | null; available?: boolean }>;
  images?: Array<{ src?: string }>;
}

function money(amount: string | null | undefined, currency: string): string | undefined {
  if (!amount) return undefined;
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  const whole = Number.isInteger(n) ? String(n) : n.toFixed(2);
  return currency ? `${currency}${whole}` : whole;
}

/** The currency symbol the store's page shows next to prices, if one is plain to see. */
function currencySymbol(html: string): string {
  const code = /"currency(?:Code)?"\s*:\s*"([A-Z]{3})"/.exec(html)?.[1] ?? /Shopify\.currency\s*=\s*\{"active":"([A-Z]{3})"/.exec(html)?.[1];
  const symbols: Record<string, string> = { USD: '$', CAD: '$', AUD: '$', NZD: '$', GBP: '£', EUR: '€', INR: '₹', JPY: '¥' };
  return code ? symbols[code] ?? `${code} ` : '';
}

/** A Shopify store's newest products, or [] for any other site. */
export async function fetchShopifyProducts(base: URL, html: string, max = 12): Promise<StoreProduct[]> {
  const looksShopify = /cdn\.shopify\.com|\/cdn\/shop\/|Shopify\.shop|shopify-section/i.test(html);
  if (!looksShopify) return [];
  const text = await fetchText(new URL(`/products.json?limit=${max}`, base).toString(), 5000, 2_000_000);
  if (!text) return [];
  let data: { products?: ShopifyProductJson[] };
  try {
    data = JSON.parse(text);
  } catch {
    return [];
  }
  const currency = currencySymbol(html);
  const products: StoreProduct[] = [];
  for (const p of data.products ?? []) {
    if (!p.title || !p.handle) continue;
    const variant = p.variants?.find((v) => v.available !== false) ?? p.variants?.[0];
    const imgs = (p.images ?? []).map((i) => i.src).filter((s): s is string => !!s && EMAIL_SAFE_IMAGE.test(s));
    const price = money(variant?.price, currency);
    const compare = money(variant?.compare_at_price, currency);
    products.push({
      name: p.title.trim().slice(0, 80),
      price,
      oldPrice: compare && Number(variant?.compare_at_price) > Number(variant?.price) ? compare : undefined,
      url: new URL(`/products/${encodeURIComponent(p.handle)}`, base).toString(),
      imageUrl: imgs[0] ? sizedShopifyImage(imgs[0], 800) : undefined,
      altImageUrl: imgs[1] ? sizedShopifyImage(imgs[1], 1200) : undefined,
      type: p.product_type || undefined,
    });
  }
  return products.filter((p) => p.imageUrl);
}

export interface SiteSnapshot {
  html: string;
  base: URL;
}

export async function fetchSitePage(rawUrl: string, timeoutMs = 8000): Promise<SiteSnapshot | null> {
  const base = normalizeSiteUrl(rawUrl);
  if (!base) return null;
  const html = await fetchText(base.toString(), timeoutMs);
  return html ? { html, base } : null;
}

/** Colours from the page and its own stylesheets. */
export async function readSiteColors(page: SiteSnapshot): Promise<{ colors: SiteColors; css: string }> {
  const sheets = await Promise.all(ownStylesheets(page.html, page.base).map((u) => fetchText(u, 5000, 400_000)));
  const css = [inlineCss(page.html), ...sheets.filter((s): s is string => !!s)].join('\n');
  return { colors: extractSiteColors(page.html, css), css };
}

/**
 * Real photos and products from the brand's site, for one email. Never takes longer than `timeoutMs` in total.
 */
export async function readStoreMedia(websiteUrl: string, timeoutMs = 6000): Promise<{ products: StoreProduct[]; photos: StorePhoto[] }> {
  const empty = { products: [], photos: [] };
  const work = (async () => {
    const page = await fetchSitePage(websiteUrl, 4000);
    if (!page) return empty;
    const products = await fetchShopifyProducts(page.base, page.html);
    const photos = extractPagePhotos(page.html, page.base);
    return { products, photos };
  })();
  const timeout = new Promise<typeof empty>((resolve) => setTimeout(() => resolve(empty), timeoutMs));
  try {
    return await Promise.race([work, timeout]);
  } catch {
    return empty;
  }
}
