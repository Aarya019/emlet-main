/**
 * GET /api/email-bg?src=<photo>&tint=<css>&w=600 — a background photo with its tint drawn in, as a PNG.
 *
 * Only for Outlook on Windows: it can show a block's background photo through VML (see outlook-vml.ts) but not
 * the see-through tint over it that keeps white text readable, so the sent email points Outlook here. Only photos
 * from Emlet's own image hosts are copied (bg-photo.ts). The result is cached by the CDN for a year.
 */
import { ImageResponse } from 'next/og';
import React from 'react';
import { cleanTint, tintablePhoto } from '@/lib/email/bg-photo';
import { parseImageSize } from '@/lib/email/image-size';

const MAX_BYTES = 12 * 1024 * 1024;
const TIMEOUT_MS = 8000;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const src = url.searchParams.get('src') ?? '';
  if (!tintablePhoto(src)) return new Response('Not found', { status: 404 });
  const tint = cleanTint(url.searchParams.get('tint'));
  const width = Math.min(1200, Math.max(100, Math.round(Number(url.searchParams.get('w')) || 600)));

  let bytes: Uint8Array;
  let type: string;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(src, {
      headers: { Accept: 'image/jpeg,image/png;q=0.9' },
      redirect: 'error',
      signal: controller.signal,
    });
    if (!res.ok) return new Response('Not found', { status: 404 });
    if (Number(res.headers.get('content-length') ?? 0) > MAX_BYTES) return new Response('Too large', { status: 413 });
    bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length > MAX_BYTES) return new Response('Too large', { status: 413 });
  } catch {
    return new Response('Photo unavailable', { status: 502 });
  } finally {
    clearTimeout(timer);
  }
  // The renderer reads JPEG and PNG.
  if (bytes[0] === 0xff && bytes[1] === 0xd8) type = 'image/jpeg';
  else if (bytes[0] === 0x89 && bytes[1] === 0x50) type = 'image/png';
  else return new Response('Unsupported image', { status: 415 });

  const size = parseImageSize(bytes);
  if (!size || !size.width || !size.height) return new Response('Unsupported image', { status: 415 });
  const height = Math.min(1600, Math.max(40, Math.round((width * size.height) / size.width)));

  const photo = `data:${type};base64,${Buffer.from(bytes).toString('base64')}`;
  const fill = { position: 'absolute' as const, top: 0, left: 0, width, height };
  return new ImageResponse(
    React.createElement('div', { style: { display: 'flex', position: 'relative', width, height } },
      React.createElement('img', { src: photo, width, height, style: { ...fill, objectFit: 'cover' } }),
      tint
        ? React.createElement('div', { style: { ...fill, ...(/^linear-gradient/i.test(tint) ? { backgroundImage: tint } : { backgroundColor: tint }) } })
        : null,
    ),
    { width, height, headers: { 'Cache-Control': 'public, max-age=31536000, immutable' } },
  );
}
