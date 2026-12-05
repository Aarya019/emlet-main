/**
 * Aesthetic colour theory for generated emails: the deterministic part lives in `buildEmailPalette`
 * (band, button, harmony, temperature); this file holds the two pieces that depend on the request:
 * a restrained brand colour for an email with no brand, chosen by industry and mood, and the short
 * COLOUR THEORY section of the generation prompt that explains the palette so the model's own choices
 * (photo keywords, which blocks get the tint) agree with it.
 */

import type { EmailColorPalette } from './palette';
import { DEFAULT_PRIMARY_COLOR } from './defaults';

/**
 * Deep, quiet colours for an email with no brand, by the kind of business the request describes.
 * Every one is dark enough for white button text (WCAG AA), low in saturation so it reads elegant rather
 * than loud, and none is purple. Order matters: the first match wins.
 */
const NO_BRAND_TONES: { test: RegExp; color: string; name: string }[] = [
  { test: /\b(wine|winery|vineyard|cocktail|bar|whisky|whiskey|spirits)\b/i, color: '#5b2a30', name: 'oxblood' },
  { test: /\b(coffee|caf[eé]|espresso|roast(?:er|ery)?|bakery|bake|patisserie|chocolate|tea room)\b/i, color: '#4a3429', name: 'espresso brown' },
  { test: /\b(restaurant|bistro|kitchen|dinner|menu|chef|pizza|trattoria)\b/i, color: '#7a3b2a', name: 'terracotta' },
  { test: /\b(florist|flowers?|garden|plants?|nursery|organic|wellness|spa|yoga|pilates|retreat|skincare|herbal)\b/i, color: '#43574a', name: 'deep sage' },
  { test: /\b(travel|hotel|resort|ocean|sea|beach|surf|sailing|island)\b/i, color: '#2c5560', name: 'deep teal' },
  { test: /\b(jewell?ery|fashion|boutique|beauty|perfume|fragrance|ceramics?|pottery|interiors?|furniture|home ?ware)\b/i, color: '#6b5144', name: 'warm clay' },
  { test: /\b(software|saas|app|tech|startup|ai|finance|bank|law|legal|consult(?:ing|ancy)|agency|b2b|security)\b/i, color: '#2e3d4f', name: 'slate blue' },
  { test: /\b(book(?:shop|store)?|library|stationery|paper|print|journal|newsletter|magazine)\b/i, color: '#3a4a3f', name: 'forest ink' },
];

/** The brand colour to use when there is no brand: a quiet tone that suits the business, else near-black ink. */
export function noBrandPrimary(request: string): { color: string; name: string } {
  const hit = NO_BRAND_TONES.find((t) => t.test.test(request));
  return hit ? { color: hit.color, name: hit.name } : { color: DEFAULT_PRIMARY_COLOR, name: 'near-black ink' };
}

const PHOTO_LIGHT: Record<EmailColorPalette['temperature'], string> = {
  warm: 'warm natural light, wood, linen, clay, brass, golden-hour tones',
  cool: 'soft daylight, stone, glass, pale linen, sage and blue-grey tones',
  neutral: 'soft natural light, white, stone and muted neutral tones',
};

const HARMONY_NOTE: Record<EmailColorPalette['harmony'], string> = {
  monochrome: 'monochrome: one hue in tints and shades, everything else neutral',
  analogous: 'analogous: the brand colour and a neighbouring hue, both used sparingly',
  'muted-complementary': 'muted complementary: the accent sits across the wheel, so it is muted and kept to small details',
};

/** The COLOUR THEORY part of the system prompt. Short on purpose: the palette code already enforces the rules. */
export function colourTheoryPrompt(palette: EmailColorPalette): string {
  return `COLOUR THEORY — the palette above was built for an elegant, restrained email; keep your choices in step with it:
- 60-30-10: about 60% page colour (white space, SURFACE_ALT), 30% text and photos, 10% brand colour (buttons and the one closing band). Never more colour than that; restraint is what makes it look expensive.
- Harmony: ${HARMONY_NOTE[palette.harmony]}. Never introduce a hue that is not in the palette.
- Temperature: the brand colour is ${palette.temperature}. Pick photo keywords in the same light so photos and colour feel like one family: ${PHOTO_LIGHT[palette.temperature]}. Avoid neon, oversaturated or heavily filtered photos.
- Contrast: every text and button colour in the palette already meets WCAG AA (4.5:1). Don't put text on a photo except the hero case in the COLOURS rules.
- Quiet over loud: no rainbow of tints, no coloured headings, no coloured text for emphasis; emphasis comes from size, weight and space.`;
}
