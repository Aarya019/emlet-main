/**
 * GET /api/sample-photos — the photos a newly added image block starts with (see lib/images/sample-photos.ts),
 * from Pexels with Emlet's own key, through the same ranked search the email generator uses. Each search is
 * cached for a day (Next.js data cache) and the answer by the CDN, so this costs Pexels a handful of requests a
 * day. Missing key or failed searches: the lists come back empty and blocks start without a photo, as before.
 */
import { NextResponse } from 'next/server';
import { batchFetchPexelsImages } from '@/lib/images/pexels';
import { SAMPLE_PHOTO_QUERIES, type SamplePhotos } from '@/lib/images/sample-photos';

export const dynamic = 'force-dynamic';

export async function GET() {
  const photos: SamplePhotos = { wide: [], square: [] };
  if (process.env.PEXELS_API_KEY) {
    const found = await batchFetchPexelsImages([
      ...SAMPLE_PHOTO_QUERIES.wide.map(keyword => ({ keyword, orientation: 'landscape' as const })),
      ...SAMPLE_PHOTO_QUERIES.square.map(keyword => ({ keyword, orientation: 'square' as const })),
    ]);
    photos.wide = SAMPLE_PHOTO_QUERIES.wide.map(k => found[k]).filter((u): u is string => !!u);
    photos.square = SAMPLE_PHOTO_QUERIES.square.map(k => found[k]).filter((u): u is string => !!u);
  }
  const complete = photos.wide.length > 0 && photos.square.length > 0;
  return NextResponse.json(photos, {
    headers: {
      'Cache-Control': complete
        ? 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'
        : 'public, max-age=60, s-maxage=300',
    },
  });
}
