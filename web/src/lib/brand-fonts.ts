import { createClient } from '@/lib/supabase/server';
import { resolveFontName, styleStartFonts } from '@/lib/email/renderer';
import type { BrandProfile } from '@/lib/db/types';
import type { GeneratedEmail } from '@/lib/ai/claude';

/** A font name the renderer offers, or null. A font Emlet no longer offers becomes the closest one that works in every inbox. */
export function validFont(name: unknown): string | null {
  return resolveFontName(name);
}

/** The brand kit's font pairing, if the brand has one. A brand with only one font uses it for both. */
export function brandFontPairing(brand: Pick<BrandProfile, 'heading_font' | 'body_font'> | null | undefined): { heading: string; body: string } | null {
  const heading = validFont(brand?.heading_font);
  const body = validFont(brand?.body_font);
  if (!heading && !body) return null;
  return { heading: heading ?? body!, body: body ?? heading! };
}

/**
 * Starts a new email in the brand's fonts, unless it already has a pairing of its own.
 * With no brand fonts, it starts in the design style's email-safe pair, so a new email
 * never depends on a web font that Outlook and Gmail don't load.
 */
export function withBrandFonts<T extends GeneratedEmail>(email: T, brand: BrandProfile | null | undefined, style?: string): T {
  if (email.fontPairing) return email;
  const pairing = brandFontPairing(brand) ?? (style ? styleStartFonts(style, email.fontVariant) : null);
  if (!pairing) return email;
  return { ...email, fontPairing: pairing, fontVariant: undefined };
}

/**
 * Saves a brand's fonts in their own update, so the rest of the brand still saves before the
 * brand-kit database update (supabase/migrations/20261204_brand_kit_fonts.sql) has been run.
 * Returns false when the fonts couldn't be stored.
 */
export async function saveBrandFonts(id: string, userId: string, headingFont: unknown, bodyFont: unknown): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase
    .from('brand_profiles')
    .update({ heading_font: validFont(headingFont), body_font: validFont(bodyFont) })
    .eq('id', id)
    .eq('user_id', userId);
  if (error) {
    console.error('Error saving brand fonts (has the brand kit migration run?):', error);
    return false;
  }
  return true;
}

export const BRAND_FONTS_NOT_SAVED =
  "Your brand was saved, but its fonts weren't: brand fonts need a one-time database update before they can be stored.";
