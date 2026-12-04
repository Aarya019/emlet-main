'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { DemoPhoto, DemoPhotoKey, DemoPhotos } from '@/lib/images/demo-photos';

/**
 * The homepage's scripted demo: four pre-made emails built from the same kinds of blocks Emlet's editor
 * makes (header, hero, text, products, coupon, event details, button, footer). Nothing here calls the AI;
 * it is a fixed script, so it is instant and always looks right. Photos come from Pexels (/api/demo-photos);
 * until they load, or if they don't, each picture falls back to a drawing. The emails' own colours are the businesses' brand colours, not the site's theme.
 */

export type DemoBlock =
  | { kind: 'header'; name: string; tagline?: string }
  | { kind: 'hero'; eyebrow?: string; heading: string; art: 'cup' | 'shirt' | 'dumbbell' | 'book'; photo?: DemoPhotoKey }
  | { kind: 'text'; text: string }
  | { kind: 'products'; items: Array<{ name: string; price: string; oldPrice?: string; swatch: string; photo?: DemoPhotoKey }> }
  | { kind: 'coupon'; label: string; code: string; note: string }
  | { kind: 'event'; rows: Array<[string, string]> }
  | { kind: 'stats'; items: Array<[string, string]> }
  | { kind: 'button'; text: string }
  | { kind: 'footer'; address: string };

export interface DemoEmail {
  id: string;
  label: string;
  prompt: string;
  subject: string;
  theme: { bg: string; card: string; ink: string; muted: string; accent: string; onAccent: string; soft: string; headingFont: string; bodyFont: string };
  blocks: DemoBlock[];
}

export const DEMO_EMAILS: DemoEmail[] = [
  {
    id: 'cafe',
    label: 'Café',
    prompt: 'Weekend brunch promo for my café, 20% off pastries before 11am',
    subject: 'Brunch is better before 11 ☕',
    theme: { bg: '#f6efe6', card: '#fffaf3', ink: '#3b2618', muted: '#7a5c48', accent: '#b4532a', onAccent: '#ffffff', soft: '#f1dfcc', headingFont: 'Georgia, "Times New Roman", serif', bodyFont: 'Arial, Helvetica, sans-serif' },
    blocks: [
      { kind: 'header', name: 'Brew & Bloom', tagline: 'Café · Bakery' },
      { kind: 'hero', eyebrow: 'This weekend only', heading: 'Brunch is better before 11', art: 'cup', photo: 'cafe-hero' },
      { kind: 'text', text: 'Fresh croissants, cinnamon knots and our new cardamom bun, straight from the oven. Come early and the pastries are on us, well, 20% of them.' },
      { kind: 'coupon', label: '20% off all pastries', code: 'EARLYBIRD', note: 'Sat & Sun, before 11am' },
      { kind: 'button', text: 'See the weekend menu' },
      { kind: 'footer', address: 'Brew & Bloom · 14 Mill Lane, Bristol' },
    ],
  },
  {
    id: 'clothing',
    label: 'Clothing shop',
    prompt: 'Launch our autumn collection with three bestsellers and a free shipping note',
    subject: 'The autumn edit is here',
    theme: { bg: '#eef0ec', card: '#ffffff', ink: '#1f2a24', muted: '#5f6b63', accent: '#2f5d4a', onAccent: '#ffffff', soft: '#e3e9e4', headingFont: '"Helvetica Neue", Arial, sans-serif', bodyFont: '"Helvetica Neue", Arial, sans-serif' },
    blocks: [
      { kind: 'header', name: 'NORTHWIND', tagline: 'Supply Co.' },
      { kind: 'hero', eyebrow: 'New season', heading: 'The autumn edit is here', art: 'shirt', photo: 'clothing-hero' },
      { kind: 'products', items: [
        { name: 'Wool overshirt', price: '$89', swatch: '#8a5a3b', photo: 'clothing-1' },
        { name: 'Cord trousers', price: '$64', oldPrice: '$80', swatch: '#5b6b4a', photo: 'clothing-2' },
        { name: 'Knit beanie', price: '$22', swatch: '#c08a3e', photo: 'clothing-3' },
      ] },
      { kind: 'text', text: 'Free shipping on every order over $50, and free returns for 30 days.' },
      { kind: 'button', text: 'Shop the collection' },
      { kind: 'footer', address: 'Northwind Supply Co. · 210 Harbor St, Portland' },
    ],
  },
  {
    id: 'gym',
    label: 'Gym',
    prompt: "Win back members who haven't visited in a month with a free class",
    subject: 'We saved you a spot, Sam',
    theme: { bg: '#101214', card: '#181b1f', ink: '#f4f5f6', muted: '#a3a9b0', accent: '#d4ff3a', onAccent: '#101214', soft: '#22262b', headingFont: 'Impact, "Arial Black", sans-serif', bodyFont: 'Arial, Helvetica, sans-serif' },
    blocks: [
      { kind: 'header', name: 'PULSE', tagline: 'Fitness Studio' },
      { kind: 'hero', eyebrow: 'Hey Sam, we miss you', heading: 'Your next class is on us', art: 'dumbbell', photo: 'gym-hero' },
      { kind: 'stats', items: [['42', 'classes a week'], ['6am', 'first session'], ['0', 'joining fee']] },
      { kind: 'text', text: 'Pick any class this month, HIIT, spin or yoga, and bring a friend. No catch, just come back.' },
      { kind: 'button', text: 'Book my free class' },
      { kind: 'footer', address: 'Pulse Fitness · 88 King St, Manchester' },
    ],
  },
  {
    id: 'bookshop',
    label: 'Bookshop',
    prompt: 'Invite customers to an author signing next Friday evening, free entry',
    subject: "You're invited: an evening with Maya Okafor",
    theme: { bg: '#efe9f2', card: '#ffffff', ink: '#2a2035', muted: '#695d75', accent: '#5b3c88', onAccent: '#ffffff', soft: '#ece4f3', headingFont: 'Georgia, "Times New Roman", serif', bodyFont: 'Georgia, "Times New Roman", serif' },
    blocks: [
      { kind: 'header', name: 'Paper Lantern', tagline: 'Books & Coffee' },
      { kind: 'hero', eyebrow: 'Author evening', heading: 'Meet Maya Okafor', art: 'book', photo: 'bookshop-hero' },
      { kind: 'text', text: "Maya reads from her new novel, The Salt Orchard, then signs copies. There's wine, there's cake, and entry is free." },
      { kind: 'event', rows: [['When', 'Friday, 7pm'], ['Where', 'Paper Lantern, upstairs'], ['Entry', 'Free, save a seat']] },
      { kind: 'button', text: 'Save my seat' },
      { kind: 'footer', address: 'Paper Lantern Books · 3 Abbey Row, Edinburgh' },
    ],
  },
];

// One request per page load, shared by every demo email on the page.
let photosRequest: Promise<DemoPhotos> | null = null;
function loadDemoPhotos(): Promise<DemoPhotos> {
  photosRequest ??= fetch('/api/demo-photos')
    .then(r => (r.ok ? (r.json() as Promise<DemoPhotos>) : {}))
    .catch(() => ({}));
  return photosRequest;
}

/** The demo's Pexels photos, once loaded; empty until then. */
export function useDemoPhotos(): DemoPhotos {
  const [photos, setPhotos] = useState<DemoPhotos>({});
  useEffect(() => {
    let live = true;
    loadDemoPhotos().then(p => { if (live) setPhotos(p); });
    return () => { live = false; };
  }, []);
  return photos;
}

/** The photos an email uses, for its credit line. */
export function photosIn(email: DemoEmail, photos: DemoPhotos): DemoPhoto[] {
  const keys = email.blocks.flatMap(b =>
    b.kind === 'hero' ? [b.photo] : b.kind === 'products' ? b.items.map(i => i.photo) : [],
  );
  const seen = new Set<string>();
  return keys.flatMap(k => {
    const p = k ? photos[k] : undefined;
    if (!p || seen.has(p.photographer)) return [];
    seen.add(p.photographer);
    return [p];
  });
}

/** A photo that fades in over its fallback once loaded, and keeps the fallback if it fails. */
function Photo({ photo, height, radius = 0, fallback }: { photo?: DemoPhoto; height: number; radius?: number; fallback: ReactNode }) {
  const [state, setState] = useState<'loading' | 'ok' | 'failed'>('loading');
  const show = photo && state !== 'failed';
  return (
    <div style={{ position: 'relative', height, borderRadius: radius, overflow: 'hidden' }}>
      {(!show || state === 'loading') && <div style={{ position: 'absolute', inset: 0 }}>{fallback}</div>}
      {show && (
        // eslint-disable-next-line @next/next/no-img-element -- a Pexels CDN image, sized by Pexels
        <img
          src={photo.src}
          alt={photo.alt}
          loading="lazy"
          decoding="async"
          onLoad={() => setState('ok')}
          onError={() => setState('failed')}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: state === 'ok' ? 1 : 0, transition: 'opacity 400ms ease' }}
        />
      )}
    </div>
  );
}

function Art({ art, color, soft }: { art: 'cup' | 'shirt' | 'dumbbell' | 'book'; color: string; soft: string }) {
  const common = { fill: 'none', stroke: color, strokeWidth: 3, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg viewBox="0 0 120 80" className="h-full w-full" aria-hidden>
      <circle cx="60" cy="42" r="30" fill={soft} />
      {art === 'cup' && (<g {...common}>
        <path d="M40 34h34v14a14 14 0 0 1-14 14h-6a14 14 0 0 1-14-14z" fill={color} fillOpacity={0.12} />
        <path d="M74 38h4a6 6 0 0 1 0 12h-4" /><path d="M48 18c0 4 4 4 4 8M58 16c0 4 4 4 4 8M68 18c0 4 4 4 4 8" /><path d="M34 66h52" />
      </g>)}
      {art === 'shirt' && (<g {...common}>
        <path d="M46 18l-14 8 6 12 6-3v29h32V35l6 3 6-12-14-8c-2 5-7 8-12 8s-10-3-12-8z" fill={color} fillOpacity={0.12} />
        <path d="M60 26v38" strokeDasharray="2 5" />
      </g>)}
      {art === 'dumbbell' && (<g {...common}>
        <path d="M44 42h32" /><rect x="34" y="30" width="10" height="24" rx="3" fill={color} fillOpacity={0.2} /><rect x="76" y="30" width="10" height="24" rx="3" fill={color} fillOpacity={0.2} />
        <path d="M28 36v12M92 36v12" />
      </g>)}
      {art === 'book' && (<g {...common}>
        <path d="M60 26c-8-6-18-6-26-4v38c8-2 18-2 26 4 8-6 18-6 26-4V22c-8-2-18-2-26 4z" fill={color} fillOpacity={0.12} /><path d="M60 26v38" />
      </g>)}
    </svg>
  );
}

function Block({ block, t, photos }: { block: DemoBlock; t: DemoEmail['theme']; photos: DemoPhotos }) {
  const heading: CSSProperties = { fontFamily: t.headingFont, color: t.ink, margin: 0, lineHeight: 1.15 };
  const body: CSSProperties = { fontFamily: t.bodyFont, color: t.muted, margin: 0, lineHeight: 1.55 };
  switch (block.kind) {
    case 'header':
      return (
        <div style={{ padding: '18px 24px', borderBottom: `1px solid ${t.soft}`, display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <span style={{ ...heading, fontSize: 17, fontWeight: 800, letterSpacing: '0.02em' }}>{block.name}</span>
          {block.tagline && <span style={{ ...body, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em' }}>{block.tagline}</span>}
        </div>
      );
    case 'hero':
      return (
        <div style={{ padding: '22px 24px 8px', textAlign: 'center' }}>
          <div style={{ margin: '0 0 16px' }}>
            <Photo
              photo={block.photo ? photos[block.photo] : undefined}
              height={150}
              radius={10}
              fallback={<div style={{ height: '100%', background: t.soft, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><div style={{ height: 92, width: 200 }}><Art art={block.art} color={t.accent} soft={t.soft} /></div></div>}
            />
          </div>
          {block.eyebrow && <p style={{ ...body, fontSize: 10, fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', color: t.accent, marginBottom: 6 }}>{block.eyebrow}</p>}
          <h3 style={{ ...heading, fontSize: 25, fontWeight: 800 }}>{block.heading}</h3>
        </div>
      );
    case 'text':
      return <p style={{ ...body, fontSize: 13, padding: '12px 28px', textAlign: 'center' }}>{block.text}</p>;
    case 'products':
      return (
        <div style={{ padding: '12px 18px', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
          {block.items.map((p) => (
            <div key={p.name} style={{ background: t.soft, borderRadius: 10, padding: 10, textAlign: 'center' }}>
              <div style={{ marginBottom: 8 }}>
                <Photo photo={p.photo ? photos[p.photo] : undefined} height={72} radius={8} fallback={<div style={{ height: '100%', background: p.swatch, opacity: 0.9 }} />} />
              </div>
              <p style={{ ...heading, fontSize: 11.5, fontWeight: 700, marginBottom: 3 }}>{p.name}</p>
              <p style={{ ...body, fontSize: 11 }}>
                {p.oldPrice && <span style={{ textDecoration: 'line-through', marginRight: 4 }}>{p.oldPrice}</span>}
                <span style={{ color: t.accent, fontWeight: 700 }}>{p.price}</span>
              </p>
            </div>
          ))}
        </div>
      );
    case 'coupon':
      return (
        <div style={{ margin: '10px 28px', padding: '14px', border: `2px dashed ${t.accent}`, borderRadius: 12, textAlign: 'center', background: t.card }}>
          <p style={{ ...body, fontSize: 11, marginBottom: 4 }}>{block.label}</p>
          <p style={{ ...heading, fontSize: 22, fontWeight: 800, letterSpacing: '0.12em', color: t.accent }}>{block.code}</p>
          <p style={{ ...body, fontSize: 10, marginTop: 4 }}>{block.note}</p>
        </div>
      );
    case 'event':
      return (
        <div style={{ margin: '10px 28px', borderRadius: 12, background: t.soft, padding: '6px 14px' }}>
          {block.rows.map(([k, v], i) => (
            <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderTop: i ? `1px solid ${t.bg}` : 'none' }}>
              <span style={{ ...body, fontSize: 11.5, fontWeight: 700, color: t.ink }}>{k}</span>
              <span style={{ ...body, fontSize: 11.5 }}>{v}</span>
            </div>
          ))}
        </div>
      );
    case 'stats':
      return (
        <div style={{ padding: '12px 24px', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, textAlign: 'center' }}>
          {block.items.map(([v, l]) => (
            <div key={l} style={{ background: t.soft, borderRadius: 10, padding: '10px 4px' }}>
              <p style={{ ...heading, fontSize: 20, color: t.accent }}>{v}</p>
              <p style={{ ...body, fontSize: 10 }}>{l}</p>
            </div>
          ))}
        </div>
      );
    case 'button':
      return (
        <div style={{ padding: '14px 24px 18px', textAlign: 'center' }}>
          <span style={{ display: 'inline-block', background: t.accent, color: t.onAccent, fontFamily: t.bodyFont, fontWeight: 700, fontSize: 13, padding: '11px 22px', borderRadius: 8 }}>{block.text}</span>
        </div>
      );
    case 'footer':
      return (
        <div style={{ padding: '14px 24px 18px', borderTop: `1px solid ${t.soft}`, textAlign: 'center' }}>
          <p style={{ ...body, fontSize: 9.5 }}>{block.address}</p>
          <p style={{ ...body, fontSize: 9.5, textDecoration: 'underline', marginTop: 3 }}>Unsubscribe</p>
        </div>
      );
  }
}

/** One demo email. `shown` limits how many blocks are drawn (for the build-up); new blocks fade and rise in. */
export function DemoEmailView({ email, shown, animate = true, className, footer }: { email: DemoEmail; shown?: number; animate?: boolean; className?: string; footer?: ReactNode }) {
  const reduceMotion = useReducedMotion();
  const photos = useDemoPhotos();
  const t = email.theme;
  const blocks = email.blocks.slice(0, shown ?? email.blocks.length);
  return (
    <div className={className} style={{ background: t.bg, padding: 14 }}>
      <div style={{ background: t.card, borderRadius: 14, overflow: 'hidden', boxShadow: '0 1px 2px rgb(0 0 0 / 0.06)' }}>
        {blocks.map((block, i) =>
          animate && !reduceMotion ? (
            <motion.div key={`${email.id}-${i}`} initial={{ opacity: 0, y: 14, filter: 'blur(4px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ duration: 0.45, ease: 'easeOut' }}>
              <Block block={block} t={t} photos={photos} />
            </motion.div>
          ) : (
            <div key={`${email.id}-${i}`}><Block block={block} t={t} photos={photos} /></div>
          ),
        )}
      </div>
      {footer}
    </div>
  );
}
