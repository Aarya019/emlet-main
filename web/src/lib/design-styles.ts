import type { DesignStyle } from '@/lib/db/types';

/**
 * The four design styles people can pick. Each maps to an existing renderer
 * style, so nothing about how emails are built changes:
 *   Clean minimal -> minimalist, Bold modern -> bauhaus,
 *   Warm classic -> retro, Elegant -> editorial.
 * The other styles (simple, brutalist, cyberpunk, handwritten) are no longer
 * offered, but emails saved with them still open and render as before.
 */
export const OFFERED_STYLES: { value: DesignStyle; label: string; desc: string }[] = [
  { value: 'minimalist', label: 'Clean minimal', desc: 'Lots of white space, clean fonts, simple layout' },
  { value: 'bauhaus', label: 'Bold modern', desc: 'Big confident headings and strong shapes in your colours' },
  { value: 'retro', label: 'Warm classic', desc: 'Warm tones, classic serif headings, friendly feel' },
  { value: 'editorial', label: 'Elegant', desc: 'Refined serif type with a calm, magazine-like layout' },
];

export const OFFERED_STYLE_VALUES: DesignStyle[] = OFFERED_STYLES.map(s => s.value);

const RETIRED_STYLE_LABELS: Partial<Record<DesignStyle, string>> = {
  simple: 'Simple',
  brutalist: 'Brutalist',
  cyberpunk: 'Cyberpunk',
  handwritten: 'Handwritten',
};

/** Closest offered style for each retired one, used when a new email asks for a retired style. */
const CLOSEST_OFFERED: Partial<Record<DesignStyle, DesignStyle>> = {
  simple: 'minimalist',
  brutalist: 'bauhaus',
  cyberpunk: 'bauhaus',
  handwritten: 'retro',
};

export function isOfferedStyle(style: unknown): style is DesignStyle {
  return typeof style === 'string' && (OFFERED_STYLE_VALUES as string[]).includes(style);
}

/** Picks the style for a NEW email: an offered style as is, a retired one's closest match, else Clean minimal. */
export function toOfferedStyle(style: unknown): DesignStyle {
  if (isOfferedStyle(style)) return style;
  if (typeof style === 'string' && CLOSEST_OFFERED[style as DesignStyle]) return CLOSEST_OFFERED[style as DesignStyle]!;
  return 'minimalist';
}

/** Display name for any style, offered or retired. */
export function styleLabel(style: string): string {
  const offered = OFFERED_STYLES.find(s => s.value === style);
  if (offered) return offered.label;
  return RETIRED_STYLE_LABELS[style as DesignStyle] ?? (style.charAt(0).toUpperCase() + style.slice(1));
}
