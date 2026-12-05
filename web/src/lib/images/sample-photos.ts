/**
 * The sample photos a new block starts with, so an added image block shows a calm, finished-looking photo
 * instead of an empty grey box. Quiet, people-free still lifes in soft light that suit almost any brand;
 * the user swaps them for their own.
 */
export const SAMPLE_PHOTO_QUERIES = {
  wide: [
    'ceramic vase with dried flowers on linen table',
    'coffee cup on wooden table by window light',
    'minimal living room with armchair and morning light',
    'stone and linen still life soft shadows',
  ],
  square: [
    'ceramic mug on wooden table',
    'folded linen towels neutral tones',
    'small plant in clay pot',
    'handmade soap on stone dish',
  ],
} as const;

export interface SamplePhotos {
  /** Landscape photos: hero, video thumbnail. */
  wide: string[];
  /** Square photos: gallery, image + text, products. */
  square: string[];
}

/** Fills the empty image slots of a newly added block with sample photos. Slots that already have an image are kept. */
export function withSamplePhotos<T extends {
  type: string;
  imageUrl?: string;
  images?: Array<{ url: string; alt: string }>;
  products?: Array<{ imageUrl?: string }>;
}>(section: T, photos: SamplePhotos | null): T {
  if (!photos) return section;
  const wide = (i: number) => photos.wide.length ? photos.wide[i % photos.wide.length] : '';
  const square = (i: number) => photos.square.length ? photos.square[i % photos.square.length] : '';
  const out = { ...section };
  if (['hero', 'video'].includes(section.type) && !out.imageUrl) out.imageUrl = wide(0);
  if (section.type === 'image-text' && !out.imageUrl) out.imageUrl = square(0);
  if ((section.type === 'gallery' || section.type === 'image-block') && out.images) {
    out.images = out.images.map((img, i) => (img.url ? img : { ...img, url: square(i) }));
  }
  if (section.type === 'product' && out.products) {
    out.products = out.products.map((p, i) => (p.imageUrl ? p : { ...p, imageUrl: square(i + 1) }));
  }
  return out;
}
