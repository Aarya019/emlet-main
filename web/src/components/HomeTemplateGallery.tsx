import Link from 'next/link';
import { getAllTemplatesMeta, getDraftTemplatesMeta } from '@/lib/content/templates-registry';
import { industryLabel, previewImage, typeLabel, type PreviewSize, type TemplateMeta } from '@/lib/content/templates';
import sizes from '@/lib/content/template-preview-sizes.json';
import { isPreviewDeploy } from '@/lib/preview-mode';
import { Marquee } from '@/components/magicui/marquee';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

const previewSizes = sizes as Record<string, PreviewSize>;

/** Each card sits at its own height and floats on its own rhythm, so the row reads as loose cards rather than a strip. */
const OFFSETS = [0, 48, 18, 64, 6, 40, 26, 58];
const FLOAT = [
  { duration: 6.5, delay: 0 },
  { duration: 7.5, delay: -2.2 },
  { duration: 6, delay: -4.1 },
  { duration: 8, delay: -1.3 },
  { duration: 7, delay: -3.4 },
  { duration: 6.8, delay: -5 },
  { duration: 7.8, delay: -0.7 },
  { duration: 6.2, delay: -2.9 },
];

/** The audiences Emlet serves first lead the gallery. */
const INDUSTRY_ORDER = ['food-and-drink', 'independent-retail', 'music-and-culture'];
const rank = (m: TemplateMeta) => {
  const i = INDUSTRY_ORDER.indexOf(m.industry);
  return i === -1 ? INDUSTRY_ORDER.length : i;
};

function GalleryCard({ meta, sample, index }: { meta: TemplateMeta; sample: boolean; index: number }) {
  const size = previewSizes[meta.slug];
  const body = (
    <div className="w-56 sm:w-64">
      <div
        className="relative overflow-hidden rounded-xl border border-white/10 bg-surface shadow-lg shadow-pure-black/10 transition-transform duration-300 group-hover/card:-translate-y-1"
        style={{ aspectRatio: size ? `${size.thumbW} / ${size.thumbH}` : '3 / 4' }}
      >
        {size ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={previewImage(meta.slug, 'thumb')}
            alt={`${meta.title}: email made with Emlet`}
            width={size.thumbW}
            height={size.thumbH}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover object-top"
          />
        ) : null}
        {sample && <Badge variant="secondary" className="absolute left-2 top-2">Sample, preview only</Badge>}
      </div>
      <p className="mt-3 text-[11px] font-semibold uppercase tracking-widest text-primary/60">{typeLabel(meta.emailType)}</p>
      <p className="mt-1 line-clamp-2 text-sm font-semibold leading-snug text-white">{meta.title}</p>
      <p className="mt-1 text-xs text-white/50">{industryLabel(meta.industry)}</p>
    </div>
  );
  const card = sample ? (
    <div className="group/card">{body}</div>
  ) : (
    <Link href={`/templates/${meta.slug}`} className="group/card">{body}</Link>
  );
  const float = FLOAT[index % FLOAT.length];
  return (
    <div style={{ marginTop: OFFSETS[index % OFFSETS.length] }}>
      {/* Floats with the marquee: pauses when the row is hovered, and stays still for reduced motion. */}
      <div
        className="animate-gallery-float group-hover:[animation-play-state:paused] motion-reduce:animate-none"
        style={{ animationDuration: `${float.duration}s`, animationDelay: `${float.delay}s` }}
      >
        {card}
      </div>
    </div>
  );
}

/**
 * Homepage gallery of example emails from the template library.
 * Live site: shows only published templates, and renders nothing until there is at least one.
 * Vercel preview with nothing published yet: shows the drafts, marked as samples, so the design can be checked.
 */
export default async function HomeTemplateGallery() {
  let templates = (await getAllTemplatesMeta()).filter((m) => !m.draft);
  let sample = false;
  if (templates.length === 0 && isPreviewDeploy()) {
    templates = await getDraftTemplatesMeta();
    sample = true;
  }
  if (templates.length === 0) return null;

  const shown = [...templates].sort((a, b) => rank(a) - rank(b)).slice(0, 8);

  return (
    <section id="examples" aria-labelledby="examples-heading" className="relative z-10 py-20 md:py-28 scroll-mt-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 text-center mb-12">
        <p className="text-xs font-semibold tracking-widest text-primary/60 uppercase mb-3">Examples</p>
        <h2 id="examples-heading" className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-white mb-4">
          Emails made with Emlet
        </h2>
        <p className="text-base text-white/50 max-w-xl mx-auto">
          For cafés, shops and venues. Start from any of them and Emlet swaps in your brand.
        </p>
      </div>
      <div className="relative [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
        <Marquee pauseOnHover repeat={shown.length < 5 ? 4 : 2} className="[--duration:60s] [--gap:1.75rem] items-start pt-4 pb-20">
          {shown.map((meta, i) => (
            <GalleryCard key={meta.slug} meta={meta} sample={sample} index={i} />
          ))}
        </Marquee>
      </div>
      {!sample && (
        <div className="mt-10 flex justify-center">
          <Button asChild variant="outline">
            <Link href="/templates">Browse all templates</Link>
          </Button>
        </div>
      )}
    </section>
  );
}
