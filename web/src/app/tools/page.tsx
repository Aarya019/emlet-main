import Link from 'next/link';
import type { Metadata } from 'next';
import { DEFAULT_OG_IMAGE } from '@/lib/seo';
import MarketingLayout from '@/components/MarketingLayout';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ArrowRightIcon } from '@/components/ui/icons';
import { TOOLS, toolUrl } from '@/lib/content/tools';
import { SITE_URL } from '@/lib/content/templates';

const TITLE = 'Free Email Tools: Subject Lines, Footers, Signatures and More | Emlet';
const DESCRIPTION =
  'Free email tools, no signup: test subject lines, generate footers and signatures, check HTML for Outlook and Gmail bugs, and grab AI email prompts.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/tools` },
  openGraph: { title: TITLE, description: DESCRIPTION, url: `${SITE_URL}/tools`, siteName: 'Emlet', type: 'website', images: [DEFAULT_OG_IMAGE] },
};

export default function ToolsHubPage() {
  return (
    <MarketingLayout contentClassName="max-w-5xl">
      <div className="mb-12">
        <Badge variant="outline" className="mb-4 border-primary-bright/30 bg-primary-bright/[0.06] text-primary">Free tools</Badge>
        <h1 className="mb-4 text-4xl font-black tracking-tight sm:text-5xl">Small tools that make email less annoying</h1>
        <p className="max-w-2xl text-lg text-white/50">
          No signup, no limits. Everything runs in your browser, so what you type stays with you.
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        {TOOLS.map((tool) => (
          <Link key={tool.slug} href={toolUrl(tool.slug)} className="group rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
            <Card className="h-full gap-0 p-6 transition-all group-hover:-translate-y-0.5 group-hover:border-primary-bright/40 group-hover:shadow-md">
              <h2 className="mb-2 text-xl font-semibold tracking-tight text-white transition-colors group-hover:text-primary">{tool.name}</h2>
              <p className="leading-relaxed text-muted-foreground">{tool.tagline}</p>
              <p className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
                Open the tool
                <ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-0.5" />
              </p>
            </Card>
          </Link>
        ))}
      </div>

      <p className="mt-14 text-sm text-white/40">
        Looking for ready-made designs?{' '}
        <Link href="/blog" className="text-primary hover:underline">Read the blog</Link>{' '}
        or{' '}
        <Link href="/sign-up" className="text-primary hover:underline">generate an email in your brand colours</Link>.
      </p>
    </MarketingLayout>
  );
}
