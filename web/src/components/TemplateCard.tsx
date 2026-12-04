import { styleLabel } from '@/lib/design-styles';
import Link from 'next/link';
import {
  industryLabel,
  previewImage,
  typeLabel,
  type PreviewSize,
  type TemplateMeta,
} from '@/lib/content/templates';
import sizes from '@/lib/content/template-preview-sizes.json';

const previewSizes = sizes as Record<string, PreviewSize>;

/** One template in a grid. Static thumbnail only (no iframe), lazy-loaded, with fixed dimensions so nothing shifts as it loads. */
export default function TemplateCard({ meta, priority = false }: { meta: TemplateMeta; priority?: boolean }) {
  const size = previewSizes[meta.slug];

  return (
    <Link href={`/templates/${meta.slug}`} className="group block rounded-xl focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
      <div
        className="overflow-hidden rounded-xl border bg-card shadow-sm transition-all group-hover:-translate-y-0.5 group-hover:border-primary/30 group-hover:shadow-md"
        style={{ aspectRatio: size ? `${size.thumbW} / ${size.thumbH}` : '3 / 4' }}
      >
        {size ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={previewImage(meta.slug, 'thumb')}
            alt={`${meta.title}: email template preview`}
            width={size.thumbW}
            height={size.thumbH}
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">Preview coming soon</div>
        )}
      </div>
      <p className="mt-3 text-[11px] font-semibold uppercase tracking-widest text-primary/60">
        {typeLabel(meta.emailType)}
      </p>
      <h3 className="mt-1 text-base font-bold leading-snug text-white transition-colors group-hover:text-primary">
        {meta.title}
      </h3>
      <p className="mt-1 text-xs text-muted-foreground">
        {industryLabel(meta.industry)} · {styleLabel(meta.style)} style
      </p>
    </Link>
  );
}
