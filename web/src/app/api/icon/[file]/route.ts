/**
 * GET /api/icon/rocket.png?color=%23e4572e&size=96 — a block icon (Phosphor, from Iconify) as a PNG.
 *
 * Emails used to link Iconify's SVG straight in, but Gmail and Outlook for Windows don't show SVG images, so
 * feature, stats and column icons vanished there. Sent and exported emails now point here instead. The SVG is
 * fetched once and cached (Next.js data cache), and the PNG is cached by the CDN for a year, so each icon in
 * each colour and size is drawn once.
 */
import { ImageResponse } from 'next/og';
import React from 'react';

const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COLOR = /^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const name = file.replace(/\.png$/i, '');
  if (!NAME.test(name) || name.length > 60) return new Response('Not found', { status: 404 });

  const url = new URL(request.url);
  const rawColor = url.searchParams.get('color') ?? '#000000';
  const color = COLOR.test(rawColor) ? (rawColor.startsWith('#') ? rawColor : `#${rawColor}`) : '#000000';
  const size = Math.min(256, Math.max(16, Math.round(Number(url.searchParams.get('size')) || 64)));

  const svgUrl = `https://api.iconify.design/ph/${name}.svg?color=${encodeURIComponent(color)}&width=${size}&height=${size}`;
  let svg: string;
  try {
    const res = await fetch(svgUrl, { next: { revalidate: 60 * 60 * 24 * 30 } });
    if (!res.ok) return new Response('Not found', { status: 404 });
    svg = await res.text();
  } catch {
    return new Response('Icon service unavailable', { status: 502 });
  }
  if (!/^\s*<svg[\s>]/i.test(svg)) return new Response('Not found', { status: 404 });

  const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  return new ImageResponse(React.createElement('img', { src, width: size, height: size }), {
    width: size,
    height: size,
    headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
  });
}
