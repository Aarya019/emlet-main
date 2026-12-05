import type { Metadata } from 'next';
import { DEFAULT_OG_IMAGE } from '@/lib/seo';
import Link from 'next/link';
import type { ReactNode } from 'react';
import MarketingLayout from '@/components/MarketingLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ArrowLeftIcon } from '@/components/ui/icons';
import { TOOLS, getTool, toolUrl } from '@/lib/content/tools';
import { getAllPostsMeta } from '@/lib/content/posts';
import { SITE_URL } from '@/lib/content/templates';
import { faqPageJsonLdHtml } from '@/lib/faq-jsonld';

export interface ToolSection {
  heading: string;
  body: ReactNode;
}

export interface ToolFaq {
  q: string;
  a: string;
}

export function toolMetadata(slug: string): Metadata {
  const tool = getTool(slug);
  const title = `${tool.name}: Free, No Signup | Emlet`;
  return {
    title,
    description: tool.description,
    alternates: { canonical: `${SITE_URL}${toolUrl(slug)}` },
    openGraph: { title: tool.name, description: tool.description, url: `${SITE_URL}${toolUrl(slug)}`, siteName: 'Emlet', type: 'website', images: [DEFAULT_OG_IMAGE] },
  };
}

/** Shared frame for every free tool: heading, the tool itself, explanatory content, FAQ, a CTA, and related links. Server-rendered. */
export default async function ToolPage({
  slug,
  children,
  sections = [],
  faq = [],
}: {
  slug: string;
  children: ReactNode;
  sections?: ToolSection[];
  faq?: ToolFaq[];
}) {
  const tool = getTool(slug);
  const otherTools = TOOLS.filter((t) => t.slug !== slug);
  const allPosts = await getAllPostsMeta();
  const reading = tool.blogSlugs
    .map((s) => allPosts.find((p) => p.slug === s))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: tool.name,
    description: tool.description,
    url: `${SITE_URL}${toolUrl(slug)}`,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Any',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    publisher: { '@type': 'Organization', name: 'Emlet', url: SITE_URL },
  };

  return (
    <MarketingLayout contentClassName="max-w-5xl">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      {faq.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqPageJsonLdHtml(faq) }} />}

      <Button asChild variant="ghost" size="sm" className="mb-8 -ml-3 text-muted-foreground">
        <Link href="/tools">
          <ArrowLeftIcon />
          All tools
        </Link>
      </Button>

      <header className="mb-10">
        <Badge variant="outline" className="mb-4 border-primary-bright/30 bg-primary-bright/[0.06] text-primary">Free tool</Badge>
        <h1 className="mb-4 text-3xl font-black leading-tight tracking-tight sm:text-5xl">{tool.name}</h1>
        <p className="max-w-2xl text-lg text-white/50">{tool.tagline}</p>
        <p className="mt-3 text-sm text-white/35">Free, no signup. Everything runs in your browser; what you type is never sent to us.</p>
      </header>

      {children}

      {sections.length > 0 && (
        <div className="mt-16 space-y-10">
          {sections.map((s) => (
            <section key={s.heading}>
              <h2 className="mb-3 text-2xl font-black tracking-tight">{s.heading}</h2>
              <div className="max-w-3xl space-y-3 leading-relaxed text-white/60">{s.body}</div>
            </section>
          ))}
        </div>
      )}

      {faq.length > 0 && (
        <section className="mt-16">
          <h2 className="mb-5 text-2xl font-black tracking-tight">Questions</h2>
          <Card className="max-w-3xl gap-0 divide-y divide-border py-0">
            <dl>
              {faq.map((item) => (
                <div key={item.q} className="border-b border-border px-6 py-5 last:border-b-0">
                  <dt className="mb-1.5 font-semibold text-white">{item.q}</dt>
                  <dd className="leading-relaxed text-muted-foreground">{item.a}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </section>
      )}

      <Card className="my-16 items-center gap-0 bg-gradient-to-b from-primary/[0.05] to-transparent p-8 text-center">
        <p className="mb-2 text-xl font-semibold tracking-tight text-white">Want the whole email written and designed?</p>
        <p className="mx-auto mb-6 max-w-md text-sm leading-relaxed text-muted-foreground">
          Describe the email in plain English and Emlet builds it in your brand colours, ready to edit and export. Free to try, no credit card.
        </p>
        <Button asChild size="lg">
          <Link href="/sign-up">Generate your first email free</Link>
        </Button>
      </Card>

      <section className="mb-12">
        <h2 className="mb-5 text-lg font-bold">More tools</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {otherTools.map((t) => (
            <Link key={t.slug} href={toolUrl(t.slug)} className="group rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
              <Card className="h-full gap-1 p-4 transition-all group-hover:-translate-y-0.5 group-hover:border-primary-bright/40 group-hover:shadow-md">
                <p className="font-semibold text-white transition-colors group-hover:text-primary">{t.name}</p>
                <p className="text-sm text-muted-foreground">{t.tagline}</p>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      {reading.length > 0 && (
        <section>
          <h2 className="mb-5 text-lg font-bold">Worth reading next</h2>
          <ul className="space-y-2">
            {reading.map((p) => (
              <li key={p.slug}>
                <Link href={`/blog/${p.slug}`} className="text-white/60 underline decoration-white/20 underline-offset-4 transition-colors hover:text-primary">
                  {p.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </MarketingLayout>
  );
}
