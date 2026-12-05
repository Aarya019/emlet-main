/**
 * Server-side brand colour palette derivation.
 *
 * Derives a complete, harmonious palette from brand colours using HSL math.
 * These exact hex values are injected into the AI prompt so the model uses
 * only palette-consistent colours for every section backgroundColor,
 * textColor, and buttonColor — no arbitrary picks. Text-on-colour roles
 * (onPrimary, onDark, onAccent) are chosen by measuring actual WCAG contrast
 * against their paired background rather than hardcoded, so a light brand
 * colour (e.g. a pastel) still gets readable text instead of invisible white.
 */

import { contrastRatio } from './contrast';
import { DEFAULT_PRIMARY_COLOR } from './defaults';

export interface EmailColorPalette {
  /** White or brand background_color — default light section bg */
  surface: string;
  /** Whisper of primary hue (~97% L) — alternate light section bg */
  surfaceAlt: string;
  /** Visible soft tint (~93% L) — feature / highlight section bg */
  accentLight: string;
  /** Brand primary as-is — CTA buttons, headings, key accents */
  primary: string;
  /** Text / button colour on primary-coloured backgrounds — contrast-checked */
  onPrimary: string;
  /** Deep dark from primary hue (~11% L) — dramatic dark sections */
  primaryDark: string;
  /** Text / button colour on dark-bg sections — contrast-checked */
  onDark: string;
  /**
   * Small accents (links, dividers, highlight borders): brand secondary_color
   * when provided, otherwise a deeper shade of the primary's own hue. Never a
   * hue the brand doesn't use.
   */
  accent: string;
  /** Text / button colour on accent-coloured backgrounds — contrast-checked */
  onAccent: string;
  /**
   * Accent hue locked to the same near-black lightness as primaryDark —
   * exists purely so two-tone "duotone" gradients (hero fallback, photo
   * overlays) can blend primaryDark + accentDark and stay uniformly dark
   * end-to-end, guaranteeing light text stays legible across the whole
   * gradient instead of only at one end.
   */
  accentDark: string;
  /** Default body text */
  bodyText: string;
  /**
   * The brand colour as it should fill a large area (the one closing band). A loud, fully saturated
   * primary is calmed (less saturation, a steadier lightness) so a full-width block reads rich rather than
   * neon; a quiet primary is used as it is. Text on it (`onBand`) clears WCAG AA 4.5:1.
   */
  band: string;
  onBand: string;
  /**
   * The button fill: the brand colour, moved along its own hue only as far as needed so the label on it
   * clears 4.5:1 and the button itself stands out from the page at 3:1 (WCAG non-text contrast). A pastel
   * or pale primary becomes a deeper shade of itself instead of a washed-out button.
   */
  button: string;
  onButton: string;
  /** Colour temperature of the brand colour, used to keep photos and tints in the same light. */
  temperature: 'warm' | 'cool' | 'neutral';
  /** How the accent relates to the primary: the harmony the palette uses. */
  harmony: 'monochrome' | 'analogous' | 'muted-complementary';
}

// ─── Colour math helpers ──────────────────────────────────────────────────────

function hexToHsl(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  const r = parseInt(c.slice(0, 2), 16) / 255;
  const g = parseInt(c.slice(2, 4), 16) / 255;
  const b = parseInt(c.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
      case g: h = ((b - r) / d + 2) / 6; break;
      case b: h = ((r - g) / d + 4) / 6; break;
    }
  }
  return [h * 360, s * 100, l * 100];
}

function hslToHex(h: number, s: number, l: number): string {
  h /= 360; s /= 100; l /= 100;
  let r: number, g: number, b: number;

  if (s === 0) {
    r = g = b = l;
  } else {
    const hue2rgb = (p: number, q: number, t: number): number => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }

  const toHex = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/** Moves `color` along its own hue (lighter or darker) until `ok` holds, or returns null if no lightness works. */
function shiftUntil(color: string, ok: (c: string) => boolean, direction: 'darker' | 'lighter'): string | null {
  if (ok(color)) return color;
  const [h, s, l] = hexToHsl(color);
  for (let step = 1; step <= 40; step++) {
    const next = direction === 'darker' ? l - step * 2 : l + step * 2;
    if (next < 4 || next > 96) break;
    const c = hslToHex(h, s, next);
    if (ok(c)) return c;
  }
  return null;
}

/** Warm (reds, oranges, yellows, earthy browns), cool (greens into blues and violets) or neutral (greys, near-blacks). */
export function colorTemperature(hex: string): 'warm' | 'cool' | 'neutral' {
  const [h, s, l] = hexToHsl(hex);
  // A colour with hardly any chroma reads as neutral, whatever its nominal hue.
  if (s < 12 || l < 8 || l > 95 || s * Math.min(l, 100 - l) / 50 < 6) return 'neutral';
  return h < 75 || h >= 330 ? 'warm' : 'cool';
}

function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

function isValidHex(hex: string | null | undefined): hex is string {
  return typeof hex === 'string' && /^#[0-9A-Fa-f]{6}$/.test(hex);
}

/** Picks whichever of white or near-black clears more contrast against `bg` — guarantees readable text regardless of how light or dark the brand colour is. */
function readableTextOn(bg: string): string {
  const white = '#ffffff';
  const dark = '#1a1a1a';
  const whiteRatio = contrastRatio(bg, white) ?? 0;
  const darkRatio = contrastRatio(bg, dark) ?? 0;
  return whiteRatio >= darkRatio ? white : dark;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Build a complete email colour palette from brand colours.
 *
 * @param primaryColor   Brand primary hex (e.g. "#1a1a1a")
 * @param backgroundColor Brand background hex or null
 * @param secondaryColor Brand secondary hex or null — becomes the `accent` role when valid
 */
export function buildEmailPalette(
  primaryColor: string,
  backgroundColor: string | null,
  secondaryColor: string | null = null,
): EmailColorPalette {
  const primary = isValidHex(primaryColor) ? primaryColor : DEFAULT_PRIMARY_COLOR;
  const [h, s] = hexToHsl(primary);

  // surface: use brand background when provided, otherwise pure white
  const surface = isValidHex(backgroundColor) ? backgroundColor : '#ffffff';

  // surfaceAlt: sameH, desaturated to a whisper, very high lightness
  const surfaceAlt = hslToHex(h, Math.min(s * 0.3, 22), 97);

  // accentLight: visible but soft — for feature cards and highlight rows
  const accentLight = hslToHex(h, Math.min(s * 0.4, 34), 92);

  // primaryDark: deep brand-hued dark — feels intentional, not generic charcoal
  const primaryDark = hslToHex(h, Math.min(s * 0.55, 42), 11);

  // accent: the brand's own secondary colour when it has one. Without one, a deeper shade of the primary's own
  // hue, never an invented second hue: a colour the brand doesn't use (the old split-complementary pick) is the
  // quickest way to make an email look machine-made rather than on-brand.
  const [, , l] = hexToHsl(primary);
  const [accentH, accentS] = isValidHex(secondaryColor) ? hexToHsl(secondaryColor) : [h, s];
  const accent = isValidHex(secondaryColor)
    ? secondaryColor
    : hslToHex(h, s, l > 55 ? Math.max(28, l - 30) : Math.max(18, l - 12));

  // accentDark: same hue as accent, pinned to primaryDark's near-black lightness —
  // lets duotone gradients blend primaryDark + accentDark while staying uniformly
  // dark, so light (ON_DARK) text stays legible across the entire gradient.
  const accentDark = hslToHex(accentH, Math.min(accentS * 0.6, 40), 13);

  // ── Aesthetic colour theory ────────────────────────────────────────────────
  // Harmony: no secondary = monochrome (tints and shades of one hue). A secondary within 45° = analogous.
  // A secondary further round the wheel is kept but muted, so two strong hues don't fight for attention.
  let finalAccent = accent;
  let harmony: EmailColorPalette['harmony'] = 'monochrome';
  if (isValidHex(secondaryColor)) {
    const dist = hueDistance(h, accentH);
    const secondaryVivid = accentS > 25;
    if (!secondaryVivid || dist <= 45) {
      harmony = secondaryVivid ? 'analogous' : 'monochrome';
    } else {
      harmony = 'muted-complementary';
      const [, , al] = hexToHsl(secondaryColor);
      // Muted, not changed: same hue, about two-thirds of its saturation, so it stays the brand's own colour.
      if (accentS > 55 && s > 35) finalAccent = hslToHex(accentH, accentS * 0.65, al);
    }
  }

  // Band: a large area of a loud colour is the fastest way to look cheap. Calm very saturated, mid-light
  // colours (saturation above 75%) before they fill a whole block; dark and quiet colours stay as they are.
  const calmed = s > 75 && l > 30 && l < 70 ? hslToHex(h, 62, Math.min(Math.max(l, 36), 48)) : primary;
  const band = shiftUntil(calmed, (c) => (contrastRatio(c, readableTextOn(c)) ?? 0) >= 4.5, 'darker') ?? primary;
  const onBand = readableTextOn(band);

  // Button: label at 4.5:1 and the button at 3:1 against the page, moving along the brand's own hue.
  const pageLight = (contrastRatio(surface, '#ffffff') ?? 1) < (contrastRatio(surface, '#000000') ?? 1);
  const buttonOk = (c: string) =>
    (contrastRatio(c, readableTextOn(c)) ?? 0) >= 4.5 && (contrastRatio(c, surface) ?? 0) >= 3;
  // A pale primary (pastel) is deepened as a dusty shade of itself, not a fully saturated one.
  const buttonBase = l > 70 ? hslToHex(h, Math.min(s, 55), l) : primary;
  const button = shiftUntil(buttonBase, buttonOk, pageLight ? 'darker' : 'lighter')
    ?? shiftUntil(buttonBase, buttonOk, pageLight ? 'lighter' : 'darker')
    ?? (pageLight ? '#1a1a1a' : '#ffffff');

  return {
    surface,
    surfaceAlt,
    accentLight,
    primary,
    onPrimary: readableTextOn(primary),
    primaryDark,
    onDark: readableTextOn(primaryDark),
    accent: finalAccent,
    onAccent: readableTextOn(finalAccent),
    accentDark,
    bodyText: '#1a1a1a',
    band,
    onBand,
    button,
    onButton: readableTextOn(button),
    temperature: colorTemperature(primary),
    harmony,
  };
}
