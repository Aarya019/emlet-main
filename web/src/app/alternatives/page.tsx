import Link from 'next/link';
import type { Metadata } from 'next';
import { DEFAULT_OG_IMAGE } from '@/lib/seo';
import MarketingLayout from '@/components/MarketingLayout';
import { ALTERNATIVES } from '@/lib/content/alternatives';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';

export const metadata: Metadata = {
  title: 'Emlet Alternatives & Comparisons | Emlet',
  description: 'Honest, specific comparisons between Emlet and the tools people usually try first for building marketing emails.',
  openGraph: {
    title: 'Emlet Alternatives & Comparisons',
    description: 'Honest, specific comparisons between Emlet and the tools people usually try first for building marketing emails.',
    url: 'https://www.emlet.app/alternatives',
    siteName: 'Emlet',
    type: 'website',
    images: [DEFAULT_OG_IMAGE],
  },
};

export default function AlternativesIndexPage() {
  return (
    <MarketingLayout contentClassName="max-w-4xl">
      <div className="mb-12">
        <Badge variant="outline" className="mb-4 border-primary-bright/30 bg-primary-bright/[0.06] text-primary">Comparisons</Badge>
        <h1 className="text-4xl sm:text-5xl font-black tracking-tight mb-4">
          How Emlet compares
        </h1>
        <p className="text-white/50 text-lg max-w-xl">
          We&apos;re not trying to be everyone&apos;s everything. Here&apos;s where Emlet actually fits next to the tools you&apos;ve probably already tried.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {ALTERNATIVES.map((alt) => (
          <Link
            key={alt.slug}
            href={`/alternatives/${alt.slug}`}
            className="group block rounded-xl focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <Card className="h-full gap-0 overflow-hidden py-0 transition-all group-hover:-translate-y-0.5 group-hover:border-primary/30 group-hover:shadow-md">
            <div className="relative aspect-[16/9] overflow-hidden border-b">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={alt.image.replace('w=1600&h=800', 'w=640&h=360')}
                alt={alt.imageAlt}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
              <p className="absolute bottom-3 left-4 text-xs font-bold tracking-widest text-white uppercase">
                Emlet <span className="text-primary">vs</span> {alt.competitor}
              </p>
            </div>
            <div className="p-6">
              <h2 className="text-lg font-bold text-white mb-2 group-hover:text-primary transition-colors leading-snug">
                {alt.title.replace('Emlet vs ', '').replace(/:.*$/, '')}
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">{alt.description}</p>
            </div>
            </Card>
          </Link>
        ))}
      </div>
    </MarketingLayout>
  );
}
