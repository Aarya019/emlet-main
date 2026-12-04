import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { BlogPostMeta } from '@/lib/content/posts';

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function BlogSidebar({
  posts,
  currentSlug,
  activeCategory,
}: {
  posts: BlogPostMeta[];
  /** Excluded from "Recent posts" when viewing that post itself. */
  currentSlug?: string;
  /** Highlights the matching entry in "Categories" on the index page. */
  activeCategory?: string;
}) {
  const categoryCounts = new Map<string, number>();
  for (const post of posts) {
    categoryCounts.set(post.category, (categoryCounts.get(post.category) ?? 0) + 1);
  }
  const categories = [...categoryCounts.entries()].sort((a, b) => b[1] - a[1]);

  const recent = [...posts]
    .filter((p) => p.slug !== currentSlug)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);

  return (
    <div className="space-y-8">
      <div>
        <p className="mb-3 text-xs font-medium text-muted-foreground">Categories</p>
        <nav className="flex flex-col gap-1">
          <Link
            href="/blog"
            className={`flex items-center text-sm rounded-md px-3 py-1.5 -mx-3 transition-colors ${
              !activeCategory ? 'bg-accent font-medium text-primary' : 'text-white/70 hover:bg-accent hover:text-white'
            }`}
          >
            All posts
            <Badge variant="secondary" className="ml-auto px-1.5 py-0 text-[11px] tabular-nums">{posts.length}</Badge>
          </Link>
          {categories.map(([category, count]) => (
            <Link
              key={category}
              href={`/blog?category=${encodeURIComponent(category)}`}
              className={`flex items-center text-sm rounded-md px-3 py-1.5 -mx-3 transition-colors ${
                activeCategory === category ? 'bg-accent font-medium text-primary' : 'text-white/70 hover:bg-accent hover:text-white'
              }`}
            >
              {category}
              <Badge variant="secondary" className="ml-auto px-1.5 py-0 text-[11px] tabular-nums">{count}</Badge>
            </Link>
          ))}
        </nav>
      </div>

      {recent.length > 0 && (
        <div>
          <p className="mb-3 text-xs font-medium text-muted-foreground">Recent posts</p>
          <div className="flex flex-col gap-4">
            {recent.map((post) => (
              <Link key={post.slug} href={`/blog/${post.slug}`} className="group block">
                <p className="text-sm text-white/80 leading-snug group-hover:text-primary transition-colors">
                  {post.title}
                </p>
                <p className="text-xs text-white/35 mt-1">{formatDate(post.date)}</p>
              </Link>
            ))}
          </div>
        </div>
      )}

      <Card className="gap-0 bg-gradient-to-b from-primary/[0.05] to-transparent p-5">
        <p className="mb-1.5 text-sm font-semibold text-white">Try Emlet free</p>
        <p className="mb-4 text-xs leading-relaxed text-muted-foreground">
          Describe the email you need and get on-brand, ready-to-send HTML in seconds.
        </p>
        <Button asChild size="sm" className="w-full">
          <Link href="/sign-up">Get started free</Link>
        </Button>
      </Card>
    </div>
  );
}
