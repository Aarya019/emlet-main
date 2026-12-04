import Link from 'next/link';
import MarketingLayout from '@/components/MarketingLayout';
import TemplateGrid from '@/components/TemplateGrid';
import type { TemplateMeta } from '@/lib/content/templates';
import { Button } from '@/components/ui/button';
import { ArrowLeftIcon } from '@/components/ui/icons';

/** Shared body of /templates/type/[type] and /templates/industry/[industry]. */
export default function TemplateCategoryPage({
  eyebrow,
  heading,
  blurb,
  templates,
}: {
  eyebrow: string;
  heading: string;
  blurb: string;
  templates: TemplateMeta[];
}) {
  return (
    <MarketingLayout contentClassName="max-w-6xl">
      <Button asChild variant="ghost" size="sm" className="mb-8 -ml-3 text-muted-foreground">
        <Link href="/templates">
          <ArrowLeftIcon />
          All templates
        </Link>
      </Button>
      <div className="mb-10">
        <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-primary/60">{eyebrow}</p>
        <h1 className="mb-4 text-4xl font-black tracking-tight sm:text-5xl">{heading}</h1>
        <p className="max-w-2xl text-lg text-white/50">{blurb}</p>
      </div>
      <TemplateGrid templates={templates} />
    </MarketingLayout>
  );
}
