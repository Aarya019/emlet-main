import Image from 'next/image';
import Link from 'next/link';
import CookieSettingsLink from '@/components/CookieSettingsLink';
import ToolsMenu from '@/components/ToolsMenu';
import { Button } from '@/components/ui/button';
import { SHOW_TEMPLATES_IN_NAV } from '@/lib/content/templates';

export default function MarketingLayout({
  children,
  sidebar,
  contentClassName = 'max-w-3xl',
}: {
  children: React.ReactNode;
  /** Optional right-hand rail (categories, recent posts, etc). When present, content renders in a 2-column layout instead of a single centered column. */
  sidebar?: React.ReactNode;
  contentClassName?: string;
}) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-xl px-6 py-3 flex items-center justify-between">
        <Link href="/" className="flex items-center">
          <Image src="/logo.png" alt="Emlet" width={532} height={532} className="h-7 w-auto" />
        </Link>
        <nav className="flex items-center gap-4 sm:gap-6 text-sm text-muted-foreground">
          {SHOW_TEMPLATES_IN_NAV && <Link href="/templates" className="hidden sm:inline hover:text-foreground transition-colors">Templates</Link>}
          <ToolsMenu className="hidden sm:block" />
          <Link href="/blog" className="hidden sm:inline hover:text-foreground transition-colors">Blog</Link>
          <Link href="/#pricing" className="hover:text-foreground transition-colors">Pricing</Link>
          <Link href="/sign-in" className="hover:text-foreground transition-colors">Sign in</Link>
          <Button asChild size="sm" className="hidden sm:inline-flex">
            <Link href="/sign-up">Get started</Link>
          </Button>
        </nav>
      </header>

      <main className={`${sidebar ? 'max-w-6xl' : contentClassName} mx-auto px-6 py-16`}>
        {sidebar ? (
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-12 xl:gap-16 items-start">
            <div className={`${contentClassName} min-w-0`}>{children}</div>
            <aside className="lg:sticky lg:top-24">{sidebar}</aside>
          </div>
        ) : (
          children
        )}
      </main>

      <footer className="border-t border-border bg-muted px-6 py-8 mt-8">
        <div className="max-w-5xl mx-auto flex flex-col lg:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
          <span className="whitespace-nowrap">© {new Date().getFullYear()} Emlet. All rights reserved.</span>
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 whitespace-nowrap">
            {SHOW_TEMPLATES_IN_NAV && <Link href="/templates" className="hover:text-foreground transition-colors">Templates</Link>}
            <Link href="/tools" className="hover:text-foreground transition-colors">Tools</Link>
            <Link href="/blog" className="hover:text-foreground transition-colors">Blog</Link>
            <Link href="/terms" className="hover:text-foreground transition-colors">Terms</Link>
            <Link href="/privacy" className="hover:text-foreground transition-colors">Privacy</Link>
            <Link href="/refunds" className="hover:text-foreground transition-colors">Refunds</Link>
            <CookieSettingsLink className="hover:text-foreground transition-colors" />
            <Link href="/#pricing" className="hover:text-foreground transition-colors">Pricing</Link>
            <a href="mailto:support@emlet.app" className="hover:text-foreground transition-colors">Support</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
