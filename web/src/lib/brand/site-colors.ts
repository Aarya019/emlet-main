/**
 * Reads a website's brand colours from its HTML and CSS.
 *
 * The old reader only looked for #hex values and threw away anything dark, light or grey, so it missed:
 *   - Shopify themes, which keep their colours as bare "18, 18, 18" channels (--color-button, --color-background),
 *   - Tailwind / shadcn sites, which use bare HSL channels ("222 47% 11%") or oklch(),
 *   - rgb() and hsl() values,
 *   - the <meta name="theme-color"> most sites set to their brand colour,
 *   - brands whose buttons are black or near-black (very common for small shops),
 *   - the page background (a cream or off-white is a big part of how many small brands look).
 * and it often picked a sale-badge red or a review widget's star yellow instead.
 *
 * This file is pure (no network) so it can be tested on saved pages.
 */

export interface SiteColors {
  /** Main brand colour: buttons, the closing band. */
  primary?: string;
  /** A second brand colour, only when the site clearly has one. */
  secondary?: string;
  /** Page background, only when it is a light colour other than plain white. */
  background?: string;
  /** The colour headings and body text are set in (often a brand's real second colour: a navy, a brown). */
  text?: string;
  /** Why each colour was picked (for logs and tests). */
  reasons: string[];
}

// ─── Parsing CSS colour values ──────────────────────────────────────────────

const clamp255 = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
const hex2 = (n: number) => clamp255(n).toString(16).padStart(2, '0');
const toHex = (r: number, g: number, b: number) => `#${hex2(r)}${hex2(g)}${hex2(b)}`;

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 360) + 360) % 360 / 360; s /= 100; l /= 100;
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}

function oklchToRgb(L: number, C: number, H: number): [number, number, number] {
  const hr = (H * Math.PI) / 180;
  const a = C * Math.cos(hr), b = C * Math.sin(hr);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  const gamma = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(Math.max(x, 0), 1 / 2.4) - 0.055);
  return lin.map((x) => gamma(x) * 255) as [number, number, number];
}

const num = (s: string) => parseFloat(s);
const pctOr = (s: string, scale: number) => (s.trim().endsWith('%') ? (num(s) / 100) * scale : num(s));

/**
 * One CSS colour value to #rrggbb. Returns null for anything else, and for colours that are mostly see-through
 * (an overlay or a shadow is not a brand colour).
 * `bareChannels` also reads values that are only numbers, as CSS variables hold them:
 *   "18, 18, 18" (Shopify), "222 47% 11%" (shadcn HSL).
 */
export function parseCssColor(raw: string, bareChannels = false): string | null {
  const v = raw.trim().toLowerCase().replace(/\s*!important$/, '');
  let m: RegExpMatchArray | null;

  if ((m = v.match(/^#([0-9a-f]{3,8})$/))) {
    const h = m[1];
    if (h.length === 3 || h.length === 4) {
      if (h.length === 4 && parseInt(h[3] + h[3], 16) < 128) return null;
      return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`;
    }
    if (h.length === 6) return `#${h}`;
    if (h.length === 8) return parseInt(h.slice(6), 16) < 128 ? null : `#${h.slice(0, 6)}`;
    return null;
  }

  if ((m = v.match(/^rgba?\(\s*([^)]+)\)$/))) {
    const parts = m[1].split(/[\s,/]+/).filter(Boolean);
    if (parts.length < 3 || parts.slice(0, 3).some((p) => !/^-?[\d.]+%?$/.test(p))) return null;
    if (parts[3] && pctOr(parts[3], 1) < 0.5) return null;
    return toHex(pctOr(parts[0], 255), pctOr(parts[1], 255), pctOr(parts[2], 255));
  }

  if ((m = v.match(/^hsla?\(\s*([^)]+)\)$/))) {
    const parts = m[1].split(/[\s,/]+/).filter(Boolean);
    if (parts.length < 3 || !/^-?[\d.]+(deg)?$/.test(parts[0])) return null;
    if (parts[3] && pctOr(parts[3], 1) < 0.5) return null;
    return toHex(...hslToRgb(num(parts[0]), num(parts[1]), num(parts[2])));
  }

  if ((m = v.match(/^oklch\(\s*([^)]+)\)$/))) {
    const parts = m[1].split(/[\s/]+/).filter(Boolean);
    if (parts.length < 3 || parts.slice(0, 3).some((p) => !/^-?[\d.]+(%|deg)?$/.test(p))) return null;
    if (parts[3] && pctOr(parts[3], 1) < 0.5) return null;
    const L = parts[0].endsWith('%') ? num(parts[0]) / 100 : num(parts[0]);
    const C = parts[1].endsWith('%') ? (num(parts[1]) / 100) * 0.4 : num(parts[1]);
    return toHex(...oklchToRgb(L, C, num(parts[2])));
  }

  if (bareChannels) {
    // "18, 18, 18" or "18 18 18" (0-255 channels)
    if ((m = v.match(/^(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})$/))) {
      const [r, g, b] = [num(m[1]), num(m[2]), num(m[3])];
      if (r <= 255 && g <= 255 && b <= 255) return toHex(r, g, b);
    }
    // "222.2 47.4% 11.2%" (HSL channels)
    if ((m = v.match(/^(-?[\d.]+)(?:deg)?\s+([\d.]+)%\s+([\d.]+)%$/))) {
      return toHex(...hslToRgb(num(m[1]), num(m[2]), num(m[3])));
    }
  }
  return null;
}

/** Every colour value written inside a CSS value (a value can hold several, e.g. a border shorthand). */
function colorsInValue(value: string): string[] {
  const found: string[] = [];
  for (const m of value.matchAll(/#[0-9a-f]{3,8}\b|(?:rgba?|hsla?|oklch)\([^)]*\)/gi)) {
    const hex = parseCssColor(m[0]);
    if (hex) found.push(hex);
  }
  return found;
}

// ─── Colour measures ─────────────────────────────────────────────────────────

function rgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}
/** 0..1 lightness (HSL). */
export function lightness(hex: string): number {
  const [r, g, b] = rgb(hex);
  return (Math.max(r, g, b) + Math.min(r, g, b)) / 2 / 255;
}
/** 0..1 chroma-based saturation; greys are ~0. */
export function chroma(hex: string): number {
  const [r, g, b] = rgb(hex);
  return (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
}
export function colorDistance(a: string, b: string): number {
  const [ar, ag, ab] = rgb(a), [br, bg, bb] = rgb(b);
  return Math.sqrt((ar - br) ** 2 + (ag - bg) ** 2 + (ab - bb) ** 2);
}
const isWhiteish = (hex: string) => lightness(hex) > 0.96 && chroma(hex) < 0.04;
const isNeutral = (hex: string) => chroma(hex) < 0.08;

// ─── Reading the page ───────────────────────────────────────────────────────

/** CSS variable names that hold a brand colour. */
const BRAND_VAR = /(?:^|-)(primary|brand|accent|button|btn|cta|main|theme|highlight|link)(?:-|$)/;
/** CSS variable names whose colour is never the brand colour. */
const NOT_BRAND_VAR = /(error|danger|warning|success|sale|badge|focus|shadow|border|overlay|alert|info|star|rating|disabled|placeholder|muted|foreground|text|label|outline|input|ring|destructive|notice|price|gradient|hover|active|secondary-button|scrollbar|selection)/;
const BACKGROUND_VAR = /^(?:color-)?(?:base-)?background(?:-1)?(?:-color)?$|^bg$|^color-bg$|^(?:site|page|body)-(?:background|bg)(?:-color)?$/;
const TEXT_VAR = /^(?:color-)?(?:base-)?(?:text|foreground|body-text|text-color|color-text)(?:-1)?$|^heading(?:-[a-z]+)*-color$|^(?:color-)?headings?$/;

/** Selectors for things whose colour is the brand colour (buttons, primary links). */
const BUTTON_SELECTOR = /(^|[\s,>+~.#])(button|\.btn|\.button|\[type=["']?submit|\.shopify-payment-button|\.cta|\.product-form__submit|\.add-to-cart)/i;
/** Selectors from widgets that are never the brand (reviews, cookie banners, chat, payment buttons). */
const WIDGET_SELECTOR = /(jdgm|judgeme|yotpo|stamped|loox|okendo|klaviyo|cookie|consent|onetrust|cc-|gdpr|chat|intercom|tidio|zendesk|paypal|apple-pay|gpay|google-pay|shop-pay|afterpay|klarna|stars?|rating|badge|sale|error|alert|toast|disabled)/i;

interface Tally { score: number; why: Set<string> }

function add(map: Map<string, Tally>, hex: string, score: number, why: string) {
  const t = map.get(hex) ?? { score: 0, why: new Set<string>() };
  t.score += score;
  t.why.add(why);
  map.set(hex, t);
}

/**
 * Picks the brand's primary, secondary and page colours from a page's HTML and its CSS.
 * `css` is the page's inline <style> blocks plus its own stylesheets (not third-party ones).
 */
export function extractSiteColors(html: string, css: string): SiteColors {
  const reasons: string[] = [];
  const brand = new Map<string, Tally>();
  const backgrounds = new Map<string, Tally>();
  const texts = new Map<string, Tally>();

  // 1. <meta name="theme-color"> is usually set to the brand colour on purpose.
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    const name = /\bname=["']?([^"'\s>]+)/i.exec(tag)?.[1]?.toLowerCase();
    const content = /\bcontent=["']([^"']+)["']/i.exec(tag)?.[1];
    if (!name || !content) continue;
    const hex = parseCssColor(content);
    if (!hex) continue;
    // Many shops set theme-color to their page colour (Allbirds: a cream), not their brand colour.
    if (name === 'theme-color' && lightness(hex) > 0.82 && chroma(hex) < 0.15) { add(backgrounds, hex, 12, 'theme-color meta'); continue; }
    if (name === 'theme-color' && !isWhiteish(hex)) add(brand, hex, 30, 'theme-color meta');
    if (name === 'msapplication-tilecolor' && !isWhiteish(hex)) add(brand, hex, 12, 'tile colour meta');
  }

  // 2. CSS variables: brand-named ones count a lot; background ones give the page colour.
  const vars = new Map<string, string>();
  for (const m of css.matchAll(/--([a-z0-9_-]+)\s*:\s*([^;}{]+)/gi)) {
    // Squarespace and some builders name variables in camelCase: --primaryButtonBackgroundColor.
    const name = m[1].replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
    const value = m[2].trim();
    const hex = parseCssColor(value, true) ?? colorsInValue(value)[0] ?? null;
    if (!hex) continue;
    if (!vars.has(name)) vars.set(name, hex);
    if (BACKGROUND_VAR.test(name)) { add(backgrounds, hex, 10, `--${name}`); continue; }
    if (TEXT_VAR.test(name)) { add(texts, hex, 10, `--${name}`); continue; }
    if (BRAND_VAR.test(name) && !NOT_BRAND_VAR.test(name)) {
      // Button and primary variables are what the brand paints its buttons with: even black counts here.
      const strong = /(primary|brand|button|btn|cta)/.test(name);
      add(brand, hex, strong ? 18 : 8, `--${name}`);
    }
  }
  const resolve = (value: string): string[] => {
    const direct = colorsInValue(value);
    for (const v of value.matchAll(/var\(\s*--([a-z0-9_-]+)/gi)) {
      const hex = vars.get(v[1].toLowerCase());
      if (hex) direct.push(hex);
    }
    return direct;
  };

  // 3. Rules: button backgrounds, link colours, the body background.
  for (const m of css.matchAll(/([^{}@;]+)\{([^{}]*)\}/g)) {
    const selector = m[1].trim();
    const body = m[2];
    if (WIDGET_SELECTOR.test(selector)) continue;
    const bg = /(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/i.exec(body)?.[1];
    const color = /(?:^|;)\s*color\s*:\s*([^;]+)/i.exec(body)?.[1];
    if (BUTTON_SELECTOR.test(selector) && !/:(hover|focus|active|disabled)|secondary|outline|ghost|link|close|icon/i.test(selector)) {
      for (const hex of bg ? resolve(bg) : []) if (!isWhiteish(hex)) add(brand, hex, 10, `button background (${selector.slice(0, 40)})`);
    } else if (BUTTON_SELECTOR.test(selector) && /secondary|alt/i.test(selector) && !/:(hover|focus|active)/.test(selector)) {
      // A second button style in its own colour is the brand's second colour.
      for (const hex of bg ? resolve(bg) : []) if (!isNeutral(hex) && !isWhiteish(hex)) add(brand, hex, 8, 'secondary button background');
    }
    if (/(^|[\s,>.])(h1|h2|h3)(\s*[,{]|$)/.test(selector) && color) {
      for (const hex of resolve(color)) if (!isNeutral(hex)) add(brand, hex, 4, 'heading colour');
    }
    if (/(^|[\s,])a(\s*[,{]|$)|(^|[\s,])a:link\b/.test(selector) && color) {
      for (const hex of resolve(color)) if (!isNeutral(hex)) add(brand, hex, 4, 'link colour');
    }
    if (/(^|[\s,])(html|body|:root)(\s*[,{]|$)/.test(selector) && bg) {
      for (const hex of resolve(bg)) add(backgrounds, hex, 8, `${selector.slice(0, 20)} background`);
    }
    if (/(^|[\s,])(body|h1|h2|\.h1|\.h2)(\s*[,{]|$)/.test(selector) && color) {
      for (const hex of resolve(color)) if (lightness(hex) < 0.45) add(texts, hex, 6, `${selector.slice(0, 20)} text`);
    }
    if (/(^|[\s,.#-])(header|nav|navbar|site-header|announcement-bar)\b/i.test(selector) && bg) {
      for (const hex of resolve(bg)) if (!isWhiteish(hex) && !isNeutral(hex)) add(brand, hex, 3, 'header background');
    }
  }

  // 4. Frequency of saturated colours, as a tie-breaker only (capped so one long stylesheet can't drown the rest).
  const freq = new Map<string, number>();
  for (const hex of colorsInValue(css)) if (!isNeutral(hex) && lightness(hex) > 0.12 && lightness(hex) < 0.92) freq.set(hex, (freq.get(hex) ?? 0) + 1);
  for (const [hex, n] of freq) add(brand, hex, Math.min(6, n * 0.5), 'used often');

  // Page background: a light colour that isn't plain white.
  let background: string | undefined;
  const bgRanked = [...backgrounds.entries()].sort((a, b) => b[1].score - a[1].score);
  const topBg = bgRanked.find(([hex]) => lightness(hex) > 0.82);
  if (topBg && !isWhiteish(topBg[0])) {
    background = topBg[0];
    reasons.push(`background ${background}: ${[...topBg[1].why].join(', ')}`);
  }

  // Primary: highest score. A saturated colour wins over a neutral one unless the neutral is clearly stronger
  // (a black-button shop really is a black-button shop).
  const ranked = [...brand.entries()]
    .filter(([hex]) => !isWhiteish(hex) && (!background || colorDistance(hex, background) > 30))
    .sort((a, b) => b[1].score - a[1].score);
  const topColor = ranked.find(([hex]) => !isNeutral(hex));
  const topNeutral = ranked.find(([hex]) => isNeutral(hex) && lightness(hex) < 0.35);
  let primaryEntry = topColor;
  if (topNeutral && (!topColor || topNeutral[1].score >= topColor[1].score * 1.6)) primaryEntry = topNeutral;
  if (topColor && topColor[1].score < 6 && topNeutral && topNeutral[1].score >= 10) primaryEntry = topNeutral;
  const primary = primaryEntry?.[0];
  if (primaryEntry) reasons.push(`primary ${primaryEntry[0]}: ${[...primaryEntry[1].why].slice(0, 3).join(', ')}`);

  // Secondary: a clearly different, clearly used colour. None is better than a random one.
  let secondary: string | undefined;
  if (primary) {
    const second = ranked.find(([hex, t]) => hex !== primary && colorDistance(hex, primary) > 60 && !isNeutral(hex) && t.score >= 10);
    if (second) {
      secondary = second[0];
      reasons.push(`secondary ${secondary}: ${[...second[1].why].slice(0, 3).join(', ')}`);
    }
  }

  // Text colour: the darkest well-used one (headings and body copy).
  const textEntry = [...texts.entries()].filter(([hex]) => lightness(hex) < 0.45).sort((a, b) => b[1].score - a[1].score)[0];
  const text = textEntry?.[0];
  if (textEntry) reasons.push(`text ${text}: ${[...textEntry[1].why].slice(0, 2).join(', ')}`);

  // No second brand colour: a black-button shop's second colour is the accent it uses elsewhere (even lightly
  // used); a coloured brand's second colour is the dark it sets its type in (a navy, a brown), when that dark is
  // not plain black.
  if (primary && !secondary) {
    if (isNeutral(primary)) {
      const accent = ranked.find(([hex, t]) => !isNeutral(hex) && t.score >= 3 && colorDistance(hex, primary) > 60);
      if (accent) {
        secondary = accent[0];
        reasons.push(`secondary ${secondary}: accent beside a ${primary} primary (${[...accent[1].why].slice(0, 2).join(', ')})`);
      }
    } else if (text && colorDistance(text, primary) > 60 && chroma(text) >= 0.04) {
      secondary = text;
      reasons.push(`secondary ${secondary}: the site's type colour`);
    }
  }

  return { primary, secondary, background, text, reasons };
}
