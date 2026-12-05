import React from 'react';
import { render } from '@react-email/render';
import {
  Html,
  Head,
  Body,
  Preview,
  Section as REmailSection,
  Row,
  Column,
  Heading,
  Text,
  Button,
  Link,
  Img,
  Hr,
  CodeBlock,
  atomDark,
  oneDark,
  oneLight,
  dracula,
} from '@react-email/components';
import type { GeneratedEmail, EmailSection, BorderOverride, FrameOverride } from '@/lib/ai/claude';
import type { BrandProfile } from '@/lib/db/types';
import { buildEmailPalette, type EmailColorPalette } from '@/lib/colors/palette';
import {
  borderValue,
  shadowValue,
  overrideBox,
  overrideSectionBorder,
  overrideHr,
  cardTextColor,
  boxed,
  BOX as BOX_KEY,
  applyElementStyles,
} from '@/lib/email/overrides';
import { addOutlookShell, gradientWithFallback, solidFromGradient } from '@/lib/email/outlook';
import { vmlBackgrounds, vmlButtons } from '@/lib/email/outlook-vml';
import { tintablePhoto } from '@/lib/email/bg-photo';
import { contrastRatio, mutedTextOn } from '@/lib/colors/contrast';
import { fitImageWidths } from './image-widths';
import { imageSize, type ImageSize } from './image-size';

// ─────────────────────────────────────────────
// Outlook-safe Section and Container
// ─────────────────────────────────────────────

const PADDING_KEYS = ['padding', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'] as const;

/** Splits a style into what stays on the <table> and the padding, which Outlook for Windows only draws on a cell. */
function splitPadding(style: React.CSSProperties | undefined): { table: React.CSSProperties; cell: React.CSSProperties } {
  const table: Record<string, unknown> = { ...(style ?? {}) };
  const cell: Record<string, unknown> = {};
  for (const key of PADDING_KEYS) {
    if (key in table) {
      cell[key] = table[key];
      delete table[key];
    }
  }
  return { table: table as React.CSSProperties, cell: cell as React.CSSProperties };
}

type SectionProps = React.ComponentPropsWithoutRef<'table'>;

/**
 * React Email's Section (table > tbody > tr > td), with any padding moved from the table onto its cell.
 * Outlook for Windows ignores padding on a table, so sections lost their spacing and text ran to the edge.
 * The nesting is the same; the section's class goes on the cell with the padding, so the mobile rule
 * (.em-section) still trims the side padding there.
 */
function Section({ children, style, className, ...props }: SectionProps) {
  const { table, cell } = splitPadding(style);
  if (Object.keys(cell).length === 0) {
    return React.createElement(REmailSection, { ...props, className, style }, children);
  }
  return React.createElement('table', {
    align: 'center', width: '100%', border: 0, cellPadding: '0', cellSpacing: '0', role: 'presentation',
    ...props, style: table,
  },
    React.createElement('tbody', null,
      React.createElement('tr', null,
        React.createElement('td', { className, style: cell }, children))));
}

/**
 * React Email's Container (max-width table > tbody > tr > td), with the frame's padding on the cell for
 * the same reason as Section. The table keeps class em-wrap (the Outlook shell looks for it); the cell gets
 * em-wrap-pad, which the mobile rule narrows.
 */
function Container({ children, style, className, ...props }: SectionProps) {
  const { table, cell } = splitPadding(style);
  return React.createElement('table', {
    align: 'center', width: '100%', ...props, border: 0, cellPadding: '0', cellSpacing: '0', role: 'presentation',
    className, style: { maxWidth: '37.5em', ...table },
  },
    React.createElement('tbody', null,
      React.createElement('tr', { style: { width: '100%' } },
        React.createElement('td', { className: Object.keys(cell).length ? 'em-wrap-pad' : undefined, style: Object.keys(cell).length ? cell : undefined }, children))));
}
import { solidifyColors } from './solid-colors';
import { DEFAULT_PRIMARY_COLOR } from '@/lib/colors/defaults';

// ─────────────────────────────────────────────
// Font resolver — fetches Google Fonts CSS on the server with a real browser
// UA so we get back actual @font-face blocks. Those blocks reference static
// fonts.gstatic.com URLs that email clients can load without any UA check.
// Results are cached per URL for the lifetime of the server process.
// ─────────────────────────────────────────────

const _fontCSSCache = new Map<string, string>();

async function resolveFontFaceCSS(googleFontsUrl: string): Promise<string> {
  if (!googleFontsUrl) return '';  // system fonts only: nothing to fetch
  if (_fontCSSCache.has(googleFontsUrl)) return _fontCSSCache.get(googleFontsUrl)!;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(googleFontsUrl, {
      headers: {
        // A real Chrome UA so Google Fonts returns WOFF2 @font-face declarations
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Accept': 'text/css,*/*;q=0.1',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) { return ''; }  // don't cache failures — retry on next request
    const css = await res.text();
    // Extract @font-face blocks — src URLs inside point to fonts.gstatic.com
    // which is a pure static CDN (no UA detection, email clients load fine)
    const blocks = (css.match(/@font-face\s*\{[\s\S]*?\}/g) ?? []).join('\n');
    if (blocks) _fontCSSCache.set(googleFontsUrl, blocks);  // only cache successful results
    return blocks;
  } catch {
    return '';  // don't cache failures — retry on next request
  }
}

// ─────────────────────────────────────────────
// Preview-mode data attribute helper
// ─────────────────────────────────────────────

/** Data attrs identifying a text field: used for inline editing in the preview and as the element's style id. */
function pv(_preview: boolean, si: number, field: string, ti?: number): Record<string, string> {
  // Always emitted: applyElementStyles() reads these to give the element a stable id,
  // then strips them from the final HTML when not rendering a preview.
  const a: Record<string, string> = { 'data-em-field': field, 'data-em-si': String(si) };
  if (ti != null) a['data-em-ti'] = String(ti);
  return a;
}

/**
 * Applies the user's top/bottom spacing to a CSS padding shorthand ("48px 40px",
 * "20px 0", ...). Returns the original string untouched when nothing is set, so
 * emails without spacing overrides render exactly as before.
 */
/**
 * A block's spacing value as a whole number of px between 0 and 160, or undefined when it isn't a usable number.
 * Spacing can come from the AI edit as well as the editor, so a negative, huge or non-numeric value must never reach
 * the CSS: a negative padding makes the browser drop the whole padding rule, and the block's content then touches
 * (or runs into) what's around it.
 */
function spacingPx(v: unknown): number | undefined {
  const n = typeof v === 'string' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isFinite(n)) return undefined;
  return Math.min(160, Math.max(0, Math.round(n)));
}

/**
 * A size control (avatar, icon, image width...) as a whole number kept inside the range the layout can hold.
 * An AI edit can hand back anything (0, 2000, "80px"), and an unchecked value pushed images past their cell.
 */
function sizeIn(v: unknown, fallback: number, min: number, max: number): number {
  const n = typeof v === 'string' ? parseFloat(v) : v;
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function spacedPadding(original: string, spacing?: { top?: number; bottom?: number }): string {
  const sTop = spacingPx(spacing?.top);
  const sBottom = spacingPx(spacing?.bottom);
  if (sTop == null && sBottom == null) return original;
  const [t, r = t, b = t, l = r] = original.trim().split(/\s+/);
  const top = sTop != null ? `${sTop}px` : t;
  const bottom = sBottom != null ? `${sBottom}px` : b;
  return `${top} ${r} ${bottom} ${l}`;
}

/** Empty vertical space of a fixed height, drawn the same in Outlook (which ignores padding on many elements). */
function spacerDiv(height: number): React.ReactElement {
  return React.createElement('div', {
    'aria-hidden': 'true',
    style: { height: `${height}px`, lineHeight: `${height}px`, fontSize: '1px', msoLineHeightRule: 'exactly' } as React.CSSProperties,
  }, '\u00a0');
}

const MARGIN_KEYS = ['margin', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft'] as const;

/**
 * A box drawn as a one-cell table, with its padding, background and border on the cell. Outlook for Windows
 * ignores padding on a <div> and draws its background only behind the text, so a padded div box lost its inner
 * space there (text ran into the edges, a label lost its pill). Margins stay on the table; everything else,
 * including the style-id mark (BOX) that lets the editor restyle the box, goes on the cell.
 * `fit` makes the box as wide as its content; with `align` it is placed left, centre or right, in Outlook too.
 */
function cellBox(
  style: React.CSSProperties | Record<string | symbol, unknown>,
  opts: { className?: string; align?: 'left' | 'center' | 'right'; fit?: boolean; key?: React.Key },
  ...children: React.ReactNode[]
): React.ReactElement {
  const cell: Record<string | symbol, unknown> = { ...style };
  const table: Record<string, unknown> = {};
  for (const k of MARGIN_KEYS) if (k in cell) { table[k] = cell[k]; delete cell[k]; }
  delete cell.display;
  // Outlook reads bgcolor; a see-through colour here is made solid on export, like the style one.
  const bg = typeof cell.backgroundColor === 'string' && /^(#[0-9a-f]{6}([0-9a-f]{2})?|rgba?\([^)]*\))$/i.test(cell.backgroundColor.trim()) ? cell.backgroundColor.trim() : undefined;
  const textAlign = cell.textAlign as 'left' | 'center' | 'right' | undefined;
  const box = React.createElement('table', {
    key: opts.fit ? undefined : opts.key,
    role: 'presentation', border: 0, cellPadding: '0', cellSpacing: '0',
    ...(opts.fit ? {} : { width: '100%' }),
    ...(opts.fit && opts.align && opts.align !== 'left' ? { align: opts.align } : {}),
    style: { ...(opts.fit ? {} : { width: '100%' }), borderCollapse: 'separate' as const, ...(opts.fit ? {} : table) },
  },
    React.createElement('tbody', null,
      React.createElement('tr', null,
        React.createElement('td', {
          className: opts.className,
          ...(textAlign ? { align: textAlign } : {}),
          ...(bg ? { bgcolor: bg } : {}),
          style: cell as React.CSSProperties,
        }, ...children))));
  if (!opts.fit || !opts.align) return box;
  // A box as wide as its content: a full-width cell around it carries the alignment (Outlook reads the
  // cell's align, and browsers centre or right-align a table by it too) and the margins.
  const align = opts.align ?? 'left';
  return React.createElement('table', {
    key: opts.key, role: 'presentation', border: 0, cellPadding: '0', cellSpacing: '0', width: '100%',
    style: { width: '100%', ...table },
  },
    React.createElement('tbody', null,
      React.createElement('tr', null,
        // No text-align style here: the align attribute is what centres a table in browsers as well.
        React.createElement('td', { align }, box))));
}

/** Wraps an image in a link when the user set one. Plain <a> (not the Link component) so it never takes a numbered style id. */
function linkImage(href: string | undefined, img: React.ReactElement): React.ReactElement {
  if (!href) return img;
  return React.createElement('a', { href, style: { textDecoration: 'none' } }, img);
}

/** Row wrapped with table-layout:fixed. @react-email's Row renders a plain
 * <table> with no table-layout set, so explicit percentage widths on its
 * Columns (e.g. "width: 33%" for a 3-up grid) are only a hint under the
 * browser's default auto layout — a column with longer content (a longer
 * stat value, a longer feature title) can still claim extra width beyond
 * its share, so equal-width grids render visibly uneven on wide/desktop
 * viewports. Forcing fixed layout makes the browser honor the percentages
 * exactly, so every column in a row is genuinely equal width.
 */
function fixedRow(...children: React.ReactNode[]): React.ReactElement {
  return React.createElement(Row, { style: { tableLayout: 'fixed' as const }, children });
}

// ─────────────────────────────────────────────
// Font registry: the fonts a user can pick for an email.
// Only fonts already installed on Windows, Mac and iPhone are offered, so the
// email looks the same in Outlook on Windows, Gmail and Apple Mail. The list is
// the set Email on Acid, Litmus and Buttondown all treat as email-safe, plus
// Helvetica, which brands use first with Arial behind it. Outlook on
// Windows can't load web fonts (it drops to Times New Roman) and Gmail ignores
// them, so a web font would only ever show in Apple Mail.
// css      : exact CSS font-family value (with quotes if needed)
// fallback : appended fallback stack
// note     : where a reader may see a stand-in, shown in the font picker
// ─────────────────────────────────────────────

export type FontCategory = 'sans-serif' | 'serif' | 'monospace';

export interface FontDef {
  css: string;
  fallback: string;
  category: FontCategory;
  note?: string;
  /** Google Fonts API param string. No font in the registry has one now; kept so older callers type-check. */
  gfParam?: string;
}

export const FONT_REGISTRY: Record<string, FontDef> = {
  'Arial':           { css: 'Arial',                 fallback: 'Helvetica, sans-serif',          category: 'sans-serif' },
  'Helvetica':       { css: "'Helvetica Neue', Helvetica", fallback: 'Arial, sans-serif',        category: 'sans-serif', note: 'Shows as Arial on Windows' },
  'Verdana':         { css: 'Verdana',               fallback: 'Geneva, sans-serif',             category: 'sans-serif' },
  'Trebuchet MS':    { css: "'Trebuchet MS'",        fallback: 'Arial, sans-serif',              category: 'sans-serif' },
  'Georgia':         { css: 'Georgia',               fallback: "'Times New Roman', Times, serif", category: 'serif' },
  'Times New Roman': { css: "'Times New Roman'",     fallback: 'Times, serif',                   category: 'serif' },
  'Courier New':     { css: "'Courier New'",         fallback: 'Courier, monospace',             category: 'monospace' },
};

/**
 * Fonts that earlier versions of Emlet offered, mapped to the closest font that
 * works in every inbox. Saved emails and brand kits that use one keep working.
 */
const RETIRED_FONTS: Record<string, string> = {
  // Clean, neutral sans-serifs
  'Inter': 'Helvetica', 'Roboto': 'Helvetica', 'IBM Plex Sans': 'Helvetica', 'Instrument Sans': 'Helvetica',
  'Libre Franklin': 'Helvetica', 'Gothic A1': 'Helvetica', 'Noto Sans': 'Helvetica', 'Space Grotesk': 'Helvetica',
  'Syne': 'Helvetica', 'Oswald': 'Helvetica',
  // Wide, geometric sans-serifs
  'DM Sans': 'Verdana', 'Montserrat': 'Verdana', 'Poppins': 'Verdana', 'Work Sans': 'Verdana', 'Raleway': 'Verdana',
  // Friendly, humanist sans-serifs
  'Open Sans': 'Trebuchet MS', 'Lato': 'Trebuchet MS', 'Source Sans 3': 'Trebuchet MS', 'PT Sans': 'Trebuchet MS',
  'Karla': 'Trebuchet MS', 'Alegreya Sans': 'Trebuchet MS',
  // Serifs
  'Merriweather': 'Georgia', 'Lora': 'Georgia', 'Bitter': 'Georgia', 'PT Serif': 'Georgia', 'Noto Serif': 'Georgia',
  'Libre Baskerville': 'Georgia', 'Spectral': 'Georgia', 'Taviraj': 'Georgia', 'Eczar': 'Georgia', 'Alegreya': 'Georgia',
  'Playfair Display': 'Georgia', 'Instrument Serif': 'Georgia',
  'EB Garamond': 'Georgia', 'Cormorant': 'Georgia', 'Palatino': 'Georgia',
  // Monospace and old system names
  'Space Mono': 'Courier New', 'Lucida Console': 'Courier New', 'Courier': 'Courier New',
};

/**
 * The fonts a new email starts in, per design style, when the brand kit has none.
 * One pair per font variant the AI can pick (fontVariant 0 to 3), each close in feel
 * to the web fonts that variant used to load, and all of them email-safe.
 */
export const STYLE_START_FONTS: Record<string, { heading: string; body: string }[]> = {
  simple:      [{ heading: 'Helvetica', body: 'Helvetica' }, { heading: 'Arial', body: 'Arial' }, { heading: 'Trebuchet MS', body: 'Trebuchet MS' }, { heading: 'Verdana', body: 'Verdana' }],
  minimalist:  [{ heading: 'Helvetica', body: 'Helvetica' }, { heading: 'Verdana', body: 'Helvetica' }, { heading: 'Trebuchet MS', body: 'Trebuchet MS' }, { heading: 'Arial', body: 'Helvetica' }],
  editorial:   [{ heading: 'Georgia', body: 'Georgia' }, { heading: 'Times New Roman', body: 'Georgia' }, { heading: 'Georgia', body: 'Times New Roman' }, { heading: 'Georgia', body: 'Helvetica' }],
  retro:       [{ heading: 'Georgia', body: 'Trebuchet MS' }, { heading: 'Georgia', body: 'Verdana' }, { heading: 'Times New Roman', body: 'Trebuchet MS' }, { heading: 'Trebuchet MS', body: 'Trebuchet MS' }],
  brutalist:   [{ heading: 'Arial', body: 'Arial' }, { heading: 'Helvetica', body: 'Helvetica' }, { heading: 'Arial', body: 'Courier New' }, { heading: 'Verdana', body: 'Arial' }],
  cyberpunk:   [{ heading: 'Verdana', body: 'Courier New' }, { heading: 'Arial', body: 'Courier New' }, { heading: 'Courier New', body: 'Courier New' }, { heading: 'Courier New', body: 'Verdana' }],
  handwritten: [{ heading: 'Georgia', body: 'Trebuchet MS' }, { heading: 'Trebuchet MS', body: 'Trebuchet MS' }, { heading: 'Georgia', body: 'Verdana' }, { heading: 'Times New Roman', body: 'Trebuchet MS' }],
  bauhaus:     [{ heading: 'Arial', body: 'Helvetica' }, { heading: 'Arial', body: 'Verdana' }, { heading: 'Helvetica', body: 'Helvetica' }, { heading: 'Verdana', body: 'Verdana' }],
};

/** The email-safe pair a new email in this style starts in. */
export function styleStartFonts(style: string, variant?: number): { heading: string; body: string } {
  const pairs = STYLE_START_FONTS[style] || STYLE_START_FONTS.minimalist;
  return pairs[variant ?? 0] ?? pairs[0];
}

/** The registry name to use for a saved font name: itself, its replacement if it was retired, or null if unknown. */
export function resolveFontName(name: unknown): string | null {
  if (typeof name !== 'string' || !name) return null;
  if (Object.prototype.hasOwnProperty.call(FONT_REGISTRY, name)) return name;
  return Object.prototype.hasOwnProperty.call(RETIRED_FONTS, name) ? RETIRED_FONTS[name] : null;
}

/** Builds a Google Fonts CSS2 URL for up to two font names. Returns '' when neither needs one (all registry fonts are system fonts). */
export function buildGoogleFontsUrl(heading: string, body: string): string {
  const hName = resolveFontName(heading);
  const bName = resolveFontName(body);
  const hDef = hName ? FONT_REGISTRY[hName] : undefined;
  const bDef = bName ? FONT_REGISTRY[bName] : undefined;
  const params: string[] = [];
  if (hDef?.gfParam) params.push(`family=${hDef.gfParam}`);
  if (bDef?.gfParam && bName !== hName) params.push(`family=${bDef.gfParam}`);
  if (params.length === 0) return '';
  return `https://fonts.googleapis.com/css2?${params.join('&')}&display=swap`;
}

/** Returns the full CSS font-family string for a named font (with fallbacks). Retired fonts get their replacement. */
export function fontFamilyCSS(name: string, genericFallback = 'sans-serif'): string {
  const resolved = resolveFontName(name);
  const def = resolved ? FONT_REGISTRY[resolved] : undefined;
  if (!def) return genericFallback;
  return `${def.css}, ${def.fallback}`;
}

// ─────────────────────────────────────────────
// Style definitions per design style
// ─────────────────────────────────────────────

interface StyleConfig {
  fontFamily: string;
  headingFontFamily: string;
  googleFontsUrl: string;
  bodyBg: string;
  bodyColor: string;
  headingWeight: string;
  headingLetterSpacing: string;
  borderRadius: string;
  sectionBorderRadius: string;
  sectionPadding: string;
  /** Width of the email in px (frame width), for blocks that size things to it. */
  frameWidth?: number;
  /** Pixel size of each header/footer logo file, read before rendering, so a logo can be scaled to fit its space. */
  logoSizes?: Map<string, ImageSize | null>;
  buttonBorderRadius: string;
  buttonPadding: string;
  containerBorder: string;
  heroAlign: 'center' | 'left' | 'right';
  hrStyle: React.CSSProperties;
  sectionBorderStyle: React.CSSProperties;
  cardStyle: React.CSSProperties;
  /** Background/border/radius/shadow for the small container icons sit inside (feature-list, stats, columns). */
  iconBoxStyle: React.CSSProperties;
  /** Padding/radius/border for eyebrow pill/badge labels — background color is applied per-section at the call site. */
  badgeStyle: React.CSSProperties;
  /** CSS box-shadow for buttons outside the hero (which computes its own). Empty string where the border already carries the weight. */
  buttonShadow: string;
  /** When true, eyebrow labels render as bare text — no tinted background, no border. For styles with zero badge/pill treatment. */
  eyebrowFlat?: boolean;
}

export const styleConfigs: Record<string, StyleConfig> = {
  simple: {
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif",
    headingFontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif",
    googleFontsUrl: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap",
    bodyBg: '#ffffff',
    bodyColor: '#1f1f1f',
    headingWeight: '600',
    headingLetterSpacing: '-0.01em',
    borderRadius: '6px',
    sectionBorderRadius: '0',
    sectionPadding: '40px 40px',
    buttonBorderRadius: '6px',
    buttonPadding: '12px 28px',
    containerBorder: 'none',
    heroAlign: 'left',
    hrStyle: { borderColor: '#e5e5e5', borderWidth: '1px', margin: '24px 0' },
    sectionBorderStyle: {},
    cardStyle: { backgroundColor: 'transparent', padding: '16px 0' },
    iconBoxStyle: { backgroundColor: 'transparent', border: 'none', borderRadius: '0' },
    badgeStyle: { padding: '0', borderRadius: '0', border: 'none' },
    buttonShadow: '',
    eyebrowFlat: true,
  },
  minimalist: {
    fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif",
    headingFontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif",
    googleFontsUrl: "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;700&display=swap",
    bodyBg: '#f9f9f9',
    bodyColor: '#1a1a1a',
    headingWeight: '500',
    headingLetterSpacing: '-0.02em',
    borderRadius: '4px',
    sectionBorderRadius: '0',
    sectionPadding: '52px 40px',
    buttonBorderRadius: '4px',
    buttonPadding: '14px 44px',
    containerBorder: '1px solid #e8e8e8',
    heroAlign: 'center',
    hrStyle: { borderColor: '#eeeeee', borderWidth: '1px', margin: '24px 0' },
    sectionBorderStyle: {},
    cardStyle: { backgroundColor: '#ffffff', borderRadius: '10px', padding: '24px', border: '1px solid #f0f0f0' },
    iconBoxStyle: { backgroundColor: '#f7f7f8', border: '1px solid #ececec', borderRadius: '10px', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' },
    badgeStyle: { padding: '5px 12px', borderRadius: '20px' },
    buttonShadow: '',
  },
  editorial: {
    fontFamily: "'Lora', Georgia, 'Palatino Linotype', serif",
    headingFontFamily: "'Playfair Display', Georgia, 'Palatino Linotype', serif",
    googleFontsUrl: "https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;900&family=Lora:ital,wght@0,400;0,600;1,400&display=swap",
    bodyBg: '#fefefe',
    bodyColor: '#1a1a1a',
    headingWeight: '700',
    headingLetterSpacing: '0',
    borderRadius: '0',
    sectionBorderRadius: '0',
    sectionPadding: '48px 40px',
    buttonBorderRadius: '0',
    buttonPadding: '14px 44px',
    containerBorder: '1px solid #ddd',
    heroAlign: 'left',
    hrStyle: { borderColor: '#1a1a1a', borderWidth: '2px', margin: '24px 0' },
    sectionBorderStyle: { borderLeft: '4px solid #1a1a1a', paddingLeft: '16px' },
    cardStyle: { backgroundColor: '#f5f5f5', padding: '20px', borderLeft: '3px solid #1a1a1a' },
    iconBoxStyle: { backgroundColor: '#f5f5f5', border: '1px solid #1a1a1a', borderRadius: '0' },
    badgeStyle: { padding: '4px 10px', borderRadius: '0' },
    buttonShadow: '',
  },
  retro: {
    fontFamily: "'Nunito', 'Trebuchet MS', Georgia, sans-serif",
    headingFontFamily: "'DM Serif Display', Georgia, 'Palatino Linotype', serif",
    googleFontsUrl: "https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=Nunito:wght@400;700&display=swap",
    bodyBg: '#fdf6e3',
    bodyColor: '#3b2a1a',
    headingWeight: '700',
    headingLetterSpacing: '0.02em',
    borderRadius: '12px',
    sectionBorderRadius: '0',
    sectionPadding: '48px 40px',
    buttonBorderRadius: '20px',
    buttonPadding: '14px 44px',
    containerBorder: '2px solid #c8a96e',
    heroAlign: 'center',
    hrStyle: { borderColor: '#c8a96e', borderWidth: '2px', borderStyle: 'dashed', margin: '24px 0' },
    sectionBorderStyle: {},
    cardStyle: { backgroundColor: '#fffbf0', borderRadius: '16px', padding: '24px', border: '2px solid #c8a96e' },
    iconBoxStyle: { backgroundColor: '#fffbf0', border: '2px solid #c8a96e', borderRadius: '50%', boxShadow: '0 2px 6px rgba(200,169,110,0.35)' },
    badgeStyle: { padding: '5px 14px', borderRadius: '20px' },
    buttonShadow: '',
  },
  brutalist: {
    fontFamily: "'Space Grotesk', Arial, Helvetica, sans-serif",
    headingFontFamily: "'Space Grotesk', 'Arial Black', Gadget, sans-serif",
    googleFontsUrl: "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;700&display=swap",
    bodyBg: '#ffffff',
    bodyColor: '#111111',
    headingWeight: '900',
    headingLetterSpacing: '-0.03em',
    borderRadius: '0',
    sectionBorderRadius: '0',
    sectionPadding: '52px 40px',
    buttonBorderRadius: '0',
    buttonPadding: '16px 52px',
    containerBorder: '4px solid #000000',
    heroAlign: 'left',
    hrStyle: { borderColor: '#000000', borderWidth: '4px', margin: '24px 0' },
    sectionBorderStyle: { border: '3px solid #000', padding: '16px' },
    cardStyle: { backgroundColor: '#ffffff', padding: '24px', border: '3px solid #000000', boxShadow: '6px 6px 0px #000000' },
    iconBoxStyle: { backgroundColor: '#ffffff', border: '3px solid #000000', borderRadius: '0', boxShadow: '4px 4px 0px #000000' },
    badgeStyle: { padding: '6px 14px', borderRadius: '0', border: '3px solid #000000', boxShadow: '3px 3px 0px #000000' },
    buttonShadow: '',
  },
  cyberpunk: {
    fontFamily: "'Share Tech Mono', 'Courier New', Courier, monospace",
    headingFontFamily: "'Orbitron', 'Courier New', Courier, monospace",
    googleFontsUrl: "https://fonts.googleapis.com/css2?family=Orbitron:wght@700;900&family=Share+Tech+Mono&display=swap",
    bodyBg: '#0a0a0f',
    bodyColor: '#e0e0ff',
    headingWeight: '700',
    headingLetterSpacing: '0.05em',
    borderRadius: '2px',
    sectionBorderRadius: '0',
    sectionPadding: '48px 40px',
    buttonBorderRadius: '2px',
    buttonPadding: '14px 44px',
    containerBorder: '1px solid #00ffff',
    heroAlign: 'center',
    hrStyle: { borderColor: '#00ffff', borderWidth: '1px', margin: '24px 0' },
    sectionBorderStyle: { borderLeft: '3px solid #00ffff', paddingLeft: '16px' },
    cardStyle: { backgroundColor: '#0f0f1a', padding: '20px', border: '1px solid #00ffff', borderRadius: '6px' },
    iconBoxStyle: { backgroundColor: '#0f0f1a', border: '1px solid #00ffff', borderRadius: '6px', boxShadow: '0 0 12px rgba(0,255,255,0.35)' },
    badgeStyle: { padding: '5px 12px', borderRadius: '2px', border: '1px solid #00ffff' },
    buttonShadow: '0 0 16px rgba(0,255,255,0.35)',
  },
  handwritten: {
    fontFamily: "'Nunito', 'Trebuchet MS', Verdana, Arial, sans-serif",
    headingFontFamily: "'Caveat', Georgia, 'Palatino Linotype', serif",
    googleFontsUrl: "https://fonts.googleapis.com/css2?family=Caveat:wght@400;700&family=Nunito:wght@400;600&display=swap",
    bodyBg: '#fdfaf5',
    bodyColor: '#2c2c2c',
    headingWeight: '600',
    headingLetterSpacing: '0.01em',
    borderRadius: '8px',
    sectionBorderRadius: '0',
    sectionPadding: '44px 40px',
    buttonBorderRadius: '8px',
    buttonPadding: '14px 44px',
    containerBorder: '2px solid #d4c5a9',
    heroAlign: 'center',
    hrStyle: { borderColor: '#d4c5a9', borderWidth: '1px', borderStyle: 'dashed', margin: '20px 0' },
    sectionBorderStyle: {},
    cardStyle: { backgroundColor: '#fffef9', padding: '24px', borderRadius: '14px', border: '1px dashed #d4c5a9' },
    iconBoxStyle: { backgroundColor: '#fffef9', border: '1px dashed #d4c5a9', borderRadius: '50%', boxShadow: '0 2px 5px rgba(0,0,0,0.05)' },
    badgeStyle: { padding: '5px 14px', borderRadius: '20px' },
    buttonShadow: '',
  },
  bauhaus: {
    fontFamily: "'Work Sans', Verdana, Arial, Helvetica, sans-serif",
    headingFontFamily: "'Bebas Neue', Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif",
    googleFontsUrl: "https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Work+Sans:wght@400;700&display=swap",
    bodyBg: '#ffffff',
    bodyColor: '#111111',
    headingWeight: '900',
    headingLetterSpacing: '-0.02em',
    borderRadius: '0',
    sectionBorderRadius: '0',
    sectionPadding: '52px 40px',
    buttonBorderRadius: '0',
    buttonPadding: '16px 52px',
    containerBorder: '3px solid #000000',
    heroAlign: 'left',
    hrStyle: { borderColor: '#cc0000', borderWidth: '4px', margin: '24px 0' },
    sectionBorderStyle: {},
    cardStyle: { backgroundColor: '#f5f5f5', padding: '24px', border: '3px solid #000' },
    iconBoxStyle: { backgroundColor: '#ffffff', border: '3px solid #000000', borderRadius: '50%' },
    badgeStyle: { padding: '5px 12px', borderRadius: '0', border: '2px solid #000000' },
    buttonShadow: '',
  },
};

/**
 * Re-derives each style's card/icon/divider colors from the brand's palette
 * instead of the fixed neutrals in styleConfigs above — cards, icon boxes,
 * and accent borders (retro's gold, cyberpunk's cyan, bauhaus's red rule,
 * handwritten's tan) previously never varied by brand at all, regardless of
 * how bold or distinctive the brand's own colors were.
 *
 * Brutalist's and bauhaus's black borders/shadows are deliberately left
 * alone: that stark black-on-white grid is the recognizable visual grammar
 * of those two styles specifically, not a customizable "color slot" the way
 * a neutral card fill or a gold/cyan accent is — swapping it for a brand hue
 * would just make the style look broken rather than on-brand. Bauhaus's rule
 * color is the exception: the movement itself is defined by bold primary-
 * color accents against a black grid, so that becomes the brand's own color.
 * 'simple' has no visible card/icon chrome by design, so there's nothing to tint.
 */
function applyBrandPalette(designStyle: string, base: StyleConfig, palette: EmailColorPalette): StyleConfig {
  const config: StyleConfig = { ...base };
  switch (designStyle) {
    case 'minimalist':
      config.cardStyle = { ...base.cardStyle, backgroundColor: palette.surfaceAlt, border: `1px solid ${palette.primary}1a` };
      config.iconBoxStyle = { ...base.iconBoxStyle, backgroundColor: palette.accentLight, border: `1px solid ${palette.primary}33` };
      break;
    case 'editorial':
      config.cardStyle = { ...base.cardStyle, backgroundColor: palette.surfaceAlt, borderLeft: `3px solid ${palette.primaryDark}` };
      config.iconBoxStyle = { ...base.iconBoxStyle, backgroundColor: palette.surfaceAlt, border: `1px solid ${palette.primaryDark}` };
      config.hrStyle = { ...base.hrStyle, borderColor: palette.primaryDark };
      config.sectionBorderStyle = { ...base.sectionBorderStyle, borderLeft: `4px solid ${palette.primaryDark}` };
      break;
    case 'retro':
      config.cardStyle = { ...base.cardStyle, backgroundColor: palette.accentLight, border: `2px solid ${palette.accent}` };
      config.iconBoxStyle = { ...base.iconBoxStyle, backgroundColor: palette.accentLight, border: `2px solid ${palette.accent}`, boxShadow: `0 2px 6px ${palette.accent}55` };
      config.hrStyle = { ...base.hrStyle, borderColor: palette.accent };
      config.containerBorder = `2px solid ${palette.accent}`;
      break;
    case 'brutalist':
      config.cardStyle = { ...base.cardStyle, backgroundColor: palette.surfaceAlt };
      config.iconBoxStyle = { ...base.iconBoxStyle, backgroundColor: palette.surfaceAlt };
      break;
    case 'cyberpunk':
      config.cardStyle = { ...base.cardStyle, backgroundColor: palette.primaryDark, border: `1px solid ${palette.accent}` };
      config.iconBoxStyle = { ...base.iconBoxStyle, backgroundColor: palette.primaryDark, border: `1px solid ${palette.accent}`, boxShadow: `0 0 12px ${palette.accent}59` };
      config.hrStyle = { ...base.hrStyle, borderColor: palette.accent };
      config.sectionBorderStyle = { ...base.sectionBorderStyle, borderLeft: `3px solid ${palette.accent}` };
      config.containerBorder = `1px solid ${palette.accent}`;
      config.buttonShadow = `0 0 16px ${palette.accent}59`;
      break;
    case 'handwritten':
      config.cardStyle = { ...base.cardStyle, backgroundColor: palette.surfaceAlt, border: `1px dashed ${palette.accent}` };
      config.iconBoxStyle = { ...base.iconBoxStyle, backgroundColor: palette.surfaceAlt, border: `1px dashed ${palette.accent}` };
      config.hrStyle = { ...base.hrStyle, borderColor: palette.accent };
      config.containerBorder = `2px solid ${palette.accent}`;
      break;
    case 'bauhaus':
      config.cardStyle = { ...base.cardStyle, backgroundColor: palette.surfaceAlt };
      config.hrStyle = { ...base.hrStyle, borderColor: palette.primary };
      break;
    default:
      break;
  }
  return config;
}

// ─────────────────────────────────────────────
// User border / shadow overrides
// ─────────────────────────────────────────────

/** Returns a per-block copy of the style config with the user's border overrides applied. */
function applyBlockBorder(base: StyleConfig, o: BorderOverride): StyleConfig {
  const config: StyleConfig = { ...base };
  config.cardStyle = overrideBox(base.cardStyle, o);
  config.iconBoxStyle = overrideBox(base.iconBoxStyle, o);
  config.badgeStyle = overrideBox(base.badgeStyle, o);
  config.sectionBorderStyle = overrideSectionBorder(base.sectionBorderStyle, o);
  config.hrStyle = overrideHr(base.hrStyle, o);
  if (o.radius != null) config.sectionBorderRadius = `${o.radius}px`;
  return config;
}

/** Draws the user's border (and shadow) around a whole block by styling its root element. */
function applyOutline(el: React.ReactElement, o: BorderOverride): React.ReactElement {
  const extra: Record<string, unknown> = { border: borderValue(o) };
  if (o.radius != null) extra.borderRadius = `${o.radius}px`;
  const shadow = shadowValue(o);
  if (shadow !== undefined) extra.boxShadow = shadow;
  const props = el.props as { style?: React.CSSProperties };
  return React.cloneElement(el, { style: { ...props.style, ...extra } } as Record<string, unknown>);
}

/** Style for the outer 600px email container, with the user's frame overrides on top of the style's own. */
function frameStyle(config: StyleConfig, primaryColor: string, frame?: FrameOverride): React.CSSProperties {
  const style: Record<string, unknown> = {
    maxWidth: `${frame?.width ?? 600}px`,
    margin: '0 auto',
    backgroundColor: frame?.emailColor && /^#[0-9a-f]{6}$/i.test(frame.emailColor) ? frame.emailColor : config.bodyBg,
    border: config.containerBorder,
    borderRadius: config.borderRadius,
    overflow: 'hidden',
    padding: '0 40px',
    borderTop: `4px solid ${primaryColor}`,
    // A long link or word (a pasted URL, a coupon code) wraps instead of widening the email or being cut off.
    overflowWrap: 'break-word',
    wordBreak: 'break-word',
  };
  if (!frame) return style as React.CSSProperties;
  if (frame.mode === 'none') style.border = 'none';
  else if (frame.mode === 'custom') style.border = borderValue(frame);
  if (frame.radius != null) style.borderRadius = `${frame.radius}px`;
  const shadow = shadowValue(frame);
  if (shadow !== undefined) style.boxShadow = shadow;
  // The accent bar is a separate top border, set last so it wins over the frame's top edge.
  if (frame.accentBar === 'none') {
    style.borderTop = style.border === 'none' || style.border == null ? 'none' : style.border;
  } else if (frame.accentBar === 'custom') {
    style.borderTop = `${frame.accentBarWidth ?? 4}px solid ${frame.accentBarColor ?? primaryColor}`;
  }
  return style as React.CSSProperties;
}

// ─────────────────────────────────────────────
// Font variant map — curated heading + body pairs per design style
// ─────────────────────────────────────────────

export interface FontVariant {
  label: string;
  fontFamily: string;
  headingFontFamily: string;
  googleFontsUrl: string;
}

export const fontVariants: Record<string, FontVariant[]> = {
  simple: [
    {
      label: 'Inter',
      fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      headingFontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap',
    },
    {
      label: 'IBM Plex Sans',
      fontFamily: "'IBM Plex Sans', Arial, sans-serif",
      headingFontFamily: "'IBM Plex Sans', Arial, sans-serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:ital,wght@0,400;0,500;0,600&display=swap',
    },
    {
      label: 'Source Sans 3',
      fontFamily: "'Source Sans 3', Arial, sans-serif",
      headingFontFamily: "'Source Sans 3', Arial, sans-serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@400;500;600&display=swap',
    },
    {
      label: 'Work Sans',
      fontFamily: "'Work Sans', Arial, sans-serif",
      headingFontFamily: "'Work Sans', Arial, sans-serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Work+Sans:wght@400;500;600&display=swap',
    },
  ],
  minimalist: [
    {
      label: 'Plus Jakarta Sans',
      fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
      headingFontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;700&display=swap',
    },
    {
      label: 'Inter + DM Sans',
      fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      headingFontFamily: "'DM Sans', system-ui, -apple-system, sans-serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700&family=DM+Sans:wght@400;500;700&display=swap',
    },
    {
      label: 'Outfit',
      fontFamily: "'Outfit', system-ui, -apple-system, sans-serif",
      headingFontFamily: "'Outfit', system-ui, -apple-system, sans-serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;700&display=swap',
    },
    {
      label: 'Manrope + Syne',
      fontFamily: "'Manrope', system-ui, -apple-system, sans-serif",
      headingFontFamily: "'Syne', system-ui, -apple-system, sans-serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;700&family=Syne:wght@700;800&display=swap',
    },
  ],
  editorial: [
    {
      label: 'Lora + Playfair',
      fontFamily: "'Lora', Georgia, 'Palatino Linotype', serif",
      headingFontFamily: "'Playfair Display', Georgia, 'Palatino Linotype', serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;900&family=Lora:ital,wght@0,400;0,600;1,400&display=swap',
    },
    {
      label: 'Crimson Pro + Cormorant',
      fontFamily: "'Crimson Pro', Georgia, serif",
      headingFontFamily: "'Cormorant Garamond', Georgia, serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600;700&family=Crimson+Pro:ital,wght@0,400;0,600;1,400&display=swap',
    },
    {
      label: 'EB Garamond + DM Serif',
      fontFamily: "'EB Garamond', Georgia, serif",
      headingFontFamily: "'DM Serif Display', Georgia, serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=EB+Garamond:ital,wght@0,400;0,600;1,400&display=swap',
    },
    {
      label: 'Libre Baskerville',
      fontFamily: "'Libre Baskerville', Georgia, serif",
      headingFontFamily: "'Libre Baskerville', Georgia, serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Libre+Baskerville:ital,wght@0,400;0,700;1,400&display=swap',
    },
  ],
  retro: [
    {
      label: 'Nunito + DM Serif',
      fontFamily: "'Nunito', 'Trebuchet MS', sans-serif",
      headingFontFamily: "'DM Serif Display', Georgia, serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=Nunito:wght@400;700&display=swap',
    },
    {
      label: 'Josefin Sans + Abril Fatface',
      fontFamily: "'Josefin Sans', Arial, sans-serif",
      headingFontFamily: "'Abril Fatface', Georgia, serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Abril+Fatface&family=Josefin+Sans:wght@400;700&display=swap',
    },
    {
      label: 'Raleway + Lobster Two',
      fontFamily: "'Raleway', Arial, sans-serif",
      headingFontFamily: "'Lobster Two', Georgia, cursive",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Lobster+Two:ital,wght@0,700;1,700&family=Raleway:wght@400;700&display=swap',
    },
    {
      label: 'Karla + Fredoka',
      fontFamily: "'Karla', Arial, sans-serif",
      headingFontFamily: "'Fredoka', Arial, sans-serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Fredoka:wght@400;700&family=Karla:wght@400;700&display=swap',
    },
  ],
  brutalist: [
    {
      label: 'Space Grotesk',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      headingFontFamily: "'Space Grotesk', 'Arial Black', sans-serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;700&display=swap',
    },
    {
      label: 'Archivo Black',
      fontFamily: "'Archivo Black', Impact, sans-serif",
      headingFontFamily: "'Archivo Black', Impact, sans-serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Archivo+Black&display=swap',
    },
    {
      label: 'Barlow Condensed',
      fontFamily: "'Barlow Condensed', 'Arial Narrow', sans-serif",
      headingFontFamily: "'Barlow Condensed', 'Arial Narrow', sans-serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@400;700;900&display=swap',
    },
    {
      label: 'Teko',
      fontFamily: "'Teko', Impact, sans-serif",
      headingFontFamily: "'Teko', Impact, sans-serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Teko:wght@400;700&display=swap',
    },
  ],
  cyberpunk: [
    {
      label: 'Share Tech Mono + Orbitron',
      fontFamily: "'Share Tech Mono', 'Courier New', monospace",
      headingFontFamily: "'Orbitron', 'Courier New', monospace",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Orbitron:wght@700;900&family=Share+Tech+Mono&display=swap',
    },
    {
      label: 'Exo 2 + Russo One',
      fontFamily: "'Exo 2', sans-serif",
      headingFontFamily: "'Russo One', sans-serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Russo+One&family=Exo+2:wght@400;700&display=swap',
    },
    {
      label: 'Rajdhani + Audiowide',
      fontFamily: "'Rajdhani', sans-serif",
      headingFontFamily: "'Audiowide', sans-serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Audiowide&family=Rajdhani:wght@400;700&display=swap',
    },
    {
      label: 'Oxanium',
      fontFamily: "'Oxanium', monospace",
      headingFontFamily: "'Oxanium', monospace",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Oxanium:wght@400;700&display=swap',
    },
  ],
  handwritten: [
    {
      label: 'Nunito + Caveat',
      fontFamily: "'Nunito', 'Trebuchet MS', sans-serif",
      headingFontFamily: "'Caveat', Georgia, 'Palatino Linotype', serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Caveat:wght@400;700&family=Nunito:wght@400;600&display=swap',
    },
    {
      label: 'Quicksand + Patrick Hand',
      fontFamily: "'Quicksand', sans-serif",
      headingFontFamily: "'Patrick Hand', Georgia, serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Patrick+Hand&family=Quicksand:wght@400;600&display=swap',
    },
    {
      label: 'Comfortaa + Pacifico',
      fontFamily: "'Comfortaa', sans-serif",
      headingFontFamily: "'Pacifico', Georgia, serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Pacifico&family=Comfortaa:wght@400;700&display=swap',
    },
    {
      label: 'Lato + Kalam',
      fontFamily: "'Lato', sans-serif",
      headingFontFamily: "'Kalam', Georgia, serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Kalam:wght@400;700&family=Lato:wght@400;700&display=swap',
    },
  ],
  bauhaus: [
    {
      label: 'Work Sans + Bebas Neue',
      fontFamily: "'Work Sans', Verdana, sans-serif",
      headingFontFamily: "'Bebas Neue', Impact, sans-serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Work+Sans:wght@400;700&display=swap',
    },
    {
      label: 'Raleway + Anton',
      fontFamily: "'Raleway', Arial, sans-serif",
      headingFontFamily: "'Anton', Impact, sans-serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Anton&family=Raleway:wght@400;700&display=swap',
    },
    {
      label: 'Montserrat + Black Han Sans',
      fontFamily: "'Montserrat', Arial, sans-serif",
      headingFontFamily: "'Black Han Sans', Impact, sans-serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Black+Han+Sans&family=Montserrat:wght@400;700&display=swap',
    },
    {
      label: 'Fjalla One',
      fontFamily: "'Fjalla One', Impact, sans-serif",
      headingFontFamily: "'Fjalla One', Impact, sans-serif",
      googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Fjalla+One&display=swap',
    },
  ],
};

// ─────────────────────────────────────────────
// Icon helper
// ─────────────────────────────────────────────

/**
 * Renders a Phosphor icon via the Iconify API as an <img> tag (works in all modern email clients).
 * Falls back to an emoji/unicode Text element when no iconName is provided.
 */
function renderPhosphorIcon(
  iconName: string | undefined,
  emojiFallback: string | undefined,
  color: string,
  size: number,
): React.ReactElement {
  if (iconName) {
    const encodedColor = encodeURIComponent(color);
    // Request 2× the display size so icons look sharp on retina/HiDPI screens
    const fetch2x = size * 2;
    const url = `https://api.iconify.design/ph/${iconName}.svg?color=${encodedColor}&width=${fetch2x}&height=${fetch2x}`;
    return React.createElement(Img, {
      ...({ 'data-em-kind': 'icon' } as Record<string, string>),
      src: url,
      alt: iconName,
      width: String(fetch2x),
      height: String(fetch2x),
      style: { width: `${size}px`, height: `${size}px`, display: 'block', margin: '0 auto' },
    });
  }
  return React.createElement(Text, {
    style: { fontSize: `${Math.round(size * 0.85)}px`, margin: '0', lineHeight: '1', textAlign: 'center' as const },
  }, emojiFallback || '\u2726');
}

/**
 * Wraps a Phosphor/emoji icon in a per-style container (background, border,
 * radius, shadow) so icons read as designed elements instead of bare glyphs
 * floating next to text.
 */
function renderIconChip(
  iconName: string | undefined,
  emojiFallback: string | undefined,
  color: string,
  config: StyleConfig,
  size: number,
): React.ReactElement {
  const box = size + 24;
  // The box is a table cell, so `verticalAlign:'middle'` centres the icon in it and Outlook keeps its size and
  // colour. A table is block-level, so a centred card (`textAlign:'center'`) would not move it; the inline-block
  // wrapper lets it line up with the centred text below it.
  return React.createElement('div', { style: { display: 'inline-block' } },
    cellBox({ ...config.iconBoxStyle, width: `${box}px`, height: `${box}px`, textAlign: 'center' as const, verticalAlign: 'middle' as const }, { fit: true },
      renderPhosphorIcon(iconName, emojiFallback, color, size))
  );
}

/**
 * Renders an eyebrow label as a per-style pill/badge instead of bare
 * uppercase text — mirrors the small tag/stamp treatment used in polished
 * hand-designed emails.
 */
function renderEyebrow(
  text: string,
  color: string,
  config: StyleConfig,
  preview: boolean,
  si: number,
  align: 'left' | 'center' | 'right' = 'left',
): React.ReactElement {
  const label = React.createElement(Text, {
      ...pv(preview, si, 'eyebrow'),
      style: {
        fontFamily: config.fontFamily,
        fontSize: '11px',
        fontWeight: '700',
        textTransform: 'uppercase' as const,
        letterSpacing: '0.1em',
        color,
        margin: '0',
      }
    }, text);
  if (config.eyebrowFlat) return React.createElement('div', { style: { display: 'inline-block', marginBottom: '12px' } }, label);
  // The pill is a table cell, so Outlook keeps its padding and colour.
  return cellBox({
    ...config.badgeStyle,
    backgroundColor: color + '1A',
    border: config.badgeStyle.border ?? `1px solid ${color}55`,
    marginBottom: '12px',
  }, { fit: true, align }, label);
}

// ─────────────────────────────────────────────
// Section renderers
// ─────────────────────────────────────────────

/**
 * Background fill for a section's outer wrapper: gradient takes precedence
 * over a solid color (matches the hero/cta priority), falls back to nothing
 * (transparent, inherits the email body background) when neither is set.
 */
function bgFillStyle(section: EmailSection, borderRadius?: string): React.CSSProperties {
  if (section.backgroundGradient) {
    // Outlook for Windows drops CSS gradients, so keep a solid colour underneath.
    const solid = solidFromGradient(section.backgroundGradient) ?? section.backgroundColor;
    return { background: section.backgroundGradient, ...(solid ? { backgroundColor: solid } : {}), ...(borderRadius ? { borderRadius } : {}) };
  }
  if (section.backgroundColor) return { backgroundColor: section.backgroundColor, ...(borderRadius ? { borderRadius } : {}) };
  return {};
}

/**
 * The solid colour behind a header or footer logo, used as the logo's own backing, or null when the
 * section has a gradient (a flat box would show on it).
 *
 * Mail apps that force dark mode (Gmail's apps, Outlook) invert background and text colours but leave images
 * alone, so a dark logo on a transparent background ends up dark on dark and vanishes. Giving the logo its
 * section's colour as both a background colour and a one-colour gradient keeps the logo on the colour it was
 * designed against: Gmail doesn't invert background images, and Outlook.com is told to keep the colour by the
 * [data-ogsb] rule in the head. In light mode it's the same colour as behind it, so nothing changes.
 */
function logoBackingColor(section: EmailSection, config: StyleConfig): string | null {
  if (section.backgroundGradient) return null;
  const bg = /^#[0-9a-f]{6}$/i.test(section.backgroundColor ?? '') ? section.backgroundColor! : config.bodyBg;
  return /^#[0-9a-f]{6}$/i.test(bg) ? bg.toLowerCase() : null;
}

function logoBackingStyle(color: string | null): React.CSSProperties {
  return color ? { backgroundColor: color, backgroundImage: `linear-gradient(${color},${color})` } : {};
}

const logoClass = (color: string | null) => (color ? `em-logo em-logo-bg-${color.slice(1)}` : 'em-logo');

/**
 * Height and max width for a header or footer logo that keep it inside the space it has.
 *
 * The logo height can be set up to 160px in the editor (or by the AI edit), and the max width followed it at 4x the
 * height, so a tall or wide logo came out wider than the email and pushed past the block (and the header's tagline
 * with it). Here the width is capped to the space available, and when the file's own shape is known the height is
 * lowered to match, so the logo shrinks in proportion instead of being squashed.
 */
function fitLogo(section: EmailSection, config: StyleConfig, defaultHeight: number, defaultMaxWidth: number, space: number): { height: number; maxWidth: number } {
  const wanted = Math.min(160, Math.max(12, Math.round(Number(section.logoHeight) || defaultHeight)));
  const maxWidth = Math.max(48, Math.floor(Math.min(section.logoHeight ? wanted * 4 : defaultMaxWidth, space)));
  let height = wanted;
  const natural = section.logoUrl ? config.logoSizes?.get(section.logoUrl) : undefined;
  if (natural && natural.width > 0 && natural.height > 0) {
    const shownWidth = (height * natural.width) / natural.height;
    if (shownWidth > maxWidth) height = Math.max(12, Math.floor((maxWidth * natural.height) / natural.width));
  }
  return { height, maxWidth };
}

/** Width of the email's content area: the frame width less the frame's own side padding (40px each side). */
const contentWidth = (config: StyleConfig) => (config.frameWidth ?? 600) - 80;

/**
 * Marks a block with a background photo for Outlook's VML copy of it (see outlook-vml.ts): the photo, the tint
 * over it and the fallback colour. In the editor's preview, only a mark the Outlook simulation reads.
 */
function photoMarks(section: EmailSection, inner: React.CSSProperties, outer: React.CSSProperties, preview: boolean): Record<string, string> {
  const src = section.backgroundImageUrl;
  if (!src || !tintablePhoto(src)) return {};
  if (preview) return { 'data-em-bgphoto': '1' };
  const tint = typeof inner.background === 'string' ? inner.background : '';
  return {
    'data-vml-src': src,
    ...(tint ? { 'data-vml-tint': tint } : {}),
    ...(typeof outer.backgroundColor === 'string' ? { 'data-vml-color': outer.backgroundColor } : {}),
  };
}

function renderHero(section: EmailSection, config: StyleConfig, primaryColor: string, palette: EmailColorPalette, si = 0, preview = false): React.ReactElement {
  const hasBgImage = !!section.backgroundImageUrl;
  // True when nothing at all was set — the structural fallback path, which now
  // renders a dark duotone gradient (see sectionBgStyle below) rather than a
  // near-white wash, so it needs the same light-text treatment as a photo hero.
  const noExplicitBg = !hasBgImage && !section.backgroundGradient && !section.backgroundColor;
  const needsLightTreatment = hasBgImage || noExplicitBg;
  const fg  = section.textColor || (needsLightTreatment ? '#ffffff' : config.bodyColor);
  const btn = section.buttonColor || primaryColor;
  const align  = section.align ?? config.heroAlign;
  const layout = hasBgImage ? 'photo-first' : (section.heroLayout ?? 'photo-first');

  // Section-level background: photo → gradient → solid color → brand duotone gradient
  const sectionBgStyle: React.CSSProperties = hasBgImage
    ? {
        backgroundImage: `url(${section.backgroundImageUrl})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
        // Solid-color fallback for Outlook desktop which ignores CSS background-image
        backgroundColor: section.backgroundColor || primaryColor,
      }
    : section.backgroundGradient
    ? gradientWithFallback(section.backgroundGradient, section.backgroundColor || palette.primaryDark)
    : section.backgroundColor
    ? { backgroundColor: section.backgroundColor }
    // Solid primaryDark underneath: Outlook drops the gradient, and the hero's text here is white.
    : gradientWithFallback(`linear-gradient(135deg, ${palette.primaryDark} 0%, ${palette.accentDark} 100%)`, palette.primaryDark);

  // Inner wrapper: overlay gradient + padding (replaces Section padding)
  const innerStyle: React.CSSProperties = hasBgImage
    ? {
        background: section.backgroundImageOverlay ||
          `linear-gradient(to bottom, ${palette.primaryDark}1a 0%, ${palette.accentDark}e6 100%)`,
        padding: spacedPadding('80px 48px', section.spacing),
        textAlign: align,
      }
    : layout === 'photo-bleed' && section.imageUrl
    ? {
        // The photo is the top of this block, so "space above the block" goes above the photo (see bleedTop below).
        // The gap between the photo and the label/headline under it stays fixed: letting the top spacing shrink it
        // put the label right against the photo's bottom edge.
        padding: spacedPadding('36px 40px 56px 40px', { bottom: section.spacing?.bottom }),
        textAlign: align,
      }
    : {
        padding: spacedPadding('72px 40px', section.spacing),
        textAlign: align,
      };

  const eyebrowColor = needsLightTreatment ? 'rgba(255,255,255,0.75)' : btn;
  const subColor     = needsLightTreatment ? 'rgba(255,255,255,0.82)' : fg + '99';
  const btnBg        = needsLightTreatment ? '#ffffff' : btn;
  const btnFg        = needsLightTreatment ? primaryColor : onButton(btn);
  // Flat buttons: a coloured glow under a button is one of the surest signs of a generated email.
  const btnShadow    = config.buttonShadow;
  const linkColor    = needsLightTreatment ? 'rgba(255,255,255,0.88)' : btn;

  // The photo: above the text (default), between the text and the button ("text-first", reads like a letter),
  // or edge to edge across the top of the email ("photo-bleed", how most shop emails open).
  const bleed = layout === 'photo-bleed';
  const heroImage = !hasBgImage && section.imageUrl
    ? linkImage(section.imageLinkUrl, React.createElement(Img, {
        src: section.imageUrl,
        alt: section.imageAlt || '',
        width: bleed ? '1200' : '1040',
        style: bleed
          ? { width: '100%', display: 'block', margin: '0' }
          : {
              width: '100%',
              maxWidth: `${sizeIn(section.imageMaxWidth, 520, 80, contentWidth(config))}px`,
              borderRadius: config.borderRadius,
              display: 'block',
              margin: layout === 'text-first'
                ? (align === 'center' ? '8px auto 28px auto' : align === 'right' ? '8px 0 28px auto' : '8px 0 28px 0')
                : (align === 'left' ? '0 0 32px 0' : align === 'right' ? '0 0 32px auto' : '0 auto 32px auto'),
            }
      }))
    : null;

  const bleedTop = bleed && heroImage ? spacingPx(section.spacing?.top) : undefined;

  return React.createElement(Section, { ...photoMarks(section, innerStyle, sectionBgStyle, preview), style: { ...sectionBgStyle, borderRadius: config.sectionBorderRadius, ...(hasBgImage ? { overflow: 'hidden' as const } : {}) } },
    bleedTop ? spacerDiv(bleedTop) : null,
    bleed ? heroImage : null,
    cellBox(innerStyle, { className: 'em-section' },
      layout === 'photo-first' ? heroImage : null,
      // Eyebrow label
      section.eyebrow
        ? renderEyebrow(section.eyebrow, eyebrowColor, config, preview, si, align)
        : null,
      // Main headline — 42px for cinematic impact
      section.heading
        ? React.createElement(Heading, {
            ...pv(preview, si, 'heading'),
            as: 'h1',
            style: {
              fontFamily: config.headingFontFamily,
              fontSize: '42px',
              fontWeight: config.headingWeight,
              letterSpacing: config.headingLetterSpacing,
              color: fg,
              margin: '0 0 16px 0',
              lineHeight: '1.15',
            }
          }, section.heading)
        : null,
      // Intro — large bold lead statement rendered below the headline
      section.intro
        ? React.createElement(Text, {
            ...pv(preview, si, 'intro'),
            style: {
              fontFamily: config.fontFamily,
              fontSize: '19px',
              fontWeight: '600',
              color: fg,
              lineHeight: '1.6',
              margin: '0 0 14px 0',
            }
          }, section.intro)
        : null,
      // Subheading
      section.subheading
        ? React.createElement(Text, {
            ...pv(preview, si, 'subheading'),
            style: {
              fontFamily: config.fontFamily,
              fontSize: '17px',
              color: subColor,
              margin: '0 0 28px 0',
              lineHeight: '1.65',
            }
          }, section.subheading)
        : null,
      layout === 'text-first' ? heroImage : null,
      // Primary CTA button
      section.buttonText
        ? React.createElement(Button, {
            href: section.buttonUrl || '#',
            className: 'em-btn',
            style: {
              display: 'inline-block',
              marginTop: '4px',
              padding: config.buttonPadding,
              backgroundColor: btnBg,
              color: btnFg,
              fontFamily: config.fontFamily,
              fontWeight: '700',
              fontSize: '16px',
              borderRadius: config.buttonBorderRadius,
              textDecoration: 'none',
              boxShadow: btnShadow,
            }
          }, section.buttonText)
        : null,
      // Optional secondary text link below the primary button
      section.secondaryButtonText
        ? React.createElement(Text, {
            style: { margin: '16px 0 0 0', textAlign: config.heroAlign }
          },
            React.createElement(Link, {
              href: section.secondaryButtonUrl || '#',
              style: {
                fontFamily: config.fontFamily,
                fontSize: '14px',
                color: linkColor,
                textDecoration: 'underline',
                fontWeight: '600',
              }
            }, section.secondaryButtonText)
          )
        : null
    ) // end inner div
  );
}

function renderContent(section: EmailSection, config: StyleConfig, primaryColor: string, si = 0, preview = false): React.ReactElement {
  const fg  = section.textColor || config.bodyColor;
  const accent = section.buttonColor || primaryColor;
  // Split text on double-newline to create multiple paragraphs
  const paragraphs = (section.text || '').split(/\n\n+/).filter(Boolean);
  return React.createElement(Section, {
    className: 'em-section',
    style: { padding: config.sectionPadding, ...config.sectionBorderStyle, ...bgFillStyle(section, config.sectionBorderRadius) }
  },
    // Optional eyebrow label — small uppercase coloured category tag above heading
    section.eyebrow
      ? renderEyebrow(section.eyebrow, accent, config, preview, si)
      : null,
    section.heading
      ? React.createElement(Heading, {
          ...pv(preview, si, 'heading'),
          as: 'h2',
          style: {
            fontFamily: config.headingFontFamily,
            fontSize: '24px',
            fontWeight: config.headingWeight,
            letterSpacing: config.headingLetterSpacing,
            color: fg,
            margin: '0 0 12px 0',
          }
        }, section.heading)
      : null,
    // Optional intro line — rendered larger, slightly bolder
    section.intro
      ? React.createElement(Text, {
          ...pv(preview, si, 'intro'),
          style: {
            fontFamily: config.fontFamily,
            fontSize: '19px',
            fontWeight: '600',
            color: fg,
            lineHeight: '1.6',
            margin: '0 0 16px 0',
          }
        }, section.intro)
      : null,
    // Multi-paragraph body text
    ...paragraphs.map((para, i) =>
      React.createElement(Text, {
        ...pv(preview, si, 'text', i),
        key: i,
        style: {
          fontFamily: config.fontFamily,
          fontSize: '16px',
          color: fg,
          lineHeight: '1.75',
          margin: i < paragraphs.length - 1 ? '0 0 14px 0' : '0',
        }
      }, para)
    ),
    section.buttonText
      ? React.createElement(Button, {
          href: section.buttonUrl || '#',
          className: 'em-btn',
          style: {
            display: 'inline-block',
            marginTop: '20px',
            padding: config.buttonPadding,
            backgroundColor: accent,
            color: cardTextColor(accent),
            fontFamily: config.fontFamily,
            fontWeight: '700',
            fontSize: '16px',
            borderRadius: config.buttonBorderRadius,
            textDecoration: 'none',
            boxShadow: config.buttonShadow,
          }
        }, section.buttonText)
      : null
  );
}

function renderTestimonial(section: EmailSection, config: StyleConfig, primaryColor: string, secondaryColor: string, si = 0, preview = false): React.ReactElement {
  const fg  = section.textColor   || config.bodyColor;
  const btn = section.buttonColor || primaryColor;
  const avatar = sizeIn(section.avatarSize, 56, 24, 120);
  const avatarRadius = section.avatarShape === 'square' ? '0' : '50%';
  const quoted = (q: string) => (section.quoteMarks === false ? q : `\u201C${q}\u201D`);
  // Side-by-side layout: circular avatar on the left, quote + author on the right
  if (section.authorImage) {
    return React.createElement(Section, { className: 'em-section', style: { padding: config.sectionPadding, ...bgFillStyle(section, config.sectionBorderRadius) } },
      section.eyebrow ? renderEyebrow(section.eyebrow, btn, config, preview, si) : null,
      cellBox({ ...config.cardStyle }, {},
        fixedRow(
          React.createElement(Column, { style: { width: `${avatar + 20}px`, verticalAlign: 'top' } },
            React.createElement(Img, {
              src: section.authorImage,
              alt: section.author || '',
              width: String(avatar),
              height: String(avatar),
              style: { borderRadius: avatarRadius, display: 'block', width: `${avatar}px`, height: `${avatar}px` }
            })
          ),
          React.createElement(Column, { style: { verticalAlign: 'middle' } },
            section.quote
              ? React.createElement(Text, {
                  ...pv(preview, si, 'quote'),
                  style: {
                    fontFamily: config.fontFamily,
                    fontSize: '16px',
                    fontStyle: 'italic',
                    color: fg,
                    lineHeight: '1.65',
                    margin: '0 0 10px 0',
                  }
                }, quoted(section.quote))
              : null,
            section.author
              ? React.createElement(Text, {
                  ...pv(preview, si, 'author'),
                  style: {
                    fontFamily: config.fontFamily,
                    fontSize: '13px',
                    fontWeight: '700',
                    color: btn,
                    margin: '0 0 2px 0',
                  }
                }, section.author)
              : null,
            section.authorTitle
              ? React.createElement(Text, {
                  ...pv(preview, si, 'authorTitle'),
                  style: {
                    fontFamily: config.fontFamily,
                    fontSize: '12px',
                    color: fg + '88',
                    margin: '0',
                  }
                }, section.authorTitle)
              : null
          )
        )
      )
    );
  }

  // Centered card layout (no avatar)
  return React.createElement(Section, {
    className: 'em-section',
    style: { padding: config.sectionPadding, ...bgFillStyle(section, config.sectionBorderRadius) }
  },
    section.eyebrow
      ? React.createElement('div', { style: { textAlign: 'center' as const } }, renderEyebrow(section.eyebrow, btn, config, preview, si, 'center'))
      : null,
    cellBox({
        ...config.cardStyle,
        textAlign: 'center' as const,
        borderTop: `4px solid ${btn}`,
      }, {},
      // Large decorative opening quotation mark
      section.quoteMarks === false ? null : React.createElement(Text, {
        style: {
          fontFamily: 'Georgia, serif',
          fontSize: '80px',
          color: btn,
          lineHeight: '0.6',
          margin: '0 0 20px 0',
          opacity: 0.35,
        }
      }, '\u201C'),
      section.quote
        ? React.createElement(Text, {
            ...pv(preview, si, 'quote'),
            style: {
              fontFamily: config.fontFamily,
              fontSize: '18px',
              fontStyle: 'italic',
              color: fg,
              lineHeight: '1.6',
              margin: '0 0 16px 0',
            }
          }, section.quote)
        : null,
      section.author
        ? React.createElement(Text, {
            ...pv(preview, si, 'author'),
            style: {
              fontFamily: config.fontFamily,
              fontSize: '14px',
              fontWeight: '700',
              color: btn,
              margin: '0 0 4px 0',
            }
          }, section.author)
        : null,
      section.authorTitle
        ? React.createElement(Text, {
            ...pv(preview, si, 'authorTitle'),
            style: {
              fontFamily: config.fontFamily,
              fontSize: '12px',
              color: fg + '88',
              margin: '0',
            }
          }, section.authorTitle)
        : null
    )
  );
}

function renderFeatureList(section: EmailSection, config: StyleConfig, primaryColor: string, si = 0, preview = false): React.ReactElement {
  const fg  = section.textColor   || config.bodyColor;
  const btn = section.buttonColor || primaryColor;
  // Card text must contrast the card's own background, not the section override
  const cFg = cardTextColor(config.cardStyle.backgroundColor as string | undefined);
  const cFgMuted = cFg + '99';
  const features = section.features || [];
  const isGrid = section.layout === 'grid';
  const isNumbered = !!section.numbered;

  const eyebrowEl = section.eyebrow
    ? React.createElement('div', { style: { textAlign: (isGrid ? 'center' : 'left') as any } },
        renderEyebrow(section.eyebrow, btn, config, preview, si, isGrid ? 'center' : 'left')
      )
    : null;

  const headingEl = section.heading
    ? React.createElement(Heading, {
        ...pv(preview, si, 'heading'),
        as: 'h2',
        style: {
          fontFamily: config.headingFontFamily,
          fontSize: '24px',
          fontWeight: config.headingWeight,
          color: fg,
          margin: '0 0 20px 0',
          textAlign: (isGrid ? 'center' : 'left') as any,
        }
      }, section.heading)
    : null;

  // 2-column centered card grid variant
  if (isGrid) {
    const pairs: typeof features[] = [];
    for (let i = 0; i < features.length; i += 2) pairs.push(features.slice(i, i + 2));
    return React.createElement(Section, { className: 'em-section', style: { padding: config.sectionPadding, ...bgFillStyle(section, config.sectionBorderRadius) } },
      eyebrowEl,
      headingEl,
      ...pairs.map((pair, rowIdx) =>
        React.createElement(Section, { key: rowIdx, style: { marginBottom: '16px' } },
          fixedRow(
            // An odd card out on the last row keeps a card's width and sits centred, instead of stretching across
            // the whole row and looking twice the size of the cards above it.
            ...(pair.length === 1 && features.length > 1 ? [React.createElement(Column, { key: 'l', className: 'em-col', style: { width: '25%' } })] : []),
            ...pair.map((feature, i) =>
            React.createElement(Column, {
              key: i,
              className: 'em-col',
              style: { verticalAlign: 'top', padding: '0 8px', width: pair.length === 1 && features.length > 1 ? '50%' : `${100 / pair.length}%` }
            },
              cellBox({ ...config.cardStyle, textAlign: 'center' as const }, {},
                React.createElement('div', { style: { margin: '0 0 10px 0' } },
                  renderIconChip(feature.iconName, feature.icon, btn, config, 32)
                ),
                React.createElement(Text, {
                  style: {
                    fontFamily: config.fontFamily,
                    fontSize: '15px',
                    fontWeight: '700',
                    color: cFg,
                    margin: '0 0 6px 0',
                  }
                }, feature.title),
                React.createElement(Text, {
                  style: {
                    fontFamily: config.fontFamily,
                    fontSize: '13px',
                    color: cFgMuted,
                    lineHeight: '1.5',
                    margin: '0',
                  }
                }, feature.description)
              )
            )
            ),
            ...(pair.length === 1 && features.length > 1 ? [React.createElement(Column, { key: 'r', className: 'em-col', style: { width: '25%' } })] : []),
          )
        )
      )
    );
  }

  // Default vertical list (numbered badges or icon bullets). The marker column is as wide as the marker plus a
  // gap: the icon chip is 48px wide, so the old 40px column pushed it over the feature's title.
  const markerCol = isNumbered ? 44 : 64;
  return React.createElement(Section, { className: 'em-section', style: { padding: config.sectionPadding, ...bgFillStyle(section, config.sectionBorderRadius) } },
    eyebrowEl,
    headingEl,
    ...features.map((feature, i) =>
      React.createElement(Section, { key: i, style: {
        marginBottom: i < features.length - 1 ? '16px' : '0',
        paddingBottom: i < features.length - 1 ? '16px' : '0',
        borderBottom: i < features.length - 1
          ? `${config.hrStyle.borderWidth ?? '1px'} ${config.hrStyle.borderStyle ?? 'solid'} ${config.hrStyle.borderColor ?? '#eeeeee'}`
          : 'none',
        display: 'table', width: '100%',
      } },
        fixedRow(
          React.createElement(Column, { style: { width: `${markerCol}px`, verticalAlign: 'top' } },
            isNumbered
              ? cellBox({
                    [BOX_KEY]: 'numberBadge',
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    backgroundColor: btn,
                    color: '#ffffff',
                    fontFamily: config.fontFamily,
                    fontSize: '13px',
                    fontWeight: '700',
                    lineHeight: '28px',
                    textAlign: 'center' as const,
                  } as React.CSSProperties, { fit: true }, String(i + 1))
              : React.createElement('div', { style: { margin: '0' } },
                  renderIconChip(feature.iconName, feature.icon, btn, config, 24)
                )
          ),
          React.createElement(Column, { style: { verticalAlign: 'top' } },
            React.createElement(Text, {
              style: {
                fontFamily: config.fontFamily,
                fontSize: '15px',
                fontWeight: '700',
                color: fg,
                margin: '0 0 4px 0',
              }
            }, feature.title),
            React.createElement(Text, {
              style: {
                fontFamily: config.fontFamily,
                fontSize: '14px',
                color: fg + '99',
                margin: '0',
                lineHeight: '1.5',
              }
            }, feature.description)
          )
        )
      )
    )
  );
}

function renderPricingTable(section: EmailSection, config: StyleConfig, primaryColor: string, si = 0, preview = false): React.ReactElement {
  const fg  = section.textColor   || config.bodyColor;
  const btn = section.buttonColor || primaryColor;
  const plans = section.plans || [];
  const marker = section.featureMarker ?? '\u2713';
  return React.createElement(Section, {
    className: 'em-section',
    style: { padding: config.sectionPadding, ...bgFillStyle(section, config.sectionBorderRadius) }
  },
    section.heading
      ? React.createElement(Heading, {
          ...pv(preview, si, 'heading'),
          as: 'h2',
          style: {
            fontFamily: config.headingFontFamily,
            fontSize: '24px',
            fontWeight: config.headingWeight,
            color: fg,
            margin: '0 0 20px 0',
            textAlign: 'center',
          }
        }, section.heading)
      : null,
    fixedRow(
      ...plans.map((plan, i) =>
        React.createElement(Column, {
          key: i,
          className: 'em-col',
          style: {
            padding: '16px',
            textAlign: 'center' as const,
            width: `${100 / plans.length}%`,
            ...(plan.highlighted ? {
              [BOX_KEY]: 'plan',
              backgroundColor: btn,
              color: '#fff',
              borderRadius: config.borderRadius,
            } : config.cardStyle)
          }
        },
          plan.highlighted
            // A table cell, so Outlook keeps the pill's padding and tint.
            ? cellBox({ backgroundColor: 'rgba(255,255,255,0.2)', padding: '3px 10px', borderRadius: '20px', margin: '0 0 10px 0' }, { fit: true, align: 'center' },
                React.createElement(Text, {
                  style: {
                    fontFamily: config.fontFamily,
                    fontSize: '10px',
                    fontWeight: '800',
                    textTransform: 'uppercase' as const,
                    letterSpacing: '0.08em',
                    color: '#ffffff',
                    margin: '0',
                  }
                }, section.recommendedLabel ?? 'Recommended'))
            : null,
          React.createElement(Text, {
            style: {
              fontFamily: config.fontFamily,
              fontSize: '14px',
              fontWeight: '700',
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              color: plan.highlighted ? '#fff' : fg + '88',
              margin: '0 0 8px 0',
            }
          }, plan.name),
          React.createElement(Text, {
            style: {
              fontFamily: config.fontFamily,
              fontSize: '36px',
              fontWeight: '900',
              color: plan.highlighted ? '#fff' : fg,
              margin: '0 0 4px 0',
              lineHeight: '1',
            }
          }, plan.price),
          plan.period
            ? React.createElement(Text, {
                style: {
                  fontFamily: config.fontFamily,
                  fontSize: '12px',
                  color: plan.highlighted ? '#ffffffcc' : fg + '88',
                  margin: '0 0 16px 0',
                }
              }, plan.period)
            : null,
          React.createElement(Hr, { style: { borderColor: plan.highlighted ? '#ffffff44' : '#e0e0e0', margin: '12px 0' } }),
          ...(plan.features || []).map((feat, j) =>
            React.createElement(Text, {
              key: j,
              style: {
                fontFamily: config.fontFamily,
                fontSize: '13px',
                color: plan.highlighted ? '#ffffffdd' : fg,
                margin: '4px 0',
              }
            }, marker ? `${marker} ${feat}` : feat)
          ),
          plan.buttonText
            ? React.createElement(Button, {
                href: plan.buttonUrl || '#',
                className: 'em-btn',
                style: {
                  display: 'block',
                  marginTop: '16px',
                  padding: config.buttonPadding,
                  backgroundColor: plan.highlighted ? '#fff' : btn,
                  color: plan.highlighted ? btn : '#fff',
                  fontFamily: config.fontFamily,
                  fontWeight: '700',
                  fontSize: '14px',
                  borderRadius: config.buttonBorderRadius,
                  textDecoration: 'none',
                  boxShadow: config.buttonShadow,
                }
              }, plan.buttonText)
            : null
        )
      )
    )
  );
}

/**
 * A single shared font-size for every stat value in a row, sized down for
 * narrower columns (more stats) and for longer values (the longest one in
 * the row sets the size for all of them, so numbers in the same row stay
 * visually consistent instead of each rendering at its own size). Needed
 * because fixedRow() now holds every column to a strict equal width — a
 * fixed 42px value like "48hrs" or "4.9/5" no longer has room to grow its
 * cell and instead overflowed into the neighboring stat's column.
 */
function statValueFontSize(stats: Array<{ value?: string }>): number {
  const count = stats.length || 1;
  const base = count <= 2 ? 42 : count === 3 ? 38 : 30;
  const maxLen = Math.max(1, ...stats.map(s => (s.value || '').length));
  const shrink = Math.max(0, maxLen - 3) * (count >= 4 ? 3 : 2.5);
  return Math.max(20, Math.round(base - shrink));
}

function renderStats(section: EmailSection, config: StyleConfig, primaryColor: string, si = 0, preview = false): React.ReactElement {
  const fg  = section.textColor   || config.bodyColor;
  const btn = section.buttonColor || primaryColor;
  const cFg = cardTextColor(config.cardStyle.backgroundColor as string | undefined);
  const stats = section.stats || [];
  const valueFontSize = statValueFontSize(stats);
  return React.createElement(Section, {
    className: 'em-section',
    style: { padding: config.sectionPadding, ...bgFillStyle(section, config.sectionBorderRadius) }
  },
    section.heading
      ? React.createElement(Heading, {
          ...pv(preview, si, 'heading'),
          as: 'h2',
          style: {
            fontFamily: config.headingFontFamily,
            fontSize: '24px',
            fontWeight: config.headingWeight,
            color: fg,
            margin: '0 0 24px 0',
            textAlign: 'center',
          }
        }, section.heading)
      : null,
    fixedRow(
      ...stats.map((stat, i) =>
        React.createElement(Column, {
          key: i,
          className: 'em-col',
          // Explicit even width — without it, table columns size to their own
          // content, so a stat with a longer value ("10,000+") claims more
          // width than a shorter one ("99%") and the row reads as lopsided
          // instead of an evenly-spaced grid. Horizontal-only gutter matches
          // renderColumns/renderFeatureList so the card itself (not this
          // wrapper) owns its own padding via config.cardStyle below.
          style: { verticalAlign: 'top', padding: '0 8px', width: `${100 / stats.length}%` }
        },
          // Full per-style card treatment (background/border/radius/shadow)
          // instead of a hardcoded top border — keeps stats visually
          // consistent with feature-list/columns cards across every design
          // style, including ones whose cardStyle already has its own full
          // border + shadow (brutalist, cyberpunk, retro, bauhaus), which a
          // single-side color override used to clash with.
          cellBox({ ...config.cardStyle, textAlign: 'center' as const }, {},
            // Short centered accent bar reads as an intentional design
            // element regardless of what border the card style itself uses,
            // where a full-width top border reads as diagonal/mismatched.
            React.createElement('div', {
              style: {
                width: '32px',
                height: '3px',
                borderRadius: '2px',
                backgroundColor: btn,
                margin: '0 auto 14px auto',
              }
            }),
            (stat.icon || stat.iconName)
              ? React.createElement('div', { style: { margin: '0 0 10px 0' } },
                  renderIconChip(stat.iconName, stat.icon, btn, config, 28)
                )
              : null,
            React.createElement(Text, {
              className: 'em-stat-value',
              style: {
                fontFamily: config.fontFamily,
                fontSize: `${valueFontSize}px`,
                fontWeight: '800',
                color: btn,
                margin: '0 0 6px 0',
                lineHeight: '1.15',
                letterSpacing: '-0.02em',
                // Safety net for an unexpectedly long value the size formula
                // didn't fully account for — wraps to a second line instead
                // of overflowing the fixed-width card into its neighbor.
                overflowWrap: 'break-word' as const,
                wordBreak: 'break-word' as const,
              }
            }, stat.value),
            React.createElement(Text, {
              style: {
                fontFamily: config.fontFamily,
                fontSize: '12px',
                fontWeight: '600',
                color: cFg + '99',
                margin: '0',
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                lineHeight: '1.4',
              }
            }, stat.label)
          )
        )
      )
    )
  );
}

function renderGallery(section: EmailSection, config: StyleConfig, si = 0, preview = false): React.ReactElement {
  const fg = section.textColor || config.bodyColor;
  const images = section.images || [];
  // 2 per row for exactly 4 images (2×2 grid), otherwise 3 per row
  const perRow = images.length === 4 ? 2 : Math.min(images.length, 3);
  const rows: typeof images[] = [];
  for (let i = 0; i < images.length; i += perRow) rows.push(images.slice(i, i + perRow));
  // Each cell gets an explicit width (a width attribute in px for Outlook, a percentage for everything else) and
  // each image the pixel width it is shown at. Without them every cell was read as the full row's width, images
  // kept width="280", and Outlook (which sizes images by that attribute) drew two of them wider than the block.
  const perRowCells = Math.max(1, perRow);
  const gap = Math.min(40, Math.max(0, Math.round(section.imageGap != null ? Number(section.imageGap) || 0 : 8)));
  const rowWidth = Math.max(0, contentWidth(config) - sidePadding(config.sectionPadding));
  const cellWidth = Math.floor(rowWidth / perRowCells);
  const imgWidth = Math.max(1, cellWidth - gap);
  const cellPct = `${Math.floor((10000 / perRowCells)) / 100}%`;

  return React.createElement(Section, {
    className: 'em-section',
    style: { padding: config.sectionPadding, ...bgFillStyle(section, config.sectionBorderRadius) }
  },
    section.heading
      ? React.createElement(Heading, {
          ...pv(preview, si, 'heading'),
          as: 'h2',
          style: {
            fontFamily: config.headingFontFamily,
            fontSize: '24px',
            fontWeight: config.headingWeight,
            color: fg,
            margin: '0 0 16px 0',
          }
        }, section.heading)
      : null,
    ...rows.map((rowImages, rowIdx) =>
      React.createElement(Section, { key: rowIdx, style: { marginBottom: rowIdx < rows.length - 1 ? '8px' : '0' } },
        fixedRow(
          ...rowImages.map((img, i) =>
            React.createElement(Column, {
            key: i,
            className: 'em-col',
            width: String(cellWidth),
            style: { width: cellPct, padding: `${gap / 2}px`, verticalAlign: 'top' }
          },
            linkImage(img.linkUrl, React.createElement(Img, {
              src: img.url,
              alt: img.alt,
              width: String(imgWidth),
              style: { width: '100%', maxWidth: `${imgWidth}px`, borderRadius: config.borderRadius, display: 'block' }
            })),
            section.showImageAlt === false ? null : React.createElement(Text, {
              style: {
                fontFamily: config.fontFamily,
                fontSize: '12px',
                fontWeight: '600',
                color: fg,
                textAlign: 'center' as const,
                margin: '6px 0 0 0',
              }
            }, img.alt),
            img.caption
              ? React.createElement(Text, {
                  style: {
                    fontFamily: config.fontFamily,
                    fontSize: '11px',
                    color: fg + '88',
                    textAlign: 'center' as const,
                    margin: '2px 0 0 0',
                  }
                }, img.caption)
              : null
          )
          )
        )
      )
    )
  );
}

/**
 * Full-bleed, edge-to-edge photo section — deliberately the visual opposite of
 * renderGallery: no per-image padding/caption cards, no column width cap, and
 * no extra horizontal section padding, so the image(s) fill the same width as
 * the container itself instead of sitting in a padded thumbnail grid. Expects
 * exactly 1, 2, or 4 images (see SECTION TYPES in claude.ts); other counts are
 * handled gracefully (extra images fall into an uneven final row) rather than
 * crashing, in case the model doesn't comply exactly.
 */
function renderImageBlock(section: EmailSection, config: StyleConfig, si = 0, preview = false): React.ReactElement {
  const images = section.images || [];
  const fg = section.textColor || config.bodyColor;
  // Reuse this style's characteristic vertical rhythm, but drop the extra
  // horizontal section padding so the image(s) reach the container's own edge.
  const verticalPadding = config.sectionPadding.split(' ')[0] || '40px';

  const caption = section.subheading
    ? React.createElement(Text, {
        ...pv(preview, si, 'subheading'),
        style: {
          fontFamily: config.fontFamily,
          fontSize: '12px',
          color: fg + '99',
          textAlign: 'center' as const,
          margin: '10px 0 0 0',
        }
      }, section.subheading)
    : null;

  if (images.length <= 1) {
    const img = images[0];
    return React.createElement(Section, {
      className: 'em-section',
      style: { padding: spacedPadding(`${verticalPadding} 0`, section.spacing), ...bgFillStyle(section) }
    },
      img
        ? linkImage(img.linkUrl, React.createElement(Img, {
            src: img.url,
            alt: img.alt,
            width: '600',
            style: { width: '100%', display: 'block', borderRadius: config.borderRadius }
          }))
        : null,
      caption
    );
  }

  // 2 images = one side-by-side row; 4 images = two rows of two — both use a
  // 2-column grid with zero gutter so the photos touch, edge-to-edge.
  const cols = 2;
  const rows: typeof images[] = [];
  for (let i = 0; i < images.length; i += cols) rows.push(images.slice(i, i + cols));

  return React.createElement(Section, {
    className: 'em-section',
    style: { padding: spacedPadding(`${verticalPadding} 0`, section.spacing), ...bgFillStyle(section) }
  },
    ...rows.map((rowImages, rowIdx) =>
      React.createElement(Section, { key: rowIdx },
        fixedRow(
          ...rowImages.map((img, i) =>
            React.createElement(Column, {
              key: i,
              className: 'em-col',
              style: { width: `${100 / cols}%`, verticalAlign: 'top' as const, ...(section.imageGap ? { padding: `${sizeIn(section.imageGap, 0, 0, 40) / 2}px` } : {}) }
            },
              linkImage(img.linkUrl, React.createElement(Img, {
                src: img.url,
                alt: img.alt,
                width: '300',
                style: { width: '100%', display: 'block' }
              }))
            )
          )
        )
      )
    ),
    caption
  );
}

function renderAnnouncement(section: EmailSection, config: StyleConfig, primaryColor: string, si = 0, preview = false): React.ReactElement {
  const accent = section.buttonColor || primaryColor;
  const fg = section.textColor || config.bodyColor;
  return React.createElement(Section, {
    className: 'em-section',
    style: {
      padding: config.sectionPadding,
    }
  },
    cellBox({
        [BOX_KEY]: 'panel',
        ...(section.backgroundGradient ? gradientWithFallback(section.backgroundGradient, section.backgroundColor || '#ffffff') : { backgroundColor: section.backgroundColor || (accent + '15') }),
        border: `2px solid ${accent}`,
        borderRadius: config.sectionBorderRadius,
        padding: '24px',
        textAlign: (section.align ?? 'center') as 'left' | 'center' | 'right',
      }, {},
      section.eyebrow
        ? renderEyebrow(section.eyebrow, accent, config, preview, si, section.align ?? 'center')
        : null,
      section.heading
        ? React.createElement(Heading, {
            ...pv(preview, si, 'heading'),
            as: 'h2',
            style: {
              fontFamily: config.headingFontFamily,
              fontSize: '22px',
              fontWeight: config.headingWeight,
              color: accent,
              margin: '0 0 12px 0',
            }
          }, section.heading)
        : null,
      section.intro
        ? React.createElement(Text, {
            ...pv(preview, si, 'intro'),
            style: {
              fontFamily: config.fontFamily,
              fontSize: '17px',
              fontWeight: '600',
              color: fg,
              lineHeight: '1.6',
              margin: '0 0 10px 0',
            }
          }, section.intro)
        : null,
      section.text
        ? React.createElement(Text, {
            ...pv(preview, si, 'text'),
            style: {
              fontFamily: config.fontFamily,
              fontSize: '15px',
              color: fg,
              margin: '0 0 16px 0',
              lineHeight: '1.6',
            }
          }, section.text)
        : null,
      section.buttonText
        ? React.createElement(Button, {
            href: section.buttonUrl || '#',
            className: 'em-btn',
            style: {
              padding: config.buttonPadding,
              backgroundColor: accent,
              color: '#ffffff',
              fontFamily: config.fontFamily,
              fontWeight: '700',
              fontSize: '14px',
              borderRadius: config.buttonBorderRadius,
              textDecoration: 'none',
              boxShadow: config.buttonShadow,
            }
          }, section.buttonText)
        : null,
      section.secondaryButtonText
        ? React.createElement(Text, { style: { margin: '14px 0 0 0' } },
            React.createElement(Link, {
              href: section.secondaryButtonUrl || '#',
              style: {
                fontFamily: config.fontFamily,
                fontSize: '14px',
                color: accent,
                textDecoration: 'underline',
                fontWeight: '600',
              }
            }, section.secondaryButtonText)
          )
        : null
    )
  );
}

function renderCta(section: EmailSection, config: StyleConfig, primaryColor: string, palette: EmailColorPalette, si = 0, preview = false): React.ReactElement {
  const hasBgImage = !!section.backgroundImageUrl;
  // CTA defaults to brand primary background for maximum visual impact
  const sectionBgStyle: React.CSSProperties = hasBgImage
    ? {
        backgroundImage: `url(${section.backgroundImageUrl})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
        backgroundColor: section.backgroundColor || primaryColor,
      }
    : section.backgroundGradient
    ? gradientWithFallback(section.backgroundGradient, section.backgroundColor || primaryColor)
    : { backgroundColor: section.backgroundColor || primaryColor };

  // Contrast-checked against the actual primary bg (was a blind '#ffffff',
  // which reads invisible on a light/pastel primary) — palette.onPrimary
  // picks whichever of white/near-black actually clears contrast.
  const fg  = section.textColor || palette.onPrimary;
  const btn = section.buttonColor || palette.onPrimary;

  // Inner overlay + padding wrapper
  const innerStyle: React.CSSProperties = hasBgImage
    ? {
        background: section.backgroundImageOverlay ||
          `linear-gradient(to bottom, ${palette.primaryDark}40 0%, ${palette.accentDark}f0 100%)`,
        padding: config.sectionPadding,
        textAlign: (section.align ?? 'center') as 'left' | 'center' | 'right',
      }
    : {
        padding: config.sectionPadding,
        textAlign: (section.align ?? 'center') as 'left' | 'center' | 'right',
      };

  return React.createElement(Section, { ...photoMarks(section, innerStyle, sectionBgStyle, preview), style: { ...sectionBgStyle, borderRadius: config.sectionBorderRadius, ...(hasBgImage ? { overflow: 'hidden' as const } : {}) } },
    cellBox(innerStyle, { className: 'em-section' },
      section.eyebrow
        ? renderEyebrow(section.eyebrow, hasBgImage ? 'rgba(255,255,255,0.75)' : btn, config, preview, si, section.align ?? 'center')
        : null,
      section.heading
        ? React.createElement(Heading, {
            ...pv(preview, si, 'heading'),
            as: 'h2',
            style: {
              fontFamily: config.headingFontFamily,
              fontSize: '26px',
              fontWeight: config.headingWeight,
              letterSpacing: config.headingLetterSpacing,
              color: fg,
              margin: '0 0 12px 0',
            }
          }, section.heading)
        : null,
      section.intro
        ? React.createElement(Text, {
            ...pv(preview, si, 'intro'),
            style: {
              fontFamily: config.fontFamily,
              fontSize: '18px',
              fontWeight: '600',
              color: fg,
              lineHeight: '1.6',
              margin: '0 0 12px 0',
            }
          }, section.intro)
        : null,
      section.text
        ? React.createElement(Text, {
            ...pv(preview, si, 'text'),
            style: {
              fontFamily: config.fontFamily,
              fontSize: '16px',
              color: hasBgImage ? 'rgba(255,255,255,0.85)' : fg + '99',
              margin: '0 0 24px 0',
              lineHeight: '1.6',
            }
          }, section.text)
        : null,
      section.buttonText
        ? React.createElement(Button, {
            href: section.buttonUrl || '#',
            className: 'em-btn',
            style: {
              padding: config.buttonPadding,
              backgroundColor: btn,
              // Light pill bg (the common case) gets brand-colored text for a
              // proper "inverted" CTA look; a dark pill (only when the brand's
              // own primary is very pale) falls back to white text on it.
              color: cardTextColor(btn) === '#1a1a1a' ? primaryColor : '#ffffff',
              fontFamily: config.fontFamily,
              fontWeight: '700',
              fontSize: '16px',
              borderRadius: config.buttonBorderRadius,
              textDecoration: 'none',
              boxShadow: config.buttonShadow,
            }
          }, section.buttonText)
        : null,
      // Optional secondary action link below the primary CTA button
      section.secondaryButtonText
        ? React.createElement(Text, { style: { margin: '14px 0 0 0' } },
            React.createElement(Link, {
              href: section.secondaryButtonUrl || '#',
              style: {
                fontFamily: config.fontFamily,
                fontSize: '14px',
                color: btn,
                textDecoration: 'underline',
                fontWeight: '600',
              }
            }, section.secondaryButtonText)
          )
        : null
    ) // end inner div
  );
}

function renderFooter(section: EmailSection, config: StyleConfig, secondaryColor: string, si = 0, preview = false): React.ReactElement {
  const fg  = section.textColor   || config.bodyColor;
  const btn = section.buttonColor || secondaryColor;
  // Footer text is small print, but it still has to be readable: at least 13px and 4.5:1 contrast.
  const bg = /^#[0-9a-f]{6}$/i.test(section.backgroundColor ?? '') ? section.backgroundColor! : config.bodyBg;
  const muted = mutedTextOn(fg, bg);
  const linkColor = (contrastRatio(btn, bg) ?? 0) >= 4.5 ? btn : muted;
  const footerLogo = fitLogo(section, config, 28, 120, contentWidth(config));
  return React.createElement(Section, {
    style: { padding: spacedPadding('24px 0 20px 0', section.spacing), textAlign: 'center' as const, ...bgFillStyle(section, config.sectionBorderRadius) }
  },
    React.createElement(Hr, { style: config.hrStyle }),
    section.logoUrl
      ? linkImage(section.logoLinkUrl, React.createElement(Img, {
          src: section.logoUrl,
          alt: section.logoAlt || '',
          height: String(footerLogo.height),
          className: logoClass(logoBackingColor(section, config)),
          style: { height: `${footerLogo.height}px`, maxWidth: `${footerLogo.maxWidth}px`, width: 'auto', margin: '0 auto 14px auto', display: 'block', opacity: '0.7', ...logoBackingStyle(logoBackingColor(section, config)) }
        }))
      : null,
    // Quick links (Shop · About · Help), as most brand footers carry: section.columns [{heading, buttonUrl}].
    section.columns?.some(c => c.heading)
      ? React.createElement(Text, {
          style: { fontFamily: config.fontFamily, fontSize: '13px', lineHeight: '1.6', margin: '0 0 14px 0', color: fg },
        },
          ...section.columns.filter(c => c.heading).flatMap((nav, i) => [
            i > 0 ? React.createElement('span', { key: `d${i}`, style: { color: muted, padding: '0 10px' } }, '\u00b7') : null,
            React.createElement(Link, {
              key: `l${i}`,
              href: nav.buttonUrl || '#',
              style: { fontFamily: config.fontFamily, fontSize: '13px', fontWeight: '600', color: fg, textDecoration: 'none' },
            }, nav.heading),
          ]),
        )
      : null,
    section.socialLinks?.length
      ? React.createElement('div', { style: { margin: '0 0 12px 0' } },
          socialIconRow(section.socialLinks, section.socialIconStyle, muted, sizeIn(section.socialIconSize, 18, 14, 48), config))
      : null,
    React.createElement(Text, {
      ...pv(preview, si, 'text'),
      style: {
        fontFamily: config.fontFamily,
        fontSize: '13px',
        color: muted,
        lineHeight: '1.6',
        margin: '0 0 8px 0',
      }
    }, section.text || ''),
    section.address
      ? React.createElement(Text, {
          ...pv(preview, si, 'address'),
          style: {
            fontFamily: config.fontFamily,
            fontSize: '13px',
            color: muted,
            lineHeight: '1.6',
            margin: '0 0 8px 0',
            whiteSpace: 'pre-line' as const,
          }
        }, section.address)
      : null,
    section.buttonText
      ? React.createElement(Link, {
          href: section.buttonUrl || '#',
          style: {
            fontFamily: config.fontFamily,
            fontSize: '13px',
            color: linkColor,
            textDecoration: 'underline',
          }
        }, section.buttonText)
      : null,
    section.secondaryButtonText
      ? React.createElement(Link, {
          href: section.secondaryButtonUrl || '#',
          style: {
            fontFamily: config.fontFamily,
            fontSize: '13px',
            color: linkColor,
            textDecoration: 'underline',
            marginLeft: section.buttonText ? '14px' : '0',
          }
        }, section.secondaryButtonText)
      : null,
    section.copyright
      ? React.createElement(Text, {
          ...pv(preview, si, 'copyright'),
          style: { fontFamily: config.fontFamily, fontSize: '13px', color: muted, lineHeight: '1.6', margin: '10px 0 0 0' },
        }, section.copyright)
      : null,
    React.createElement(Text, {
      style: {
        fontFamily: config.fontFamily,
        fontSize: '13px',
        color: muted,
        margin: section.copyright ? '4px 0 0 0' : '10px 0 0 0',
      }
    },
      // Manage preferences sits before unsubscribe: readers who only want fewer emails pick it instead of leaving.
      section.preferencesUrl
        ? React.createElement(Link, {
            href: section.preferencesUrl,
            style: { fontFamily: config.fontFamily, fontSize: '13px', color: muted, textDecoration: 'underline' },
          }, section.preferencesLinkText || 'Manage preferences')
        : null,
      section.preferencesUrl ? React.createElement('span', { style: { padding: '0 8px' } }, '\u00b7') : null,
      (section.unsubscribeText ?? 'Don\'t want these emails?') ? `${section.unsubscribeText ?? 'Don\'t want these emails?'} ` : null,
      React.createElement(Link, {
        href: section.unsubscribeUrl || '{{unsubscribe_url}}',
        style: {
          fontFamily: config.fontFamily,
          fontSize: '13px',
          color: muted,
          textDecoration: 'underline',
        }
      }, section.unsubscribeLinkText ?? 'Unsubscribe')
    )
  );
}

function renderHeader(section: EmailSection, config: StyleConfig, primaryColor: string, secondaryColor: string, si = 0, preview = false): React.ReactElement {
  const fg  = section.textColor   || primaryColor;    // brand name / logo fallback text
  const btn = section.buttonColor || secondaryColor;  // tagline + nav links
  const borderVal = `${config.hrStyle.borderWidth ?? '1px'} ${config.hrStyle.borderStyle ?? 'solid'} ${config.hrStyle.borderColor ?? '#e0e0e0'}`;
  // A header with its own colour (or its own outline) is a visible box, so its logo and tagline get side room
  // instead of sitting on the box's edges.
  const boxed = !!(section.backgroundColor || section.backgroundGradient || (section.border?.mode === 'custom' && section.border.outline));
  const side = boxed ? 20 : 0;
  const showTagline = !!section.tagline && !section.columns?.length;
  const inner = contentWidth(config) - side * 2;
  // With a tagline beside it the logo keeps to a bit over half the row, so the tagline always has room.
  const logo = fitLogo(section, config, 40, 160, showTagline ? inner * 0.55 : inner);
  return React.createElement(Section, {
    style: { padding: spacedPadding(`20px ${side}px`, section.spacing), borderBottom: borderVal, marginBottom: '8px', ...bgFillStyle(section, config.sectionBorderRadius) }
  },
    // Auto-width row: the logo's cell takes the logo's own width and the tagline wraps in the rest. With fixed
    // 50/50 cells a logo wider than its half ran over the tagline and out of the block.
    React.createElement(Row, null,
      React.createElement(Column, { style: { verticalAlign: 'middle' } },
        section.logoUrl
          ? linkImage(section.logoLinkUrl, React.createElement(Img, {
              src: section.logoUrl,
              alt: section.logoAlt || 'Logo',
              height: String(logo.height),
              className: logoClass(logoBackingColor(section, config)),
              style: { height: `${logo.height}px`, maxWidth: `${logo.maxWidth}px`, width: 'auto', display: 'block', ...logoBackingStyle(logoBackingColor(section, config)) }
            }))
          : React.createElement(Text, {
              style: {
                fontFamily: config.fontFamily,
                fontSize: '20px',
                fontWeight: config.headingWeight,
                color: fg,
                margin: '0',
                overflowWrap: 'break-word' as const,
                wordBreak: 'break-word' as const,
              }
            }, section.logoAlt || 'Brand')
      ),
      showTagline
        ? React.createElement(Column, { style: { verticalAlign: 'middle', textAlign: 'right' as const, paddingLeft: '16px' } },
            React.createElement(Text, {
              ...pv(preview, si, 'tagline'),
              style: {
                fontFamily: config.fontFamily,
                fontSize: '12px',
                color: btn,
                margin: '0',
                textTransform: 'uppercase' as const,
                letterSpacing: '0.08em',
                fontWeight: '600',
                overflowWrap: 'break-word' as const,
                wordBreak: 'break-word' as const,
              }
            }, section.tagline)
          )
        : null
    ),
    // Optional nav links row — supply section.columns: [{heading:'About', buttonUrl:'/about'}, ...]
    section.columns?.length
      ? fixedRow(
          React.createElement(Column, { style: { textAlign: 'center' as const, paddingTop: '12px' } },
            ...(section.columns).map((nav, i) =>
              React.createElement(Link, {
                key: i,
                href: nav.buttonUrl || '#',
                style: {
                  fontFamily: config.fontFamily,
                  fontSize: '12px',
                  fontWeight: '600',
                  color: btn,
                  textDecoration: 'none',
                  margin: '0 10px',
                  textTransform: 'uppercase' as const,
                  letterSpacing: '0.06em',
                  display: 'inline-block',
                }
              }, nav.heading || '')
            )
          )
        )
      : null
  );
}

function renderImageText(section: EmailSection, config: StyleConfig, primaryColor: string, si = 0, preview = false): React.ReactElement {
  const fg  = section.textColor   || config.bodyColor;
  const btn = section.buttonColor || primaryColor;
  const isLeft = section.imagePosition !== 'right';
  const hasImage = !!section.imageUrl;
  const imagePct = sizeIn(section.imageWidthPercent, 45, 20, 80);

  const imageCol = hasImage ? React.createElement(Column, {
    className: 'em-col',
    style: {
      width: `${imagePct}%`,
      verticalAlign: 'middle' as const,
      paddingRight: isLeft ? '20px' : '0',
      paddingLeft: isLeft ? '0' : '20px',
    }
  },
    linkImage(section.imageLinkUrl, React.createElement(Img, {
      src: section.imageUrl!,
      alt: section.imageAlt || '',
      width: '520',
      style: { width: '100%', borderRadius: config.borderRadius, display: 'block' }
    }))
  ) : null;

  const textCol = React.createElement(Column, {
    className: 'em-col',
    style: { width: hasImage ? `${100 - imagePct}%` : '100%', verticalAlign: 'middle' as const }
  },
    section.heading
      ? React.createElement(Heading, {
          ...pv(preview, si, 'heading'),
          as: 'h2',
          style: {
            fontFamily: config.headingFontFamily,
            fontSize: '22px',
            fontWeight: config.headingWeight,
            letterSpacing: config.headingLetterSpacing,
            color: fg,
            margin: '0 0 12px 0',
          }
        }, section.heading)
      : null,
    section.text
      ? React.createElement(Text, {
          ...pv(preview, si, 'text'),
          style: {
            fontFamily: config.fontFamily,
            fontSize: '15px',
            color: fg,
            lineHeight: '1.7',
            margin: '0 0 16px 0',
          }
        }, section.text)
      : null,
    section.buttonText
      ? React.createElement(Button, {
          href: section.buttonUrl || '#',
          className: 'em-btn',
          style: {
            padding: config.buttonPadding,
            backgroundColor: btn,
            color: '#ffffff',
            fontFamily: config.fontFamily,
            fontWeight: '700',
            fontSize: '14px',
            borderRadius: config.buttonBorderRadius,
            textDecoration: 'none',
            boxShadow: config.buttonShadow,
          }
        }, section.buttonText)
      : null,
    // Article-style author byline below text/button
    section.author
      ? React.createElement(Text, {
          style: {
            fontFamily: config.fontFamily,
            fontSize: '12px',
            color: fg + '77',
            margin: '12px 0 0 0',
            lineHeight: '1.4',
          }
        }, section.authorTitle
          ? `${section.author} \u00B7 ${section.authorTitle}`
          : section.author)
      : null
  );

  return React.createElement(Section, {
    className: 'em-section',
    style: { padding: config.sectionPadding, ...bgFillStyle(section, config.sectionBorderRadius) }
  },
    hasImage
      ? fixedRow(
          ...(isLeft ? [imageCol, textCol] : [textCol, imageCol])
        )
      : textCol
  );
}

function renderCoupon(section: EmailSection, config: StyleConfig, primaryColor: string, si = 0, preview = false): React.ReactElement {
  const fg  = section.textColor   || config.bodyColor;
  const btn = section.buttonColor || primaryColor;
  return React.createElement(Section, {
    className: 'em-section',
    style: { padding: config.sectionPadding, ...bgFillStyle(section) }
  },
    cellBox({
        [BOX_KEY]: 'panel',
        border: `2px dashed ${btn}`,
        borderRadius: config.borderRadius,
        padding: '32px 24px',
        textAlign: 'center' as const,
        backgroundColor: btn + '0d',
      }, {},
      section.heading
        ? React.createElement(Text, {
            ...pv(preview, si, 'heading'),
            style: {
              fontFamily: config.fontFamily,
              fontSize: '13px',
              fontWeight: '700',
              textTransform: 'uppercase' as const,
              letterSpacing: '0.1em',
              color: fg + '88',
              margin: '0 0 16px 0',
            }
          }, section.heading)
        : null,
      section.code
        ? React.createElement(Text, {
            ...pv(preview, si, 'code'),
            style: {
              fontFamily: "'Courier New', 'Courier', monospace",
              fontSize: '30px',
              fontWeight: '900',
              letterSpacing: '0.15em',
              color: btn,
              margin: '0 0 8px 0',
              padding: '10px 24px',
              border: `2px solid ${btn}`,
              borderRadius: config.borderRadius,
              display: 'inline-block',
            }
          }, section.code)
        : null,
      section.text
        ? React.createElement(Text, {
            ...pv(preview, si, 'text'),
            style: {
              fontFamily: config.fontFamily,
              fontSize: '15px',
              color: fg,
              margin: '12px 0 8px 0',
              lineHeight: '1.5',
            }
          }, section.text)
        : null,
      section.expiryText
        ? React.createElement(Text, {
            ...pv(preview, si, 'expiryText'),
            style: {
              fontFamily: config.fontFamily,
              fontSize: '12px',
              color: fg + '88',
              margin: '0',
            }
          }, section.expiryText)
        : null,
      section.buttonText
        ? React.createElement(Button, {
            href: section.buttonUrl || '#',
            className: 'em-btn',
            style: {
              display: 'inline-block',
              marginTop: '16px',
              padding: config.buttonPadding,
              backgroundColor: btn,
              color: cardTextColor(btn),
              fontFamily: config.fontFamily,
              fontWeight: '700',
              fontSize: '14px',
              borderRadius: config.buttonBorderRadius,
              textDecoration: 'none',
              boxShadow: config.buttonShadow,
            }
          }, section.buttonText)
        : null
    )
  );
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SOCIAL_ICON_BASE = `${SUPABASE_URL}/storage/v1/object/public/email-images/social`;

const SOCIAL_ICON_MAP: Record<string, string> = {
  twitter:   `${SOCIAL_ICON_BASE}/twitter.png`,
  x:         `${SOCIAL_ICON_BASE}/twitter.png`,
  instagram: `${SOCIAL_ICON_BASE}/instagram.png`,
  facebook:  `${SOCIAL_ICON_BASE}/facebook.png`,
  linkedin:  `${SOCIAL_ICON_BASE}/linkedin.png`,
  tiktok:    `${SOCIAL_ICON_BASE}/tiktok.png`,
  youtube:   `${SOCIAL_ICON_BASE}/youtube.png`,
};

/** Phosphor's line glyph for each platform, so social icons can sit quietly in the text colour. */
const SOCIAL_GLYPHS: Record<string, string> = {
  twitter: 'x-logo', x: 'x-logo', instagram: 'instagram-logo', facebook: 'facebook-logo', linkedin: 'linkedin-logo',
  tiktok: 'tiktok-logo', youtube: 'youtube-logo', pinterest: 'pinterest-logo', threads: 'threads-logo',
  spotify: 'spotify-logo', whatsapp: 'whatsapp-logo', discord: 'discord-logo', github: 'github-logo',
  dribbble: 'dribbble-logo', behance: 'behance-logo', medium: 'medium-logo', snapchat: 'snapchat-logo',
  telegram: 'telegram-logo', twitch: 'twitch-logo', reddit: 'reddit-logo', bluesky: 'butterfly',
  website: 'globe', web: 'globe', site: 'globe', email: 'envelope-simple', mail: 'envelope-simple',
};

/**
 * The image a social link shows: the user's own icon first; otherwise the platform's line glyph in `color`
 * ("mono", the default), or its full-colour app icon ("color"). Null for a platform with no icon, which then
 * shows its name as a small text link (there are no emoji stand-ins).
 */
function socialIconSrc(link: { platform: string; iconUrl?: string }, iconStyle: 'mono' | 'color' | undefined, color: string, size: number): string | null {
  if (link.iconUrl) return link.iconUrl;
  const key = link.platform.toLowerCase().trim();
  if (iconStyle === 'color' && SOCIAL_ICON_MAP[key]) return SOCIAL_ICON_MAP[key];
  const glyph = SOCIAL_GLYPHS[key];
  // Iconify SVG in the editor's preview; sent and exported emails swap it for Emlet's PNG copy (pngIcons).
  return glyph ? `https://api.iconify.design/ph/${glyph}.svg?color=${encodeURIComponent(color)}&width=${size * 2}&height=${size * 2}` : null;
}

/** A centred row of social links, shared by the social block and the footer. */
function socialIconRow(
  links: NonNullable<EmailSection['socialLinks']>,
  iconStyle: 'mono' | 'color' | undefined,
  color: string,
  size: number,
  config: StyleConfig,
): React.ReactElement {
  return React.createElement('div', { style: { textAlign: 'center' as const } },
    ...links.filter(l => l.platform || l.iconUrl).map((link, i) => {
      const src = socialIconSrc(link, iconStyle, color, size);
      return React.createElement(Link, {
        key: i,
        href: link.url,
        style: {
          display: 'inline-block',
          margin: '0 4px',
          padding: '6px',
          color,
          textDecoration: 'none',
          fontFamily: config.fontFamily,
          fontSize: src ? undefined : '12px',
          fontWeight: src ? undefined : '600',
          letterSpacing: src ? undefined : '0.04em',
          verticalAlign: 'middle',
        }
      },
        src
          ? React.createElement(Img, {
              src,
              alt: link.platform || 'Social link',
              width: String(size),
              height: String(size),
              style: { width: `${size}px`, height: `${size}px`, display: 'block' }
            })
          : link.platform
      );
    })
  );
}

function renderSocialLinks(section: EmailSection, config: StyleConfig, _primaryColor: string, si = 0, preview = false): React.ReactElement {
  const fg  = section.textColor   || config.bodyColor;
  const bg = /^#[0-9a-f]{6}$/i.test(section.backgroundColor ?? '') ? section.backgroundColor! : config.bodyBg;
  // Line glyphs take the block's text colour, like the quiet icon rows in hand-designed emails.
  const iconColor = (contrastRatio(fg, bg) ?? 0) >= 3 ? fg : mutedTextOn(fg, bg);
  const links = section.socialLinks || [];
  const iconSize = sizeIn(section.socialIconSize, section.socialIconStyle === 'color' ? 28 : 22, 16, 64);
  return React.createElement(Section, {
    style: { padding: spacedPadding('16px 0', section.spacing), textAlign: 'center' as const, ...bgFillStyle(section, config.sectionBorderRadius) }
  },
    section.heading
      ? React.createElement(Text, {
          ...pv(preview, si, 'heading'),
          style: {
            fontFamily: config.fontFamily,
            fontSize: '11px',
            fontWeight: '700',
            textTransform: 'uppercase' as const,
            letterSpacing: '0.1em',
            color: mutedTextOn(fg, bg),
            margin: '0 0 12px 0',
          }
        }, section.heading)
      : null,
    socialIconRow(links, section.socialIconStyle, iconColor, iconSize, config)
  );
}

function renderColumns(section: EmailSection, config: StyleConfig, primaryColor: string, si = 0, preview = false): React.ReactElement {
  const fg  = section.textColor   || config.bodyColor;
  const btn = section.buttonColor || primaryColor;
  const cFg = cardTextColor(config.cardStyle.backgroundColor as string | undefined);
  const colItems = section.columns || [];
  return React.createElement(Section, {
    className: 'em-section',
    style: { padding: config.sectionPadding, ...bgFillStyle(section, config.sectionBorderRadius) }
  },
    section.heading
      ? React.createElement(Heading, {
          ...pv(preview, si, 'heading'),
          as: 'h2',
          style: {
            fontFamily: config.headingFontFamily,
            fontSize: '24px',
            fontWeight: config.headingWeight,
            letterSpacing: config.headingLetterSpacing,
            color: fg,
            margin: '0 0 24px 0',
            textAlign: 'center',
          }
        }, section.heading)
      : null,
    fixedRow(
      ...colItems.map((col, i) =>
        React.createElement(Column, {
          key: i,
          className: 'em-col',
          // Same fix as renderStats — explicit even width so N columns form a
          // balanced grid instead of sizing to whichever column has the most content.
          style: { verticalAlign: 'top', padding: '0 8px', width: `${100 / colItems.length}%` }
        },
          cellBox({ ...config.cardStyle, textAlign: 'center' as const }, {},
            (col.icon || col.iconName)
              ? React.createElement('div', { style: { margin: '0 0 12px 0' } },
                  renderIconChip(col.iconName, col.icon, btn, config, 36)
                )
              : null,
            col.imageUrl
              ? linkImage(col.imageLinkUrl, React.createElement(Img, {
                  src: col.imageUrl,
                  alt: col.heading || '',
                  width: String(sizeIn(section.columnImageSize, 80, 24, 200)),
                  height: String(sizeIn(section.columnImageSize, 80, 24, 200)),
                  style: { borderRadius: config.borderRadius, margin: '0 auto 12px auto', display: 'block' }
                }))
              : null,
            col.heading
              ? React.createElement(Text, {
                  style: {
                    fontFamily: config.fontFamily,
                    fontSize: '15px',
                    fontWeight: '700',
                    color: cFg,
                    margin: '0 0 8px 0',
                  }
                }, col.heading)
              : null,
            col.text
              ? React.createElement(Text, {
                  style: {
                    fontFamily: config.fontFamily,
                    fontSize: '13px',
                    color: cFg + '99',
                    lineHeight: '1.5',
                    margin: '0 0 12px 0',
                  }
                }, col.text)
              : null,
            col.buttonText
              ? React.createElement(Button, {
                  href: col.buttonUrl || '#',
                  className: 'em-btn',
                  style: {
                    padding: '8px 16px',
                    backgroundColor: btn,
                    color: '#ffffff',
                    fontFamily: config.fontFamily,
                    fontWeight: '700',
                    fontSize: '12px',
                    borderRadius: config.buttonBorderRadius,
                    textDecoration: 'none',
                    boxShadow: config.buttonShadow,
                  }
                }, col.buttonText)
              : null
          )
        )
      )
    )
  );
}

function renderQuote(section: EmailSection, config: StyleConfig, primaryColor: string, si = 0, preview = false): React.ReactElement {
  const fg  = section.textColor   || config.bodyColor;
  const btn = section.buttonColor || primaryColor;
  return React.createElement(Section, {
    className: 'em-section',
    style: { padding: config.sectionPadding, ...bgFillStyle(section) }
  },
    cellBox({
        [BOX_KEY]: 'panel',
        borderLeft: `4px solid ${btn}`,
        paddingLeft: '24px',
        margin: '0',
      }, {},
      section.eyebrow ? renderEyebrow(section.eyebrow, btn, config, preview, si) : null,
      section.text
        ? React.createElement(Text, {
            ...pv(preview, si, 'text'),
            style: {
              fontFamily: config.headingFontFamily,
              fontSize: '22px',
              fontStyle: 'italic',
              fontWeight: config.headingWeight,
              color: fg,
              lineHeight: '1.5',
              margin: '0 0 12px 0',
            }
          }, section.quoteMarks === false ? section.text : `\u201C${section.text}\u201D`)
        : null,
      section.author
        ? React.createElement(Text, {
            ...pv(preview, si, 'author'),
            style: {
              fontFamily: config.fontFamily,
              fontSize: '13px',
              fontWeight: '700',
              textTransform: 'uppercase' as const,
              letterSpacing: '0.08em',
              color: btn,
              margin: '0',
            }
          }, `${section.authorDash === false ? '' : '\u2014 '}${section.author}${section.authorTitle ? `, ${section.authorTitle}` : ''}`)
        : null
    )
  );
}

function renderCodeBlock(section: EmailSection, config: StyleConfig, primaryColor: string, si = 0, preview = false): React.ReactElement {
  const fg = section.textColor || config.bodyColor;
  // Pick a theme based on design style background
  const isDark = config.bodyBg === '#0a0a0f' || config.bodyBg === '#ffffff' && config.bodyColor === '#000000';
  const theme =
    section.codeTheme === 'dark' ? oneDark
    : section.codeTheme === 'light' ? oneLight
    : section.codeTheme === 'dracula' ? dracula
    : isDark ? oneDark : atomDark;
  return React.createElement(Section, {
    className: 'em-section',
    style: { padding: config.sectionPadding, ...bgFillStyle(section) }
  },
    section.heading
      ? React.createElement(Heading, {
          ...pv(preview, si, 'heading'),
          as: 'h3',
          style: {
            fontFamily: config.headingFontFamily,
            fontSize: '18px',
            fontWeight: config.headingWeight,
            color: fg,
            margin: '0 0 12px 0',
          }
        }, section.heading)
      : null,
    section.text
      ? React.createElement(CodeBlock, {
          code: section.text,
          language: (section.language as any) || 'javascript',
          theme: theme,
          style: {
            borderRadius: config.borderRadius,
            fontSize: '13px',
            lineHeight: '1.6',
          }
        })
      : null,
    section.subheading
      ? React.createElement(Text, {
          ...pv(preview, si, 'subheading'),
          style: {
            fontFamily: config.fontFamily,
            fontSize: '13px',
            color: fg + '88',
            margin: '10px 0 0 0',
            lineHeight: '1.5',
          }
        }, section.subheading)
      : null
  );
}

function renderDivider(section: EmailSection, config: StyleConfig, si = 0, preview = false): React.ReactElement {
  return React.createElement(Section, {
    style: { padding: spacedPadding('4px 0', section.spacing) }
  },
    React.createElement(Hr, { style: config.hrStyle }),
    section.text
      ? React.createElement(Text, {
          ...pv(preview, si, 'text'),
          style: {
            fontFamily: config.fontFamily,
            fontSize: '11px',
            textTransform: 'uppercase' as const,
            letterSpacing: '0.1em',
            color: config.bodyColor + '66',
            textAlign: 'center' as const,
            margin: '-10px 0 0 0',
          }
        }, section.text)
      : null
  );
}

// ─────────────────────────────────────────────
function renderTestimonials(section: EmailSection, config: StyleConfig, primaryColor: string, si = 0, preview = false): React.ReactElement {
  const fg       = section.textColor   || config.bodyColor;
  const btn      = section.buttonColor || primaryColor;
  const cFg      = cardTextColor(config.cardStyle.backgroundColor as string | undefined);
  const cFgMuted = cFg + '99';
  const items    = section.testimonials || [];
  const avatar   = sizeIn(section.avatarSize, 36, 20, 80);
  const avatarRadius = section.avatarShape === 'square' ? '0' : '50%';

  const headingEl = section.heading
    ? React.createElement(Heading, {
        ...pv(preview, si, 'heading'),
        as: 'h2',
        style: {
          fontFamily: config.headingFontFamily,
          fontSize: '24px',
          fontWeight: config.headingWeight,
          color: fg,
          margin: '0 0 8px 0',
          textAlign: 'center' as const,
        }
      }, section.heading)
    : null;

  const subheadingEl = section.subheading
    ? React.createElement(Text, {
        ...pv(preview, si, 'subheading'),
        style: {
          fontFamily: config.fontFamily,
          fontSize: '15px',
          color: fg + '99',
          margin: '0 0 24px 0',
          textAlign: 'center' as const,
        }
      }, section.subheading)
    : null;

  const pairs: typeof items[] = [];
  for (let i = 0; i < items.length; i += 2) pairs.push(items.slice(i, i + 2));

  return React.createElement(Section, {
    className: 'em-section',
    style: { padding: config.sectionPadding, ...bgFillStyle(section, config.sectionBorderRadius) }
  },
    headingEl,
    subheadingEl,
    ...pairs.map((pair, rowIdx) =>
      React.createElement(Section, { key: rowIdx, style: { marginBottom: '16px' } },
        fixedRow(
          ...pair.map((item, i) => {
            const filled = Math.min(5, Math.max(1, Math.round(item.rating ?? 5)));
            const stars = '\u2605'.repeat(filled) + '\u2606'.repeat(5 - filled);
            return React.createElement(Column, {
              key: i,
              className: 'em-col',
              style: { verticalAlign: 'top', padding: '0 8px', width: `${100 / pair.length}%` }
            },
              cellBox({ ...config.cardStyle }, {},
                // Star rating
                section.showRatings === false ? null : React.createElement(Text, {
                  style: {
                    fontFamily: "'Arial', sans-serif",
                    fontSize: '16px',
                    color: btn,
                    margin: '0 0 10px 0',
                    letterSpacing: '1px',
                  }
                }, stars),
                // Quote text
                React.createElement(Text, {
                  style: {
                    fontFamily: config.fontFamily,
                    fontSize: '14px',
                    fontStyle: 'italic',
                    color: cFg,
                    lineHeight: '1.65',
                    margin: '0 0 16px 0',
                  }
                }, section.quoteMarks === false ? item.quote : `\u201C${item.quote}\u201D`),
                // Author: avatar + name/title
                fixedRow(
                  item.authorImage
                    ? React.createElement(Column, { style: { width: `${avatar + 8}px`, verticalAlign: 'middle' } },
                        React.createElement(Img, {
                          src: item.authorImage,
                          alt: item.author,
                          width: String(avatar),
                          height: String(avatar),
                          style: { width: `${avatar}px`, height: `${avatar}px`, borderRadius: avatarRadius, display: 'block' }
                        })
                      )
                    : null,
                  React.createElement(Column, { style: { verticalAlign: 'middle' } },
                    React.createElement(Text, {
                      style: {
                        fontFamily: config.fontFamily,
                        fontSize: '13px',
                        fontWeight: '700',
                        color: cFg,
                        margin: '0 0 2px 0',
                      }
                    }, item.author),
                    item.authorTitle
                      ? React.createElement(Text, {
                          style: {
                            fontFamily: config.fontFamily,
                            fontSize: '11px',
                            color: cFgMuted,
                            margin: '0',
                          }
                        }, item.authorTitle)
                      : null
                  )
                )
              )
            );
          })
        )
      )
    )
  );
}

// ─────────────────────────────────────────────
// Main renderer
// ─────────────────────────────────────────────

// ─────────────────────────────────────────────
// Blocks added Dec 2026: product, button, spacer, video, table, poll, html.
// Each is a single Section (one table) like the blocks above; multi-item rows
// use fixedRow/Column, the same Outlook-safe grid the columns block uses.
// ─────────────────────────────────────────────

/** Public site address used for links that must work from an inbox (poll answers). */
const EMLET_SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.emlet.app').replace(/\/+$/, '');

/**
 * Where emails load block icons from: this deployment on a Vercel preview (so the PNG route is the one being
 * reviewed), otherwise the public site.
 */
function iconBaseUrl(): string {
  if (process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return EMLET_SITE_URL;
}

/** Swaps Iconify SVG icon links for the same icon as a PNG from /api/icon, keeping its colour and size. */
export function pngIcons(html: string): string {
  return html.replace(/https:\/\/api\.iconify\.design\/ph\/([a-z0-9-]+)\.svg\?([^"']*)/g, (_m, name: string, query: string) => {
    const q = new URLSearchParams(query.replace(/&amp;/g, '&'));
    const size = q.get('width') ?? q.get('height') ?? '64';
    const color = q.get('color') ?? '#000000';
    return `${iconBaseUrl()}/api/icon/${name}.png?color=${encodeURIComponent(color)}&amp;size=${encodeURIComponent(size)}`;
  });
}

function blockHeading(section: EmailSection, config: StyleConfig, fg: string, si: number, preview: boolean, align: 'left' | 'center' = 'center'): React.ReactElement | null {
  if (!section.heading) return null;
  return React.createElement(Heading, {
    ...pv(preview, si, 'heading'),
    as: 'h2',
    style: {
      fontFamily: config.headingFontFamily,
      fontSize: '24px',
      fontWeight: config.headingWeight,
      letterSpacing: config.headingLetterSpacing,
      color: fg,
      margin: '0 0 20px 0',
      textAlign: align,
    }
  }, section.heading);
}

function blockText(section: EmailSection, config: StyleConfig, fg: string, si: number, preview: boolean, align: 'left' | 'center' = 'center'): React.ReactElement | null {
  if (!section.text) return null;
  return React.createElement(Text, {
    ...pv(preview, si, 'text'),
    style: { fontFamily: config.fontFamily, fontSize: '15px', lineHeight: '1.6', color: fg + 'b3', margin: '0 0 20px 0', textAlign: align }
  }, section.text);
}

/** Text colour that reads on a button of this colour. */
function onButton(btn: string): string {
  return cardTextColor(btn) === '#1a1a1a' ? '#1a1a1a' : '#ffffff';
}

/** Gap between product cards, as a % of the row. */
const PRODUCT_GAP = 3;
const productWidth = (perRow: number) => (100 - PRODUCT_GAP * (perRow - 1)) / perRow;

/** Left + right padding in px of a CSS padding shorthand ('48px 40px' is 80). */
function sidePadding(pad: unknown): number {
  const v = String(pad ?? '').split(/\s+/).map(x => parseFloat(x)).map(n => (Number.isFinite(n) ? n : 0));
  if (v.length === 0) return 0;
  const right = v[1] ?? v[0];
  const left = v[3] ?? right;
  return left + right;
}

/**
 * About how tall a run of text is in a box `width` px wide: a greedy word wrap at an average glyph width.
 * The glyph widths are on the wide side on purpose, so the estimate is at least the real height.
 */
function textHeight(text: string, width: number, fontSize: number, lineHeight: number, glyph: number): number {
  const perLine = Math.max(4, Math.floor(width / (fontSize * glyph)));
  let lines = 1;
  let used = 0;
  for (const word of text.split(/\s+/).filter(Boolean)) {
    let len = word.length;
    if (used > 0 && used + 1 + len > perLine) { lines++; used = 0; }
    while (len > perLine) { len -= perLine; lines++; }
    used += (used > 0 ? 1 : 0) + len;
  }
  return Math.ceil(lines * fontSize * lineHeight);
}

/** A Pexels photo cropped square, so every product photo in a row is the same height. Other images are left as they are. */
function squareProductImage(url: string): string {
  try {
    const u = new URL(url);
    if (u.hostname !== 'images.pexels.com') return url;
    for (const k of ['h', 'w', 'dpr', 'fit']) u.searchParams.delete(k);
    u.searchParams.set('auto', 'compress');
    u.searchParams.set('cs', 'tinysrgb');
    u.searchParams.set('fit', 'crop');
    u.searchParams.set('w', '600');
    u.searchParams.set('h', '600');
    return u.toString();
  } catch {
    return url;
  }
}

function productsPerRow(count: number): number {
  if (count <= 1) return 1;
  if (count === 2 || count === 4) return 2;
  return 3;
}

/** The name and description of a product card, in a cell at least `height` px tall (none when height is 0). */
function textBox(height: number, ...children: React.ReactNode[]): React.ReactNode {
  if (!height) return React.createElement(React.Fragment, null, ...children);
  return React.createElement('table', {
    role: 'presentation', width: '100%', cellPadding: 0, cellSpacing: 0, border: 0,
    style: { width: '100%', borderCollapse: 'collapse' },
  },
    React.createElement('tbody', null,
      React.createElement('tr', null,
        React.createElement('td', {
          className: 'em-card-text',
          height: String(height),
          style: { height: `${height}px`, verticalAlign: 'top', textAlign: 'inherit' },
        }, ...children))));
}

function renderProduct(section: EmailSection, config: StyleConfig, primaryColor: string, si = 0, preview = false): React.ReactElement {
  const fg  = section.textColor   || config.bodyColor;
  const btn = section.buttonColor || primaryColor;
  const cFg = cardTextColor(config.cardStyle.backgroundColor as string | undefined);
  const products = (section.products || []).slice(0, 6);
  const perRow = productsPerRow(products.length);
  const rows: typeof products[] = [];
  for (let i = 0; i < products.length; i += perRow) rows.push(products.slice(i, i + perRow));
  const single = perRow === 1;
  // Name and description sit in a box of the same height in every card of a row (the tallest one's), so the
  // prices and buttons below line up even when one name wraps to two lines. A cell height works as a minimum
  // height in every email app, Outlook included; on phones the cards stack and the box goes back to auto.
  const textWidth = ((config.frameWidth ?? 600) - sidePadding(config.sectionPadding)) * productWidth(perRow) / 100
    - sidePadding(config.cardStyle.padding) - 6;
  const textBlock = (p: typeof products[number]) =>
    (p.name ? textHeight(p.name, textWidth, 15, 1.35, 0.57) + 6 : 0) +
    (p.description ? textHeight(p.description, textWidth, 13, 1.5, 0.52) + 8 : 0);
  const rowText = rows.map(row => (row.length > 1 ? Math.max(...row.map(textBlock)) : 0));

  return React.createElement(Section, {
    className: 'em-section',
    style: { padding: config.sectionPadding, ...bgFillStyle(section, config.sectionBorderRadius) }
  },
    blockHeading(section, config, fg, si, preview),
    blockText(section, config, fg, si, preview),
    // The card is the table cell itself, not a box inside it: cells in one table row always share a height, in
    // Outlook and Gmail too, so every card in a row is as tall as the tallest. Gaps are narrow empty cells.
    ...rows.map((row, ri) => React.createElement('div', { key: ri, style: { margin: ri === 0 ? '0' : '16px 0 0 0' } },
      fixedRow(
        ...row.flatMap((p, i) => [
          ...(i > 0 ? [React.createElement(Column, {
            key: `gap-${i}`,
            className: 'em-col-gap',
            width: `${PRODUCT_GAP}%`,
            style: { width: `${PRODUCT_GAP}%`, fontSize: '1px', lineHeight: '1px' },
          }, '\u00a0')] : []),
          React.createElement(Column, {
          key: i,
          className: 'em-col em-card',
          width: `${productWidth(perRow)}%`,
          style: { ...config.cardStyle, verticalAlign: 'top', textAlign: 'center' as const, width: `${productWidth(perRow)}%` }
        },
          React.createElement(React.Fragment, null,
            p.imageUrl
              ? linkImage(p.url, React.createElement(Img, {
                  src: single ? p.imageUrl : squareProductImage(p.imageUrl),
                  alt: p.name || '',
                  width: single ? '480' : perRow === 2 ? '240' : '160',
                  style: { width: '100%', maxWidth: single ? '480px' : '100%', height: 'auto', borderRadius: config.borderRadius, margin: '0 auto 14px auto', display: 'block' }
                }))
              : null,
            textBox(rowText[ri],
              p.name
                ? React.createElement(Text, {
                    style: { fontFamily: config.fontFamily, fontSize: single ? '18px' : '15px', fontWeight: '700', color: cFg, margin: '0 0 6px 0', lineHeight: '1.35' }
                  }, p.name)
                : null,
              p.description
                ? React.createElement(Text, {
                    style: { fontFamily: config.fontFamily, fontSize: '13px', color: cFg + '99', lineHeight: '1.5', margin: '0 0 8px 0' }
                  }, p.description)
                : null,
            ),
            (p.price || p.oldPrice)
              ? React.createElement(Text, { style: { fontFamily: config.fontFamily, fontSize: single ? '18px' : '15px', margin: '0 0 14px 0', lineHeight: '1.4' } },
                  p.oldPrice
                    ? React.createElement('span', { style: { color: cFg + '80', textDecoration: 'line-through', fontWeight: '400', marginRight: p.price ? '8px' : '0' } }, p.oldPrice)
                    : null,
                  p.price
                    ? React.createElement('span', { style: { color: btn, fontWeight: '700' } }, p.price)
                    : null
                )
              : null,
            section.productButtons === false ? null : React.createElement(Button, {
              href: p.url || '#',
              className: 'em-btn',
              style: {
                padding: single ? config.buttonPadding : '10px 18px',
                backgroundColor: btn,
                color: onButton(btn),
                fontFamily: config.fontFamily,
                fontWeight: '700',
                fontSize: single ? '15px' : '13px',
                borderRadius: config.buttonBorderRadius,
                textDecoration: 'none',
                boxShadow: config.buttonShadow,
              }
            }, p.buttonText || 'Shop now')
          )
        )]),
        // A short last row keeps its cards the same width as the rows above it.
        ...(row.length < perRow ? [React.createElement(Column, {
          key: 'fill',
          width: `${100 - row.length * productWidth(perRow) - (row.length - 1) * PRODUCT_GAP}%`,
          style: { width: `${100 - row.length * productWidth(perRow) - (row.length - 1) * PRODUCT_GAP}%` },
        }, '\u00a0')] : []),
      )
    ))
  );
}

function renderButtonBlock(section: EmailSection, config: StyleConfig, primaryColor: string, si = 0, preview = false): React.ReactElement {
  const btn = section.buttonColor || primaryColor;
  const align = section.align ?? 'center';
  return React.createElement(Section, {
    style: { padding: spacedPadding('12px 32px', section.spacing), textAlign: align, ...bgFillStyle(section, config.sectionBorderRadius) }
  },
    React.createElement(Button, {
      ...pv(preview, si, 'buttonText'),
      href: section.buttonUrl || '#',
      className: 'em-btn',
      style: {
        padding: config.buttonPadding,
        backgroundColor: btn,
        color: section.textColor || onButton(btn),
        fontFamily: config.fontFamily,
        fontWeight: '700',
        fontSize: '16px',
        borderRadius: config.buttonBorderRadius,
        textDecoration: 'none',
        boxShadow: config.buttonShadow,
        ...(section.buttonFullWidth ? { display: 'block', textAlign: 'center' as const } : {}),
      }
    }, section.buttonText || 'Click here')
  );
}

function renderSpacer(section: EmailSection): React.ReactElement {
  const h = Math.max(4, Math.min(200, Math.round(section.spacerHeight ?? 32)));
  return React.createElement(Section, { style: { ...bgFillStyle(section) } },
    // Height set three ways (height, line-height, a 1px font) so Outlook keeps the gap exactly.
    React.createElement('div', {
      style: { height: `${h}px`, lineHeight: `${h}px`, fontSize: '1px', msoLineHeightRule: 'exactly' } as React.CSSProperties
    }, ' ')
  );
}

/** YouTube's own thumbnail for a YouTube link, so a video block works with just the link. */
export function youtubeThumbnail(url: string | undefined): string | null {
  if (!url) return null;
  const m = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? `https://img.youtube.com/vi/${m[1]}/hqdefault.jpg` : null;
}

function renderVideo(section: EmailSection, config: StyleConfig, primaryColor: string, si = 0, preview = false): React.ReactElement {
  const fg  = section.textColor   || config.bodyColor;
  const btn = section.buttonColor || primaryColor;
  const thumb = section.imageUrl || youtubeThumbnail(section.videoUrl);
  const href = section.videoUrl || '#';
  return React.createElement(Section, {
    className: 'em-section',
    style: { padding: config.sectionPadding, textAlign: 'center' as const, ...bgFillStyle(section, config.sectionBorderRadius) }
  },
    blockHeading(section, config, fg, si, preview),
    blockText(section, config, fg, si, preview),
    thumb
      ? React.createElement('a', { href, style: { textDecoration: 'none', display: 'block' } },
          React.createElement(Img, {
            src: thumb,
            alt: section.imageAlt || section.heading || 'Watch the video',
            width: '520',
            style: { width: '100%', maxWidth: '520px', height: 'auto', borderRadius: config.borderRadius, margin: '0 auto', display: 'block' }
          })
        )
      : null,
    // A play link under the picture: overlays on images don't survive Outlook, a text link always does.
    React.createElement(Text, { style: { margin: thumb ? '16px 0 0 0' : '0' } },
      React.createElement(Link, {
        ...pv(preview, si, 'buttonText'),
        href,
        style: { fontFamily: config.fontFamily, fontSize: '15px', fontWeight: '700', color: btn, textDecoration: 'none' }
      }, `▶  ${section.buttonText || 'Watch the video'}`)
    )
  );
}

function renderTable(section: EmailSection, config: StyleConfig, primaryColor: string, si = 0, preview = false): React.ReactElement {
  const fg = section.textColor || config.bodyColor;
  const rows = (section.tableRows || []).filter(r => Array.isArray(r) && r.length > 0);
  const cols = rows.reduce((n, r) => Math.max(n, r.length), 0);
  const hasHeader = section.tableHeader !== false && rows.length > 1;
  const line = `1px solid ${fg}1f`;
  const bold = new Set(section.tableBoldRows ?? []);
  const cell = (value: string, ri: number, ci: number) => {
    const isHead = hasHeader && ri === 0;
    const strong = isHead || bold.has(ri);
    const a = section.tableAlign?.[ci];
    const align = a === 'center' || a === 'right' ? a : 'left';
    return React.createElement(isHead ? 'th' : 'td', {
      key: ci,
      align,
      style: {
        fontFamily: config.fontFamily,
        fontSize: '14px',
        lineHeight: '1.5',
        color: strong ? fg : fg + 'cc',
        fontWeight: strong ? '700' : '400',
        padding: '10px 12px',
        borderBottom: isHead ? `2px solid ${(section.buttonColor || primaryColor)}` : line,
        textAlign: align,
        verticalAlign: 'top',
      }
    }, value);
  };
  return React.createElement(Section, {
    className: 'em-section',
    style: { padding: config.sectionPadding, ...bgFillStyle(section, config.sectionBorderRadius) }
  },
    blockHeading(section, config, fg, si, preview, 'left'),
    rows.length
      ? React.createElement('table', {
          width: '100%', cellPadding: '0', cellSpacing: '0', border: 0,
          style: { width: '100%', borderCollapse: 'collapse' as const }
        },
          React.createElement('tbody', null,
            ...rows.map((r, ri) => React.createElement('tr', { key: ri },
              ...Array.from({ length: cols }, (_, ci) => cell(r[ci] ?? '', ri, ci))
            ))
          )
        )
      : null
  );
}

function renderPoll(section: EmailSection, config: StyleConfig, primaryColor: string, si = 0, preview = false): React.ReactElement {
  const fg  = section.textColor   || config.bodyColor;
  const btn = section.buttonColor || primaryColor;
  const options = (section.pollOptions || []).filter(o => o.trim());
  const base = section.pollId && section.pollEmailId
    ? `${EMLET_SITE_URL}/poll/${encodeURIComponent(section.pollEmailId)}/${encodeURIComponent(section.pollId)}`
    : null;
  return React.createElement(Section, {
    className: 'em-section',
    style: { padding: config.sectionPadding, textAlign: 'center' as const, ...bgFillStyle(section, config.sectionBorderRadius) }
  },
    blockHeading(section, config, fg, si, preview),
    blockText(section, config, fg, si, preview),
    ...options.map((opt, i) => React.createElement('div', { key: i, style: { margin: '0 0 10px 0' } },
      React.createElement(Button, {
        href: base ? `${base}?o=${i}` : '#',
        className: 'em-btn',
        style: {
          display: 'block',
          padding: '12px 18px',
          border: `2px solid ${btn}`,
          backgroundColor: 'transparent',
          color: btn,
          fontFamily: config.fontFamily,
          fontWeight: '700',
          fontSize: '15px',
          borderRadius: config.buttonBorderRadius,
          textDecoration: 'none',
          textAlign: 'center' as const,
        }
      }, opt)
    ))
  );
}

/** Removes what can never run in an inbox (scripts, event handlers, javascript: links); everything else is kept as written. */
export function sanitizeCustomHtml(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<script\b[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1=$2#$2');
}

function renderHtmlBlock(section: EmailSection, si = 0, preview = false): React.ReactElement {
  const html = sanitizeCustomHtml(section.html || '');
  return React.createElement(Section, {
    style: { padding: spacedPadding('0', section.spacing), ...bgFillStyle(section) }
  },
    html.trim()
      ? React.createElement('div', { className: 'em-html', dangerouslySetInnerHTML: { __html: html } })
      : preview
        ? React.createElement(Text, { ...pv(preview, si, 'html-empty'), style: { fontFamily: 'Arial, sans-serif', fontSize: '13px', color: '#888888', textAlign: 'center' as const, margin: '16px 0' } }, 'Paste your HTML in the panel on the right.')
        : null
  );
}

function renderSection(
  section: EmailSection,
  si: number,
  baseConfig: StyleConfig,
  primaryColor: string,
  secondaryColor: string,
  palette: EmailColorPalette,
  preview = false,
): React.ReactElement | null {
  const border = section.border;
  const withBorder = border ? applyBlockBorder(baseConfig, border) : baseConfig;
  // Tag the style's container styles so applyElementStyles() can find (and let the user restyle) each card, icon box and badge.
  const config: StyleConfig = {
    ...withBorder,
    // image-block applies spacing itself (its vertical padding is derived from this value).
    sectionPadding: section.type === 'image-block' ? withBorder.sectionPadding : spacedPadding(withBorder.sectionPadding, section.spacing),
    heroAlign: section.align ?? withBorder.heroAlign,
    cardStyle: boxed(withBorder.cardStyle, 'card'),
    iconBoxStyle: boxed(withBorder.iconBoxStyle, 'iconBox'),
    badgeStyle: boxed(withBorder.badgeStyle, 'badge'),
  };
  let el = renderSectionByType(section, si, config, primaryColor, secondaryColor, palette, preview);
  if (!el) return el;
  if (border?.mode === 'custom' && border.outline) el = applyOutline(el, border);
  // Blocks whose text just inherits alignment (the hero, CTA and announcement set theirs explicitly above).
  if (section.align && (section.type === 'content' || section.type === 'quote')) {
    const props = el.props as { style?: React.CSSProperties };
    el = React.cloneElement(el, { style: { ...props.style, textAlign: section.align } } as Record<string, unknown>);
  }
  return applyElementStyles(el, section, si, preview);
}

function renderSectionByType(
  section: EmailSection,
  si: number,
  config: StyleConfig,
  primaryColor: string,
  secondaryColor: string,
  palette: EmailColorPalette,
  preview = false,
): React.ReactElement | null {
  switch (section.type) {
    case 'header':        return renderHeader(section, config, primaryColor, secondaryColor, si, preview);
    case 'hero':          return renderHero(section, config, primaryColor, palette, si, preview);
    case 'content':       return renderContent(section, config, primaryColor, si, preview);
    case 'testimonial':   return renderTestimonial(section, config, primaryColor, secondaryColor, si, preview);
    case 'testimonials':  return renderTestimonials(section, config, primaryColor, si, preview);
    case 'feature-list':  return renderFeatureList(section, config, primaryColor, si, preview);
    case 'pricing-table': return renderPricingTable(section, config, primaryColor, si, preview);
    case 'stats':         return renderStats(section, config, primaryColor, si, preview);
    case 'gallery':       return renderGallery(section, config, si, preview);
    case 'image-block':   return renderImageBlock(section, config, si, preview);
    case 'announcement':  return renderAnnouncement(section, config, primaryColor, si, preview);
    case 'image-text':    return renderImageText(section, config, primaryColor, si, preview);
    case 'coupon':        return renderCoupon(section, config, primaryColor, si, preview);
    case 'social-links':  return renderSocialLinks(section, config, primaryColor, si, preview);
    case 'columns':       return renderColumns(section, config, primaryColor, si, preview);
    case 'divider':       return renderDivider(section, config, si, preview);
    case 'quote':         return renderQuote(section, config, primaryColor, si, preview);
    case 'code-block':    return renderCodeBlock(section, config, primaryColor, si, preview);
    case 'cta':           return renderCta(section, config, primaryColor, palette, si, preview);
    case 'footer':        return renderFooter(section, config, secondaryColor, si, preview);
    case 'product':       return renderProduct(section, config, primaryColor, si, preview);
    case 'button':        return renderButtonBlock(section, config, primaryColor, si, preview);
    case 'spacer':        return renderSpacer(section);
    case 'video':         return renderVideo(section, config, primaryColor, si, preview);
    case 'table':         return renderTable(section, config, primaryColor, si, preview);
    case 'poll':          return renderPoll(section, config, primaryColor, si, preview);
    case 'html':          return renderHtmlBlock(section, si, preview);
    default:              return null;
  }
}

export async function generateEmailHtml(
  email: GeneratedEmail,
  designStyle: string,
  brandProfile: BrandProfile | null,
  preview = false,
): Promise<{ html: string; reactCode: string }> {
  // Start with the base style config and overlay the chosen font variant
  const config = { ...(styleConfigs[designStyle] || styleConfigs.minimalist) };
  const styleVariants = fontVariants[designStyle] || fontVariants.minimalist;
  const chosenVariant = styleVariants[email.fontVariant ?? 0] ?? styleVariants[0];

  if (email.fontPairing) {
    // Explicit font pairing set by user — override the curated variant
    config.headingFontFamily = fontFamilyCSS(email.fontPairing.heading, 'serif');
    config.fontFamily        = fontFamilyCSS(email.fontPairing.body,    'sans-serif');
    config.googleFontsUrl    = buildGoogleFontsUrl(email.fontPairing.heading, email.fontPairing.body);
  } else {
    config.fontFamily        = chosenVariant.fontFamily;
    config.headingFontFamily = chosenVariant.headingFontFamily;
    config.googleFontsUrl    = chosenVariant.googleFontsUrl;
  }
  const primaryColor    = brandProfile?.primary_color    || DEFAULT_PRIMARY_COLOR;
  const backgroundColor = brandProfile?.background_color || null;
  // Same HSL-derived palette used to instruct the AI's color choices (see
  // lib/colors/palette.ts) — reused here so the renderer's own structural
  // colors (cards, icon boxes, accent borders) are actually brand-derived
  // too, instead of the fixed neutrals in styleConfigs. This also gives a
  // real complementary accent hue when the brand has no secondary color set,
  // rather than just reusing primaryColor twice.
  const palette = buildEmailPalette(primaryColor, backgroundColor, brandProfile?.secondary_color || null);
  const secondaryColor = palette.accent;
  Object.assign(config, applyBrandPalette(designStyle, config, palette));
  const logoUrl         = brandProfile?.logo_url         || null;
  const websiteUrl      = brandProfile?.website_url      || null;
  const brandName       = brandProfile?.brand_name       || 'Company';

  // ── Email background ──────────────────────────────────────────────────
  // Blocks carry their own background, usually the page colour the generator gave them. When the user sets an
  // email background, every block still on that default colour follows it (a block they coloured keeps its
  // colour), and on a dark background the text turns light so it stays readable.
  const emailColor = email.frame?.emailColor && /^#[0-9a-f]{6}$/i.test(email.frame.emailColor) ? email.frame.emailColor : null;
  const baseColors = new Set([config.bodyBg, backgroundColor, '#ffffff'].filter((c): c is string => !!c).map(c => c.toLowerCase()));
  const lightText = emailColor && (contrastRatio(config.bodyColor, emailColor) ?? 21) < 4.5 ? '#f5f5f5' : null;
  const onEmailColor = (sec: EmailSection) => {
    if (!emailColor) return;
    const bg = sec.backgroundColor?.toLowerCase();
    const isDefault = bg ? baseColors.has(bg) : sec.type !== 'hero' && sec.type !== 'cta';
    if (!isDefault) return;
    sec.backgroundColor = emailColor;
    if (lightText && (!sec.textColor || (contrastRatio(sec.textColor, emailColor) ?? 21) < 4.5)) sec.textColor = lightText;
  };

  // ── Force-inject brand data into sections ────────────────────────────
  // This guarantees brand assets are present regardless of what the AI returned.
  const processedSections: EmailSection[] = email.sections.map(s => {
    const sec = { ...s };
    onEmailColor(sec);

    // Header: inject brand logo only if the section doesn't already have one set
    if (sec.type === 'header') {
      if (logoUrl && !sec.logoUrl) sec.logoUrl = logoUrl;
      // With no brand the header shows a plain "Your brand" wordmark for the user to replace, not "Company".
      if (!sec.logoAlt) sec.logoAlt = brandProfile?.brand_name || 'Your brand';
    }

    // Footer: inject brand logo only if not already set
    if (sec.type === 'footer') {
      if (logoUrl && !sec.logoUrl) sec.logoUrl = logoUrl;
      if (!sec.logoAlt) sec.logoAlt = brandName;
    }

    // CTA / hero / announcement / image-text: replace placeholder # with real website
    if (websiteUrl) {
      if (sec.type === 'cta' || sec.type === 'hero' || sec.type === 'announcement' || sec.type === 'image-text') {
        if (!sec.buttonUrl || sec.buttonUrl === '#') sec.buttonUrl = websiteUrl;
        if (sec.secondaryButtonText && (!sec.secondaryButtonUrl || sec.secondaryButtonUrl === '#')) {
          sec.secondaryButtonUrl = websiteUrl;
        }
      }
      if (sec.type === 'pricing-table' && sec.plans) {
        sec.plans = sec.plans.map(plan =>
          plan.buttonText && (!plan.buttonUrl || plan.buttonUrl === '#')
            ? { ...plan, buttonUrl: websiteUrl }
            : plan
        );
      }
    }

    return sec;
  });

  // Read each header/footer logo's pixel size (cached, a few KB, 2.5s timeout) so a big logo can be scaled to fit.
  const logoUrls = [...new Set(processedSections
    .filter(sec => (sec.type === 'header' || sec.type === 'footer') && sec.logoUrl)
    .map(sec => sec.logoUrl!))].slice(0, 4);
  const logoSizes = new Map<string, ImageSize | null>(
    await Promise.all(logoUrls.map(async url => [url, await imageSize(url)] as const)),
  );

  // Build section elements
  const sectionElements = processedSections
    .map((s, i) => renderSection(s, i, { ...config, frameWidth: email.frame?.width ?? 600, logoSizes }, primaryColor, secondaryColor, palette, preview))
    .filter((el): el is React.ReactElement => el !== null);

  // Fetch @font-face declarations from Google Fonts on the server using a real browser
  // User-Agent. The returned src URLs point to fonts.gstatic.com — a static CDN with
  // no UA checks — so email clients can fetch the actual font files directly.
  const fontFaceCSS = await resolveFontFaceCSS(config.googleFontsUrl);

  // Outlook.com's dark mode marks the email with data-ogsb; these rules keep each logo's backing colour.
  const logoKeepCSS = [...new Set(processedSections
    .filter(sec => (sec.type === 'header' || sec.type === 'footer') && sec.logoUrl)
    .map(sec => logoBackingColor(sec, config))
    .filter((c): c is string => !!c))]
    .map(c => `[data-ogsb] .em-logo-bg-${c.slice(1)}{background-color:${c}!important}`)
    .join('');

  // Build full email element
  const emailElement = React.createElement(
    Html, { lang: 'en' },
    React.createElement(Head, null,
      React.createElement('meta', {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1.0',
      }),
      // Declares this email as light-only so dark-mode apps show our chosen colours instead of
      // inverting them. "light only" (not just "light") is the value Gmail's iPhone and Android apps
      // honour; Apple Mail reads it too. Outlook and Yahoo ignore it (see the logo backing above).
      React.createElement('meta', { name: 'color-scheme', content: 'light only' }),
      React.createElement('meta', { name: 'supported-color-schemes', content: 'light only' }),
      // All fonts are system fonts — no external loading needed, renders correctly on every client
      React.createElement('style', null,
        fontFaceCSS + '\n' +
        ':root{color-scheme:light only;supported-color-schemes:light only}' +
        logoKeepCSS +
        '@media only screen and (max-width:620px){' +
        '.em-wrap{width:100%!important;border-left:none!important;border-right:none!important;border-radius:0!important;box-sizing:border-box!important}' +
        '.em-wrap-pad{padding-left:16px!important;padding-right:16px!important}' +
        '.em-col{display:block!important;width:100%!important;max-width:100%!important;padding-left:0!important;padding-right:0!important;box-sizing:border-box!important;margin-bottom:12px!important}' +
        '.em-col.em-card{padding:20px!important}' +
        '.em-card-text{height:auto!important}' +
        '.em-col-gap{display:none!important}' +
        '.em-section{padding-left:16px!important;padding-right:16px!important}' +
        'h1{font-size:28px!important;line-height:1.2!important}' +
        'h2{font-size:21px!important;line-height:1.3!important}' +
        'img{max-width:100%!important;height:auto!important}' +
        '.em-logo{height:32px!important;max-width:120px!important;width:auto!important}' +
        '.em-btn{display:block!important;width:100%!important;text-align:center!important;box-sizing:border-box!important}' +
        '.em-stat-value{font-size:28px!important;line-height:1.1!important}' +
        '}'
      )
    ),
    React.createElement(Preview, null, email.previewText),
    React.createElement(Body, {
      style: {
        backgroundColor: email.frame?.pageColor || backgroundColor || config.bodyBg,
        margin: '0',
        padding: '20px 0',
        fontFamily: config.fontFamily,
      }
    },
      React.createElement(Container, {
        className: 'em-wrap',
        style: frameStyle(config, primaryColor, email.frame),
      },
        ...sectionElements
      )
    )
  );

  // Outlook-only additions (namespaces, DPI fix, system-font fallbacks, fixed-width wrapper).
  // See-through colours become the solid colour they show on their background (Outlook can't draw alpha).
  // Image width attributes are set to the space each image is shown in (Outlook sizes images by them).
  const html = addOutlookShell(await fitImageWidths(solidifyColors(await render(emailElement)), email.frame?.width ?? 600), {
    width: email.frame?.width ?? 600,
    bodyFont: config.fontFamily,
    headingFont: config.headingFontFamily,
    contentColor: emailColor ?? undefined,
  });

  // Gmail and Outlook for Windows don't show SVG images, so outside the editor's preview every block icon points
  // at Emlet's own PNG copy (/api/icon) instead of Iconify's SVG.
  // Outlook for Windows also gets VML copies of rounded buttons and background photos (outlook-vml.ts).
  const width = email.frame?.width ?? 600;
  const finalHtml = preview ? html : vmlBackgrounds(vmlButtons(pngIcons(html), width), iconBaseUrl(), width);

  // Generate readable React code string (for display/export)
  const reactCode = generateReactCodeString(email, designStyle, brandName, primaryColor);

  return { html: finalHtml, reactCode };
}

// ─────────────────────────────────────────────
// Generate human-readable TSX code string
// ─────────────────────────────────────────────

function generateReactCodeString(
  email: GeneratedEmail,
  designStyle: string,
  brandName: string,
  primaryColor: string
): string {
  const sectionCode = email.sections.map(s => {
    switch (s.type) {
      case 'hero':
        return `  <Section style={{ textAlign: 'center', padding: '40px 0' }}>
    ${s.imageUrl ? `<Img src="${s.imageUrl}" alt="${s.imageAlt || ''}" width="600" style={{ width: '100%' }} />` : ''}
    ${s.heading ? `<Heading as="h1" style={{ fontSize: '36px', fontWeight: '900' }}>${s.heading}</Heading>` : ''}
    ${s.subheading ? `<Text style={{ fontSize: '18px' }}>${s.subheading}</Text>` : ''}
  </Section>`;
      case 'content':
        return `  <Section style={{ padding: '24px 0' }}>
    ${s.heading ? `<Heading as="h2" style={{ fontSize: '24px' }}>${s.heading}</Heading>` : ''}
    ${s.text ? `<Text style={{ lineHeight: '1.7' }}>${s.text}</Text>` : ''}
  </Section>`;
      case 'cta':
        return `  <Section style={{ textAlign: 'center', padding: '32px 0' }}>
    ${s.heading ? `<Heading as="h2">${s.heading}</Heading>` : ''}
    ${s.text ? `<Text>${s.text}</Text>` : ''}
    ${s.buttonText ? `<Button href="${s.buttonUrl || '#'}" style={{ backgroundColor: '${primaryColor}', color: '#fff', padding: '14px 32px' }}>${s.buttonText}</Button>` : ''}
  </Section>`;
      case 'footer':
        return `  <Section style={{ textAlign: 'center', padding: '24px 0' }}>
    <Hr />
    <Text style={{ fontSize: '12px', color: '#999' }}>${s.text || ''}</Text>
  </Section>`;
      default:
        return `  {/* ${s.type} section */}`;
    }
  }).join('\n\n');

  return `import { Html, Head, Body, Preview, Container, Section, Heading, Text, Button, Img, Hr, Font } from '@react-email/components';

// Design Style: ${designStyle} | Brand: ${brandName}
// Generated by Emlet on ${new Date().toISOString().split('T')[0]}

export default function EmailTemplate() {
  return (
    <Html lang="en">
      <Head />
      <Preview>${email.previewText}</Preview>
      <Body style={{ backgroundColor: '#f9f9f9', padding: '20px 0' }}>
        <Container style={{ maxWidth: '600px', margin: '0 auto', backgroundColor: '#fff' }}>

${sectionCode}

        </Container>
      </Body>
    </Html>
  );
}
`;
}
