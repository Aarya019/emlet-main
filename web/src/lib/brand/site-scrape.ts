/**
 * Reads what a brand's own website shows: its stylesheets (for colours) and its logo.
 *
 * Every request goes through safeFetch (no private addresses, checked on each redirect) with a short timeout,
 * and every failure returns an empty result: a site we can't read never stops an email from being made.
 */
import { safeFetch } from '@/lib/net/safe-fetch';
import { extractSiteColors, type SiteColors } from './site-colors';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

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
