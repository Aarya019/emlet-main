'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { createClient } from '@/lib/supabase/client';
import { getPaddle } from '@/lib/paddle/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { AnimatedShinyText } from '@/components/magicui/animated-shiny-text';
import { BorderBeam } from '@/components/magicui/border-beam';
import { DotPattern } from '@/components/magicui/dot-pattern';
import { ShimmerButton } from '@/components/magicui/shimmer-button';
import StepVideo from '@/components/StepVideo';
import type { User } from '@supabase/supabase-js';
import type { PlanType } from '@/lib/db/types';
import { SHOW_TEMPLATES_IN_NAV } from '@/lib/content/templates';
import CookieSettingsLink from '@/components/CookieSettingsLink';
import ToolsMenu, { MobileToolsMenu } from '@/components/ToolsMenu';

// ── How-it-works steps ───────────────────────────────────────────────────────
// `video` is the path of a short silent clip WITHOUT extension. Put the files in
// public/videos/ (step-1.mp4 required; step-1.webm and step-1.webp poster optional, then
// pass hasWebm / hasPoster to StepVideo). While it is null the "coming soon" placeholder shows.
const STEPS: { number: string; title: string; description: string; video: string | null }[] = [
  {
    number: '01',
    title: 'Describe your email',
    description: 'Type what you want in plain English: a product launch, Black Friday promo, welcome email, or newsletter. No templates to fill in, no design decisions upfront.',
    video: '/videos/step-1',
  },
  {
    number: '02',
    title: 'AI generates a stunning design',
    description: 'Emlet writes the copy and builds a fully designed, brand-matched email in seconds. Beautiful layouts, compelling headlines, production-ready out of the box.',
    video: '/videos/step-2',
  },
  {
    number: '03',
    title: 'Edit using AI, export & send',
    description: 'Fine-tune every block in the visual editor. Export pixel-perfect HTML and drop it into your email provider.',
    video: '/videos/step-3',
  },
];

const FEATURES = [
  { title: 'Converts, not just looks good', desc: 'AI-written copy engineered to drive clicks, opens, and revenue. Not just pretty words.' },
  { title: '8 design styles', desc: 'Minimalist, editorial, retro, brutalist, cyberpunk and more, all optimised for inboxes.' },
  { title: 'Block-based editor', desc: 'Hero, CTA, testimonial, stats: every block fully editable without touching code.' },
  { title: 'Inbox-perfect rendering', desc: 'Production HTML that renders perfectly in Gmail, Outlook, and Apple Mail.' },
  { title: 'Export anywhere', desc: 'One-click HTML export that works with Mailchimp, SendGrid, Resend, or any ESP.' },
  { title: 'Brand profiles', desc: 'Save your colors, voice & logo. Every email stays on-brand, every time.' },
];

const FAQS = [
  { q: 'How does Emlet generate emails?', a: "You describe your campaign in plain English. Emlet's AI writes the copy, selects a layout, applies your brand colors, and outputs production-ready HTML and TSX, all in seconds." },
  { q: 'What email platforms does Emlet work with?', a: 'Any platform that accepts HTML. Export your email and drop it straight into Mailchimp, SendGrid, Resend, ConvertKit, HubSpot, or any other ESP.' },
  { q: 'Do I need design or coding skills?', a: 'Not at all. Type what you want and Emlet handles the design and code. Every block is also editable in the visual editor. No code required.' },
  { q: 'What do I get for free?', a: "No credit card required: 5 AI actions every month — generate, AI-edit, or regenerate a block, split however you like — plus 3 test sends every month and 1 active brand profile. Upgrade to Professional ($29/mo) any time for unlimited use of all of it." },
  { q: 'Do unused trial actions roll over or reset?', a: "AI actions and test sends reset to their full amount at the start of each month — unused ones don't roll over. Your brand profile slot is a capacity of 1, not a one-time trial: delete your current one and you can immediately create another. Upgrading is what unlocks unlimited use of everything." },
  { q: 'Can I use my own brand colors and logo?', a: 'Yes. Create a Brand Profile with your colors, typography, and logo. Every email you generate automatically stays on-brand.' },
  { q: 'Will my emails look right in every inbox?', a: 'Yes. Every email Emlet generates is production-ready HTML tested to render correctly in Gmail, Outlook, Apple Mail, and every major inbox.' },
  { q: 'Can I cancel anytime?', a: 'Yes. Manage or cancel your Professional subscription anytime from the billing portal. No long-term contract, no cancellation fee.' },
];

const PROFESSIONAL_FEATURES = [
  'Unlimited email generations',
  'All design styles',
  'Unlimited brand profiles',
  'Export HTML',
  'Unlimited AI edits & regenerations',
  'Unlimited test sends',
  'Priority support',
];

const TRIAL_ITEMS = [
  { label: 'Brand profile', desc: 'Keep 1 active — swap it anytime' },
  { label: 'AI actions', desc: '5/month — generate, edit & regenerate, your call' },
  { label: 'Test send', desc: '3 test emails to your own inbox every month' },
];

const PROFESSIONAL_PRICE_ID = process.env.NEXT_PUBLIC_PADDLE_PRO_PRICE_ID ?? null;
// Beta launch pricing — set in Paddle as a $10-off-forever recurring discount.
// Unset this env var (Vercel) once the beta window ends to revert every new
// checkout to the standard $29 price, with no further code changes needed.
const BETA_DISCOUNT_CODE = process.env.NEXT_PUBLIC_PADDLE_BETA_DISCOUNT_CODE || null;

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
    </svg>
  );
}

export default function Home() {
  const router = useRouter();
  const blob1Ref = useRef<HTMLDivElement>(null);
  const blob2Ref = useRef<HTMLDivElement>(null);
  const blob3Ref = useRef<HTMLDivElement>(null);
  const [streamingText, setStreamingText] = useState('');
  const [currentExampleIndex, setCurrentExampleIndex] = useState(0);
  const [isUserTyping, setIsUserTyping] = useState(false);
  const [userInput, setUserInput] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [currentPlan, setCurrentPlan] = useState<PlanType>('free');
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [portalLoading, setPortalLoading] = useState(false);
  const isPaidUser = currentPlan === 'pro';

  const examples = [
    "Product launch with 40% discount...",
    "Customer thank you email...",
    "Black Friday sale announcement...",
    "Welcome email for new subscribers...",
    "Cart abandonment reminder...",
    "Webinar invite with countdown...",
    "Wholesale pricing for retail partners...",
    "Weekly newsletter with top tips...",
    "Free trial expiring in 3 days...",
    "Re-engagement email for lapsed users..."
  ];

  useEffect(() => {
    // Touch devices have no mouse to parallax against — skip attaching the
    // listener entirely rather than paying for it and doing nothing useful.
    // This was previously driven by React state (setMousePosition on every
    // pixel of movement), which re-rendered this entire ~800-line component
    // on every mousemove event and fought with the .animate-blob/.parallax-*
    // CSS (both also targeting `transform` on these same elements) — a big
    // contributor to forced reflows and non-composited animations on mobile.
    // Writing directly to the DOM via refs, throttled to one update per
    // animation frame, avoids all of that.
    if (!window.matchMedia('(pointer: fine)').matches) return;

    let rafId: number | null = null;
    let pending: { x: number; y: number } | null = null;

    const applyTransform = () => {
      rafId = null;
      if (!pending) return;
      const dx = pending.x - window.innerWidth / 2;
      const dy = pending.y - window.innerHeight / 2;
      if (blob1Ref.current) blob1Ref.current.style.transform = `translate(${dx * 0.02}px, ${dy * 0.02}px)`;
      if (blob2Ref.current) blob2Ref.current.style.transform = `translate(${dx * -0.015}px, ${dy * -0.015}px)`;
      if (blob3Ref.current) blob3Ref.current.style.transform = `translate(${dx * 0.025}px, ${dy * 0.025}px)`;
    };

    const handleMouseMove = (e: MouseEvent) => {
      pending = { x: e.clientX, y: e.clientY };
      if (rafId === null) rafId = requestAnimationFrame(applyTransform);
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    if (isUserTyping) return;

    const currentExample = examples[currentExampleIndex];
    let charIndex = 0;
    setStreamingText('');

    const typingInterval = setInterval(() => {
      if (charIndex < currentExample.length) {
        setStreamingText(currentExample.slice(0, charIndex + 1));
        charIndex++;
      } else {
        clearInterval(typingInterval);
        // Wait 2 seconds before moving to next example
        setTimeout(() => {
          setCurrentExampleIndex((prev) => (prev + 1) % examples.length);
        }, 2000);
      }
    }, 50); // Type speed: 50ms per character

    return () => clearInterval(typingInterval);
  }, [currentExampleIndex, isUserTyping]);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      setUser(user);
      if (user) {
        const { data } = await supabase
          .from('profiles')
          .select('plan_type')
          .eq('id', user.id)
          .single();
        setCurrentPlan((data?.plan_type as PlanType) ?? 'free');
      }
    });
  }, []);

  // Native browser anchor-scroll-on-load is unreliable on this page — the
  // hero and hero screenshot all mount/settle after first paint,
  // shifting page height out from under whatever scroll position the browser
  // picked before that happened. Re-run the scroll ourselves once things have
  // settled, so links to e.g. "/#pricing" from other pages land correctly.
  useEffect(() => {
    if (!window.location.hash) return;
    const target = window.location.hash;
    const timer = setTimeout(() => {
      try {
        document.querySelector(target)?.scrollIntoView({ behavior: 'auto', block: 'start' });
      } catch {
        // Not every hash on this page is an anchor id — e.g. a Supabase auth
        // error can land here as "#error=...", which isn't valid selector
        // syntax. AuthErrorRedirect (root layout) handles that case.
      }
    }, 150);
    return () => clearTimeout(timer);
  }, []);

  const handleGenerateEmail = () => {
    // Save the user's input to localStorage
    if (userInput.trim()) {
      localStorage.setItem('pendingEmailPrompt', userInput);
    }
    // New visitors land on sign-up (most of them have no account yet; the page links to sign-in for
    // those who do). Already signed in: straight to the dashboard, which picks the prompt up.
    router.push(user ? '/dashboard' : '/sign-up');
  };

  const handleUpgrade = async () => {
    if (!PROFESSIONAL_PRICE_ID) return;

    if (!user) {
      window.location.href = `/sign-in?next=/%23pricing`;
      return;
    }

    setCheckoutLoading(true);
    try {
      const paddle = await getPaddle();
      paddle.Checkout.open({
        items: [{ priceId: PROFESSIONAL_PRICE_ID, quantity: 1 }],
        customer: { email: user.email ?? '' },
        customData: { userId: user.id },
        ...(BETA_DISCOUNT_CODE ? { discountCode: BETA_DISCOUNT_CODE } : {}),
        settings: {
          successUrl: `${window.location.origin}/dashboard?upgraded=true`,
        },
      });
    } catch (err) {
      console.error('Paddle checkout error:', err);
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handleManageBilling = async () => {
    setPortalLoading(true);
    try {
      const res = await fetch('/api/paddle/portal', { method: 'POST' });
      if (!res.ok) throw new Error('Failed to get portal URL');
      const { url } = await res.json();
      if (url) window.open(url, '_blank');
    } catch (err) {
      console.error('Portal error:', err);
    } finally {
      setPortalLoading(false);
    }
  };

  return (
<div className="landing-page relative min-h-screen bg-background text-foreground font-sans overflow-x-hidden">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'SoftwareApplication',
            name: 'Emlet',
            url: 'https://www.emlet.app',
            description: 'Generate high converting marketing emails in seconds with AI. Just describe your campaign and get beautiful, brand-matched HTML emails ready to send.',
            applicationCategory: 'BusinessApplication',
            operatingSystem: 'Web',
            offers: {
              '@type': 'Offer',
              price: BETA_DISCOUNT_CODE ? '19' : '29',
              priceCurrency: 'USD',
              url: 'https://www.emlet.app/#pricing',
            },
          }),
        }}
      />
      {/* ── Try for free announcement pill ──────────────────────────────────── */}
      <div className="relative z-50 flex items-center justify-center gap-3 border-b border-border bg-brand-tint px-4 py-2 text-center">
        <Badge className="uppercase tracking-wide">Free</Badge>
        <span className="text-xs text-muted-foreground">Try for free, no credit card required.</span>
        <a href="/sign-up" className="text-xs font-semibold text-primary underline-offset-4 hover:underline whitespace-nowrap">Start free →</a>
      </div>
      {/* Animated gradient blobs with magnetic effect (desktop only — see effect above) */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        <DotPattern
          width={22}
          height={22}
          className="h-[110vh] fill-slate-300/70 [mask-image:radial-gradient(760px_circle_at_50%_32%,white,transparent)]"
        />
        <div
          ref={blob1Ref}
          className="absolute -top-20 -right-20 w-96 h-96 bg-gradient-to-br from-glow/20 to-glow-soft/10 rounded-full blur-3xl"
        />
        <div
          ref={blob2Ref}
          className="absolute top-1/2 -left-32 w-80 h-80 bg-gradient-to-br from-glow-soft/15 to-transparent rounded-full blur-3xl"
        />
        <div
          ref={blob3Ref}
          className="absolute -bottom-32 right-1/3 w-96 h-96 bg-gradient-to-br from-glow/10 to-glow-soft/10 rounded-full blur-3xl"
        />
      </div>

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-xl">
        <div className="mx-auto grid max-w-6xl grid-cols-[1fr_auto] items-center gap-4 px-4 py-3 md:grid-cols-[auto_1fr_auto] md:px-6 md:py-4">
          <a href="/" className="flex items-center gap-2 group">
            <Image src="/logo.png" alt="Emlet" width={532} height={532} priority className="h-7 w-auto md:h-8" />
          </a>
          <nav className="hidden items-center justify-center gap-6 whitespace-nowrap text-sm text-muted-foreground md:flex lg:gap-8">
            <a href="#how-it-works" className="transition-colors hover:text-foreground">How it works</a>
            <a href="#features" className="transition-colors hover:text-foreground">Features</a>
            <a href="#pricing" className="transition-colors hover:text-foreground">Pricing</a>
            <a href="#faq" className="transition-colors hover:text-foreground">FAQ</a>
            {/* Templates and Tools are in the mobile menu and the footer; they join this bar from lg up, where it has room. */}
            {SHOW_TEMPLATES_IN_NAV && <a href="/templates" className="hidden transition-colors hover:text-foreground lg:inline">Templates</a>}
            <ToolsMenu className="hidden lg:block" />
            <a href="/blog" className="transition-colors hover:text-foreground">Blog</a>
          </nav>
          {/* Desktop auth buttons */}
          <div className="hidden items-center justify-end gap-3 whitespace-nowrap md:flex">
            {user ? (
              <>
                {isPaidUser && (
                  <Button variant="outline" size="sm" onClick={handleManageBilling} disabled={portalLoading}>
                    {portalLoading ? 'Loading…' : 'Manage billing'}
                  </Button>
                )}
                <Button asChild size="sm">
                  <a href="/dashboard">Dashboard</a>
                </Button>
              </>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <a href="/sign-in">Sign in</a>
                </Button>
                <Button asChild size="sm">
                  <a href="/sign-up">Get started free</a>
                </Button>
              </>
            )}
          </div>
          {/* Mobile: sign-in/dashboard link + hamburger */}
          <div className="flex items-center gap-2 md:hidden">
            {user ? (
              <Button asChild variant="outline" size="sm">
                <a href="/dashboard">Dashboard</a>
              </Button>
            ) : (
              <Button asChild variant="outline" size="sm">
                <a href="/sign-in">Sign in</a>
              </Button>
            )}
            <button
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label="Toggle menu"
              className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
            >
              {mobileMenuOpen ? (
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              ) : (
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              )}
            </button>
          </div>
        </div>
        {/* Mobile drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-border bg-background px-4 py-4 md:hidden">
            <nav className="flex flex-col gap-1">
              {[
                { href: '#how-it-works', label: 'How it works' },
                { href: '#features', label: 'Features' },
                { href: '#pricing', label: 'Pricing' },
                { href: '#faq', label: 'FAQ' },
                ...(SHOW_TEMPLATES_IN_NAV ? [{ href: '/templates', label: 'Templates' }] : []),
                { href: '/tools', label: 'Tools', menu: true },
                { href: '/blog', label: 'Blog' },
              ].map((link) =>
                link.menu ? (
                  <MobileToolsMenu key={link.href} onNavigate={() => setMobileMenuOpen(false)} />
                ) : (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-md px-3 py-2.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
                  >
                    {link.label}
                  </a>
                ),
              )}
            </nav>
            <div className="mt-4 pt-4 border-t border-border flex flex-col gap-2">
              {user ? (
                <Button asChild className="w-full">
                  <a href="/dashboard">Dashboard</a>
                </Button>
              ) : (
                <Button asChild className="w-full">
                  <a href="/sign-up">Get started free →</a>
                </Button>
              )}
              {isPaidUser && (
                <Button variant="outline" onClick={handleManageBilling} className="w-full">
                  Manage billing
                </Button>
              )}
            </div>
          </div>
        )}
      </header>

      <main>
      {/* ── Hero / Generator ───────────────────────────────────────────────── */}
      <section className="relative z-10 mx-auto flex h-[calc(100vh-var(--hero-offset,88px))] max-w-4xl items-center justify-center px-4 sm:px-6 overflow-hidden">
        <div className="w-full space-y-5 text-center">
          <div className="space-y-4">
            <a
              href="#how-it-works"
              className="group mx-auto inline-flex items-center rounded-full border border-border bg-background/80 px-4 py-1 text-sm shadow-xs transition-colors hover:bg-muted"
            >
              <AnimatedShinyText className="inline-flex items-center justify-center transition ease-out group-hover:text-foreground">
                ✨ AI that writes and designs your emails
                <span aria-hidden="true" className="ml-1 transition-transform group-hover:translate-x-0.5">→</span>
              </AnimatedShinyText>
            </a>
            <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl md:text-5xl lg:text-6xl leading-[1.05]">
              Generate high-converting
              <br />
              marketing emails
              <br />
              <span className="bg-gradient-to-r from-grad-1 via-grad-2 to-grad-3 bg-clip-text text-transparent">
                in seconds.
              </span>
            </h1>
            <p className="mx-auto max-w-2xl text-sm text-muted-foreground sm:text-base md:text-lg leading-relaxed">
              Describe your campaign. Emlet's AI writes copy that converts, designs the layout, and outputs
              production-ready HTML, faster than writing a single subject line.
            </p>
          </div>

          {/* Generator input */}
          <div className="relative text-left">
            <div className="relative rounded-xl border border-border bg-card p-1.5 shadow-lg shadow-primary/5 transition-shadow focus-within:shadow-primary/15">
              <BorderBeam size={140} duration={10} />
              <textarea
                aria-label="Describe the email you want to create"
                value={isUserTyping ? userInput : streamingText}
                placeholder={isUserTyping ? 'Describe the email you want to create...' : ''}
                onFocus={() => { setIsUserTyping(true); setStreamingText(''); }}
                onChange={(e) => { setIsUserTyping(true); setUserInput(e.target.value); setStreamingText(e.target.value); }}
                className="w-full resize-none rounded-lg border-0 bg-transparent px-5 py-3 text-base text-muted-foreground placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-ring/50 focus:text-foreground min-h-[100px] max-h-[120px]"
              />
              <div className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <svg className="h-3.5 w-3.5 flex-shrink-0 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                  <span className="text-primary">AI-powered</span>
                  <span className="hidden sm:inline">·</span>
                  <span className="hidden sm:inline">HTML export</span>
                </div>
                <ShimmerButton onClick={handleGenerateEmail} className="w-full px-6 py-2.5 text-sm font-semibold sm:w-auto sm:py-2">
                  Generate Email →
                </ShimmerButton>
              </div>
            </div>
          </div>

          {/* Quick prompts */}
          <div className="flex flex-wrap items-center gap-2 justify-center">
            <span className="text-xs text-muted-foreground">Try:</span>
            {['Product launch + 40% off', 'Customer win-back', 'Holiday promotion', 'Welcome newsletter'].map((prompt, i) => (
              <button
                key={prompt}
                onClick={() => { setIsUserTyping(true); setUserInput(prompt); setStreamingText(prompt); }}
                className="rounded-full border border-border bg-background px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:bg-brand-tint hover:text-brand-tint-foreground"
                style={{ animationDelay: `${i * 80}ms` }}
              >
                {prompt}
              </button>
            ))}
          </div>

          <p className="text-xs text-muted-foreground">
            No credit card required · 5 free AI actions every month · upgrade anytime
          </p>
        </div>
      </section>

      {/* ── Hero image (email editor screenshot) ──────────────────────────── */}
      <section className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 pb-24">
        <div className="relative rounded-2xl border border-border overflow-hidden shadow-2xl shadow-slate-900/10">
          {/* Glow behind the image */}
          <div className="absolute -inset-1 bg-gradient-to-r from-glow/15 via-transparent to-glow-soft/15 blur-2xl pointer-events-none" />
          <div className="relative aspect-[16/9] w-full bg-muted flex items-center justify-center">
            {/* ↓ Replace src with your actual screenshot/GIF */}
            <Image
              src="/images/editor-screenshot.png"
              alt="Emlet AI email editor: drag-and-drop blocks, live preview, one-click HTML export"
              fill
              sizes="(max-width: 1152px) 100vw, 1152px"
              className="object-cover object-top"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
                (e.target as HTMLImageElement).parentElement!.querySelector('.placeholder')!.classList.remove('hidden');
              }}
            />
            <div className="placeholder hidden absolute inset-0 flex flex-col items-center justify-center gap-3 text-foreground/20">
              <svg className="w-12 h-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              <p className="text-sm">Add your editor screenshot to <code className="text-muted-foreground">/public/images/editor-screenshot.png</code></p>
            </div>
          </div>
        </div>
        {/* Caption */}
        <p className="mt-4 text-center text-xs text-muted-foreground">
          The Emlet email editor: write once, deploy anywhere
        </p>
      </section>

      {/* ── How it works ───────────────────────────────────────────────────── */}
      <section id="how-it-works" className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 py-20 md:py-28 scroll-mt-24">
        <div className="text-center mb-16">
          <p className="text-xs font-semibold tracking-widest text-primary uppercase mb-3">How it works</p>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-foreground mb-4">
            From idea to inbox in 3 steps
          </h2>
          <p className="text-base text-muted-foreground max-w-xl mx-auto">
            No design skills needed. No blank-page anxiety. Just describe your campaign and get a high-converting email, ready to send.
          </p>
        </div>

        <div className="space-y-20 md:space-y-28">
          {STEPS.map((step, i) => (
            <div
              key={step.number}
              className={`flex flex-col ${i % 2 === 1 ? 'md:flex-row-reverse' : 'md:flex-row'} items-center gap-10 md:gap-16`}
            >
              {/* Text */}
              <div className="flex-1 space-y-4">
                <span className="text-6xl font-bold text-foreground/5">{step.number}</span>
                <h3 className="text-2xl sm:text-3xl font-bold text-foreground -mt-4">{step.title}</h3>
                <p className="text-muted-foreground leading-relaxed">{step.description}</p>
              </div>

              {/* Video embed */}
              <div className="flex-1 w-full">
                <div className="relative rounded-xl overflow-hidden border border-border shadow-xl bg-background aspect-video">
                  {step.video ? (
                    <StepVideo src={step.video} title={step.title} />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-muted-foreground bg-card">
                      <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <p className="text-xs text-center px-6">
                        Demo video coming soon
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── Features grid ──────────────────────────────────────────────────── */}
      <section id="features" className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 py-20 md:py-28 scroll-mt-24">
        <div className="text-center mb-14">
          <p className="text-xs font-semibold tracking-widest text-primary uppercase mb-3">Features</p>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-foreground mb-4">
            Everything you need to convert
          </h2>
          <p className="text-base text-muted-foreground max-w-xl mx-auto">
            High-converting emails, production-ready designs, and brand consistency, all generated in seconds.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="group rounded-xl border border-border bg-card p-6 shadow-xs transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md">

              <h3 className="text-base font-bold text-foreground mb-1 group-hover:text-primary transition-colors">{f.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Pricing ─────────────────────────────────────────────────────────── */}
      <section id="pricing" className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6 py-20 md:py-28 scroll-mt-36">
        <div className="text-center mb-14">
          <p className="text-xs font-semibold tracking-widest text-primary uppercase mb-3">Pricing</p>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-foreground mb-4">
            Try it free. Then go{' '}
            <span className="bg-gradient-to-r from-grad-1 via-grad-2 to-grad-3 bg-clip-text text-transparent">unlimited</span>.
          </h2>
          <p className="text-base text-muted-foreground max-w-xl mx-auto">
            Start with a real, no-card-required trial. When you're ready for more, Professional removes
            every limit for one flat price.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.15fr] gap-5 items-stretch">
          {/* Free Trial card */}
          <Card className="p-7 sm:p-8 gap-6">
            <div>
              <p className="text-muted-foreground text-sm font-semibold uppercase tracking-widest mb-2">Free Trial</p>
              <div className="flex items-end gap-1 mb-1">
                <span className="text-3xl font-bold text-foreground">$0</span>
                <span className="text-muted-foreground mb-0.5 text-sm">/mo, no card needed</span>
              </div>
              <p className="text-muted-foreground text-sm">Try the real product before you pay.</p>
            </div>

            <ul className="flex flex-col gap-3.5 flex-1">
              {TRIAL_ITEMS.map((item) => (
                <li key={item.label} className="flex items-start gap-3">
                  <CheckIcon className="w-4 h-4 mt-0.5 shrink-0 text-muted-foreground" />
                  <div>
                    <p className="text-sm text-foreground/80 font-medium leading-tight">{item.label}</p>
                    <p className="text-xs text-muted-foreground leading-snug mt-0.5">{item.desc}</p>
                  </div>
                </li>
              ))}
            </ul>

            <Button asChild variant="outline" size="lg" className="w-full font-semibold">
              {user ? <a href="/dashboard">Go to dashboard</a> : <a href="/sign-up">Start free trial</a>}
            </Button>
          </Card>

          {/* Professional card — the centerpiece */}
          <Card className="relative overflow-visible border-primary/40 bg-gradient-to-b from-brand-tint to-card p-7 sm:p-8 gap-6 shadow-lg shadow-primary/10">
            <BorderBeam size={180} duration={14} />
            <Badge className="absolute -top-3 left-7 rounded-full px-3 uppercase tracking-wide">
              {isPaidUser ? 'Your plan' : BETA_DISCOUNT_CODE ? 'Beta pricing - locked in forever' : 'Unlock everything'}
            </Badge>

            <div>
              <p className="text-primary text-sm font-semibold uppercase tracking-widest mb-2">Professional</p>
              <div className="flex items-end gap-2 mb-1">
                {BETA_DISCOUNT_CODE && (
                  <span className="text-xl text-muted-foreground line-through mb-1.5">$29</span>
                )}
                <span className="text-4xl font-bold text-foreground">{BETA_DISCOUNT_CODE ? '$19' : '$29'}</span>
                <span className="text-muted-foreground mb-1">/mo</span>
              </div>
              <p className="text-muted-foreground text-sm">
                {BETA_DISCOUNT_CODE
                  ? 'Beta price, locked in for as long as you stay subscribed.'
                  : 'No limits, no per-email cost. Cancel anytime.'}
              </p>
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 flex-1">
              {PROFESSIONAL_FEATURES.map((feature) => (
                <li key={feature} className="flex items-center gap-2.5 text-sm text-foreground/80">
                  <CheckIcon className="w-4 h-4 shrink-0 text-primary" />
                  {feature}
                </li>
              ))}
            </ul>

            {isPaidUser ? (
              <Button variant="secondary" size="lg" disabled className="w-full font-semibold">
                Current plan
              </Button>
            ) : (
              <Button size="lg" onClick={handleUpgrade} disabled={checkoutLoading} className="w-full font-semibold">
                {checkoutLoading ? 'Opening checkout…' : user ? 'Upgrade to Professional' : 'Sign up & upgrade'}
              </Button>
            )}
          </Card>
        </div>

        {isPaidUser && (
          <p className="text-center mt-6 text-muted-foreground text-sm">
            Need to cancel or update your payment method?{' '}
            <button onClick={handleManageBilling} disabled={portalLoading} className="text-foreground/80 underline hover:text-foreground transition-colors disabled:opacity-50">
              {portalLoading ? 'Loading…' : 'Manage billing'}
            </button>
          </p>
        )}
      </section>

      {/* ── About + FAQ ────────────────────────────────────────────────────── */}
      <section className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 py-20 md:py-28">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-16">

          {/* About / founder note */}
          <div>
            <p className="text-xs font-semibold tracking-widest text-primary uppercase mb-6">About</p>
            <div className="flex items-center gap-4 mb-6">
              {/* Photo — replace src with the real headshot at /public/images/founder-aarya.jpg */}
              <div className="relative flex-shrink-0 w-14 h-14">
                <img
                  src="/images/founder-aarya.jpg"
                  alt="Aarya, founder of Emlet"
                  className="w-14 h-14 rounded-full object-cover border-2 border-border"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = 'none';
                    (e.target as HTMLImageElement).parentElement!.querySelector('.founder-placeholder')!.classList.remove('hidden');
                  }}
                />
                <div className="founder-placeholder hidden absolute inset-0 flex items-center justify-center rounded-full border-2 border-border bg-brand-tint text-lg font-bold text-brand-tint-foreground">
                  A
                </div>
              </div>
              <p className="text-2xl sm:text-3xl font-bold text-foreground">
                Hi, I'm Aarya 👋🏻
              </p>
            </div>
            <div className="space-y-4">
              <p className="text-base sm:text-lg text-foreground/80 leading-relaxed">
                I'm a founder myself, and I know the struggle of putting together a marketing email that actually looks good, fast.
              </p>
              <p className="text-base sm:text-lg text-foreground/80 leading-relaxed">
                Every time I needed one, I was either stuck fighting a clunky template builder for hours, or paying a designer just to change a headline.
              </p>
              <p className="text-base sm:text-lg text-foreground/80 leading-relaxed">
                I wanted a simple, affordable, and time-efficient way to go from an idea to a ready-to-send email, and that's how Emlet started.
              </p>
            </div>
          </div>

          {/* FAQ */}
          <div id="faq" className="scroll-mt-24">
            <p className="text-xs font-semibold tracking-widest text-primary uppercase mb-6">FAQ</p>
            <div className="divide-y divide-border">
              {FAQS.map((faq, i) => (
                <div key={i}>
                  <button
                    onClick={() => setOpenFaq(openFaq === i ? null : i)}
                    className="flex w-full items-center justify-between py-4 text-left gap-6 group"
                  >
                    <span className="text-sm sm:text-base font-semibold text-foreground group-hover:text-primary transition-colors">{faq.q}</span>
                    <span className={`flex-shrink-0 text-primary transition-transform duration-200 ${openFaq === i ? 'rotate-45' : ''}`}>
                      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                      </svg>
                    </span>
                  </button>
                  {openFaq === i && (
                    <p className="pb-4 text-sm text-muted-foreground leading-relaxed">{faq.a}</p>
                  )}
                </div>
              ))}
            </div>
          </div>

        </div>
      </section>

      {/* ── CTA ────────────────────────────────────────────────────────────── */}
      <section className="relative z-10 mx-auto max-w-3xl px-4 sm:px-6 py-20 text-center">
        <div className="relative overflow-hidden rounded-2xl border border-border bg-card px-8 py-16 shadow-sm">
          <DotPattern width={18} height={18} className="fill-slate-300/60 [mask-image:radial-gradient(420px_circle_at_50%_0%,white,transparent)]" />
          <div className="absolute inset-x-0 -top-24 mx-auto h-48 w-2/3 rounded-full bg-glow/15 blur-3xl pointer-events-none" />
          <h2 className="relative text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-foreground mb-4">
            Start generating high converting<br />
            <span className="bg-gradient-to-r from-grad-1 to-grad-2 bg-clip-text text-transparent">marketing emails today</span>
          </h2>
          <p className="relative text-base text-muted-foreground mb-8 max-w-lg mx-auto">
            Try it free - 5 AI actions every month, no credit card. Get your first high-converting email in under 60 seconds.
          </p>
          <div className="relative flex flex-col sm:flex-row items-center justify-center gap-4">
            <Button asChild size="lg" className="px-8 font-semibold">
              <a href="/sign-up">Get started free →</a>
            </Button>
            <Button asChild variant="outline" size="lg" className="px-8">
              <a href="#pricing">See pricing</a>
            </Button>
          </div>
        </div>
      </section>

      </main>

      {/* ── Footer ─────────────────────────────────────────────────────────── */}
      <footer className="relative z-10 border-t border-border bg-muted">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-8 mb-10">
            {/* Brand */}
            <div className="col-span-2 md:col-span-1">
              <a href="/" className="flex items-center gap-2 mb-4 w-fit">
                <Image src="/logo.png" alt="Emlet" width={532} height={532} className="h-8 w-auto" />
              </a>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Generate high-converting marketing emails in seconds.<br />Idea to inbox, instantly.
              </p>
            </div>

            {/* Product */}
            <div>
              <h3 className="text-xs font-semibold tracking-widest text-muted-foreground uppercase mb-4">Product</h3>
              <ul className="space-y-3 text-sm text-muted-foreground">
                <li><a href="#how-it-works" className="hover:text-foreground transition-colors">How it works</a></li>
                <li><a href="#features" className="hover:text-foreground transition-colors">Features</a></li>
                <li><a href="#pricing" className="hover:text-foreground transition-colors">Pricing</a></li>
                <li><a href="/dashboard" className="hover:text-foreground transition-colors">Dashboard</a></li>
                {SHOW_TEMPLATES_IN_NAV && <li><a href="/templates" className="hover:text-foreground transition-colors">Templates</a></li>}
                <li><a href="/tools" className="hover:text-foreground transition-colors">Tools</a></li>
                <li><a href="/blog" className="hover:text-foreground transition-colors">Blog</a></li>
                <li><a href="/alternatives" className="hover:text-foreground transition-colors">Alternatives</a></li>
              </ul>
            </div>

            {/* Account */}
            <div>
              <h3 className="text-xs font-semibold tracking-widest text-muted-foreground uppercase mb-4">Account</h3>
              <ul className="space-y-3 text-sm text-muted-foreground">
                <li><a href="/sign-in" className="hover:text-foreground transition-colors">Sign in</a></li>
                <li><a href="/sign-up" className="hover:text-foreground transition-colors">Sign up</a></li>
              </ul>
            </div>

            {/* Support */}
            <div>
              <h3 className="text-xs font-semibold tracking-widest text-muted-foreground uppercase mb-4">Support</h3>
              <ul className="space-y-3 text-sm text-muted-foreground">
                <li><a href="mailto:support@emlet.app" className="hover:text-foreground transition-colors">support@emlet.app</a></li>
              </ul>
            </div>

            {/* Legal */}
            <div>
              <h3 className="text-xs font-semibold tracking-widest text-muted-foreground uppercase mb-4">Legal</h3>
              <ul className="space-y-3 text-sm text-muted-foreground">
                <li><a href="/terms" className="hover:text-foreground transition-colors">Terms of Service</a></li>
                <li><a href="/privacy" className="hover:text-foreground transition-colors">Privacy Policy</a></li>
                <li><a href="/refunds" className="hover:text-foreground transition-colors">Refund Policy</a></li>
                <li><CookieSettingsLink className="hover:text-foreground transition-colors" /></li>
              </ul>
            </div>
          </div>

          <div className="border-t border-border pt-8 flex flex-col sm:flex-row justify-between items-center gap-4">
            <p className="text-xs text-muted-foreground">
              © {new Date().getFullYear()} Emlet. All rights reserved.
            </p>
            <div className="flex items-center gap-4">
              <a href="https://x.com" aria-label="X / Twitter" className="text-muted-foreground hover:text-foreground transition-colors">
                <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                </svg>
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
