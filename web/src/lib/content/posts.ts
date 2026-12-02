export interface BlogPostMeta {
  slug: string;
  title: string;
  /** Shown on blog cards and as the share description. Also the meta description unless `seoDescription` is set. */
  description: string;
  /** Short title for the <title> tag only (60 characters or less with " | Emlet"); the full `title` stays the on-page heading. */
  seoTitle?: string;
  /** Meta description for search results (about 115 to 155 characters), when `description` is a hook that runs long. */
  seoDescription?: string;
  date: string;
  readTime: string;
  category: string;
  image: string;
  imageAlt: string;
  /** Optional line shown under the hero image. */
  imageCaption?: string;
  /** Show the hero at its own shape instead of cropping it to 2:1. Use for a screenshot or graphic that contains text. */
  imageNatural?: boolean;
}

/**
 * Legacy, hand-written posts only — each still has its own static
 * `app/blog/<slug>/page.tsx`. Left exactly as-is; new posts going forward
 * are registered by dropping a file in `src/content/blog/` instead (see
 * `getAllPostsMeta` below), not by editing this array.
 */
export const BLOG_POSTS: BlogPostMeta[] = [
  {
    slug: 'email-design-without-a-designer',
    title: "How to Design a Marketing Email When You're Not a Designer",
    description: "You don't need Figma skills to make an email look professional. Here's the actual structural stuff that matters, and the stuff you can safely ignore.",
    seoTitle: 'How to Design a Marketing Email Without a Designer',
    date: '2026-06-02',
    readTime: '7 min read',
    category: 'Design',
    image: 'https://images.pexels.com/photos/3850210/pexels-photo-3850210.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=1600&h=800',
    imageAlt: 'A minimal desk workspace with a laptop, drawing tablet, and design documents laid out',
  },
  {
    slug: 'why-your-emails-look-broken-in-gmail-outlook',
    title: 'Why Your Marketing Emails Look Broken in Gmail and Outlook',
    description: 'Looks perfect in your inbox, falls apart for half your list. A walkthrough of the specific things that break, and why email HTML is stuck in 2003.',
    seoTitle: 'Why Emails Look Broken in Gmail and Outlook',
    date: '2026-06-11',
    readTime: '8 min read',
    category: 'Deliverability',
    image: 'https://images.pexels.com/photos/16675632/pexels-photo-16675632.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=1600&h=800',
    imageAlt: 'Close-up of a laptop screen showing an email inbox',
  },
  {
    slug: 'email-marketing-statistics-2026',
    title: '13 Email Marketing Statistics Worth Knowing in 2026',
    description: 'Open rates, ROI, and what actually moves the needle this year, with sources, not vibes.',
    seoDescription: '13 email marketing statistics worth knowing in 2026: open rates, ROI and what actually moves results, each one with its source. No vibes.',
    date: '2026-06-23',
    readTime: '6 min read',
    category: 'Research',
    image: 'https://images.pexels.com/photos/577210/pexels-photo-577210.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=1600&h=800',
    imageAlt: 'A laptop displaying data analytics charts and graphs',
  },
  {
    slug: 'send-html-emails-from-react-app',
    title: 'How to Send HTML Emails From a React App Without Losing Your Mind',
    description: 'Your app is React. Email HTML is not. A practical guide to the gap between them, and how React Email closes it.',
    seoTitle: 'How to Send HTML Emails From a React App',
    date: '2026-07-03',
    readTime: '9 min read',
    category: 'Engineering',
    image: 'https://images.pexels.com/photos/256502/pexels-photo-256502.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=1600&h=800',
    imageAlt: 'Close-up of colorful code on a computer screen',
  },
  {
    slug: 'email-fonts-guide',
    title: 'The Ultimate Guide to Email Fonts',
    description: 'Everything you need to know about choosing, embedding, and fallback-stacking fonts in HTML email — client support matrix, recommended stacks, and sizing best practices.',
    seoDescription: 'How to choose, embed and stack fonts in HTML email: which clients support what, safe fallback stacks, and the sizes that read well on every screen.',
    date: '2026-03-24',
    readTime: '8 min read',
    category: 'Design',
    image: 'https://images.pexels.com/photos/4140925/pexels-photo-4140925.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=1600&h=800',
    imageAlt: 'Vintage wooden letterpress type drawers in a printing house',
  },
  {
    slug: 'avoid-gmail-promotions-tab',
    title: "Why Your Emails Land in Gmail's Promotions Tab (And What Actually Fixes It)",
    description: "Most advice treats this as one problem. It's actually two, one you can fix from inside your email and one you can't, and almost nobody separates them.",
    seoTitle: "Why Emails Land in Gmail's Promotions Tab",
    date: '2026-08-26',
    readTime: '8 min read',
    category: 'Deliverability',
    image: 'https://images.pexels.com/photos/4980430/pexels-photo-4980430.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=1600&h=800',
    imageAlt: 'A hand holding a phone showing a lock screen stacked with app notifications',
  },
];

/**
 * Full listing (legacy hand-written posts + everything registered under
 * src/content/blog/) — what the blog index and sitemap actually iterate
 * over, so a new post shows up in both automatically. Individual legacy
 * post pages keep using `BLOG_POSTS` directly and don't need this.
 */
export async function getAllPostsMeta(): Promise<BlogPostMeta[]> {
  const { getAllRegisteredPostsMeta } = await import('./blog-registry');
  const registered = await getAllRegisteredPostsMeta();
  return [...BLOG_POSTS, ...registered];
}
