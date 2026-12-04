/**
 * GET /api/demo-photos — real photos for the homepage's scripted demo emails, from Pexels with Emlet's own key.
 * Each search is cached for a day (Next.js data cache) and the response by the CDN, so the homepage costs Pexels a
 * handful of requests a day. Missing key or a failed search: that photo is left out and the demo shows its drawing.
 */
import { NextResponse } from 'next/server';
import { DEMO_PHOTO_QUERIES, type DemoPhoto, type DemoPhotoKey, type DemoPhotos } from '@/lib/images/demo-photos';

export const dynamic = 'force-dynamic';

// Photos whose description mentions a person are skipped, so the demo shows products and places, not faces.
const PEOPLE = /\b(man|men|woman|women|person|people|girl|boy|child|kid|lady|guy|portrait|face|smiling|couple|model|hands?)\b/i;

interface PexelsPhoto {
  id: number;
  url: string;
  alt: string;
  photographer: string;
  photographer_url: string;
  src: { large: string; medium: string };
}

async function search(key: DemoPhotoKey, apiKey: string): Promise<DemoPhoto | null> {
  const { query, orientation } = DEMO_PHOTO_QUERIES[key];
  const params = new URLSearchParams({ query, orientation, per_page: '20', page: '1' });
  try {
    const res = await fetch(`https://api.pexels.com/v1/search?${params}`, {
      headers: { Authorization: apiKey },
      next: { revalidate: 86400 },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { photos?: PexelsPhoto[] };
    const photo = (data.photos ?? []).find(p => p.alt && !PEOPLE.test(p.alt)) ?? null;
    if (!photo) return null;
    return {
      src: orientation === 'square' ? photo.src.medium : photo.src.large,
      alt: photo.alt,
      photographer: photo.photographer,
      photographerUrl: photo.photographer_url,
      pexelsUrl: photo.url,
    };
  } catch {
    return null;
  }
}

export async function GET() {
  const apiKey = process.env.PEXELS_API_KEY;
  const photos: DemoPhotos = {};
  if (apiKey) {
    const keys = Object.keys(DEMO_PHOTO_QUERIES) as DemoPhotoKey[];
    const found = await Promise.all(keys.map(k => search(k, apiKey)));
    keys.forEach((k, i) => { if (found[i]) photos[k] = found[i]!; });
  }
  const complete = Object.keys(photos).length > 0;
  return NextResponse.json(photos, {
    headers: {
      // A good answer is cached by the CDN for a day; an empty one only briefly, so a fixed key shows up soon.
      'Cache-Control': complete
        ? 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'
        : 'public, max-age=60, s-maxage=300',
    },
  });
}
