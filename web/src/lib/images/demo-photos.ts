/** The photos the homepage's demo emails ask for: one search each, kept free of people so no faces appear. */
export const DEMO_PHOTO_QUERIES = {
  'cafe-hero': { query: 'croissants pastries bakery', orientation: 'landscape' },
  'clothing-hero': { query: 'folded sweaters autumn clothing', orientation: 'landscape' },
  'clothing-1': { query: 'flannel shirt flat lay', orientation: 'square' },
  'clothing-2': { query: 'corduroy trousers', orientation: 'square' },
  'clothing-3': { query: 'knit beanie hat', orientation: 'square' },
  'gym-hero': { query: 'dumbbells rack gym', orientation: 'landscape' },
  'bookshop-hero': { query: 'bookshop shelves books', orientation: 'landscape' },
} as const;

export type DemoPhotoKey = keyof typeof DEMO_PHOTO_QUERIES;

export interface DemoPhoto {
  src: string;
  alt: string;
  photographer: string;
  photographerUrl: string;
  pexelsUrl: string;
}

export type DemoPhotos = Partial<Record<DemoPhotoKey, DemoPhoto>>;
