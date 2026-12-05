import Link from 'next/link';
import type { Metadata } from 'next';
import { DEFAULT_OG_IMAGE } from '@/lib/seo';
import MarketingLayout from '@/components/MarketingLayout';
import BlogSidebar from '@/components/BlogSidebar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { getAllPostsMeta } from '@/lib/content/posts';

const BLOG_METADATA: Metadata = {
  title: 'Blog | Emlet',
  description: 'Practical writing on email design, deliverability, and marketing for people who would rather not think about email HTML.',
  openGraph: {
    title: 'The Emlet Blog',
    description: 'Practical writing on email design, deliverability, and marketing for people who would rather not think about email HTML.',
    url: 'https://www.emlet.app/blog',
    siteName: 'Emlet',
    type: 'website',
    images: [DEFAULT_OG_IMAGE],
  },
};

// A category filter (/blog?category=Design) lists the same posts as /blog, so it stays out of search
// results: noindex, but follow, so Google still reaches the posts it links to. The canonical stays /blog.
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}): Promise<Metadata> {
  const { category } = await searchParams;
  return category
    ? { ...BLOG_METADATA, alternates: { canonical: '/blog' }, robots: { index: false, follow: true } }
    : { ...BLOG_METADATA, alternates: { canonical: '/blog' } };
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

export default async function BlogIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const { category } = await searchParams;
  const allPosts = await getAllPostsMeta();
  const posts = [...allPosts]
    .filter((post) => !category || post.category === category)
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <MarketingLayout sidebar={<BlogSidebar posts={allPosts} activeCategory={category} />}>
      <div className="mb-12">
        <Badge variant="outline" className="mb-4 border-primary-bright/30 bg-primary-bright/[0.06] text-primary">Blog</Badge>
        <h1 className="text-4xl sm:text-5xl font-black tracking-tight mb-4">
          Writing on email that doesn&apos;t suck
        </h1>
        <p className="text-white/50 text-lg max-w-xl">
          Design, deliverability, and the occasional statistic. No listicles about &quot;10 email marketing tips&quot; unless the tips are actually good.
        </p>
      </div>

      {posts.length === 0 ? (
        <Card className="items-center gap-3 border-dashed px-6 py-12 text-center shadow-none">
          <p className="text-muted-foreground">No posts in this category yet.</p>
          <Button asChild variant="outline" size="sm">
            <Link href="/blog">See all posts</Link>
          </Button>
        </Card>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => (
            <Link
              key={post.slug}
              href={`/blog/${post.slug}`}
              className="group block rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <Card className="flex-col gap-5 p-4 transition-all group-hover:-translate-y-0.5 group-hover:border-primary-bright/40 group-hover:shadow-md sm:flex-row">
              <div className="w-full sm:w-48 flex-shrink-0 aspect-[16/10] rounded-lg overflow-hidden border border-border bg-muted">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={post.image.replace('w=1600&h=800', 'w=480&h=300')}
                  alt={post.imageAlt}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
                  <Badge variant="secondary">{post.category}</Badge>
                  <span>·</span>
                  <span>{formatDate(post.date)}</span>
                  <span>·</span>
                  <span>{post.readTime}</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-white mb-2 group-hover:text-primary transition-colors">
                  {post.title}
                </h2>
                <p className="text-muted-foreground leading-relaxed max-w-2xl">{post.description}</p>
              </div>
              </Card>
            </Link>
          ))}
        </div>
      )}

      <div className="mt-16 pt-8 border-t border-white/10">
        <p className="text-sm text-white/40">
          Comparing tools?{' '}
          <Link href="/alternatives" className="text-primary hover:underline">
            See how Emlet stacks up against Mailchimp, Canva, and ChatGPT →
          </Link>
        </p>
      </div>
    </MarketingLayout>
  );
}
