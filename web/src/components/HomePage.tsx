'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { createClient } from '@/lib/supabase/client';
import { getPaddle } from '@/lib/paddle/client';
import StarField from '@/components/StarField';
import { AnimatedShinyText } from '@/components/magicui/animated-shiny-text';
import { BorderBeam } from '@/components/magicui/border-beam';
import { BlurFade } from '@/components/magicui/blur-fade';
import { InteractiveGrid } from '@/components/magicui/interactive-grid';
import { MagicCard } from '@/components/magicui/magic-card';
import { DotPattern } from '@/components/magicui/dot-pattern';
import { Ripple } from '@/components/magicui/ripple';
import { EmailFlowBeam, EmailOrbit } from '@/components/home/HomeVisuals';
import { HeroDemo } from '@/components/home/HeroDemo';
import { TemplateMarquee } from '@/components/home/TemplateMarquee';
import { WordsReveal } from '@/components/magicui/words-reveal';
import type { User } from '@supabase/supabase-js';
import type { PlanType } from '@/lib/db/types';
import { SHOW_TEMPLATES_IN_NAV } from '@/lib/content/templates';
import CookieSettingsLink from '@/components/CookieSettingsLink';
import ThemeToggle from '@/components/ThemeToggle';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FaqList } from '@/components/FaqList';
import { faqPageJsonLdHtml } from '@/lib/faq-jsonld';
import ToolsMenu, { MobileToolsMenu } from '@/components/ToolsMenu';

// ── How-it-works steps ───────────────────────────────────────────────────────
// Each step shows a screenshot of the real app (public/images/how-it-works-*.webp), sized to the file.
const STEPS: { number: string; title: string; description: string; image: { src: string; width: number; height: number; alt: string } }[] = [
  {
    number: '01',
    title: 'Describe your email',
    description: 'Type what you want in plain English: a product launch, Black Friday promo, welcome email, or newsletter. No templates to fill in, no design decisions upfront.',
    image: { src: '/images/how-it-works-describe.webp', width: 1142, height: 507, alt: 'The Emlet prompt box with a café winter menu request, the Elegant style and a brand picked' },
  },
  {
    number: '02',
    title: 'AI generates a stunning design',
    description: 'Emlet writes the copy and builds a fully designed, brand-matched email in seconds. Beautiful layouts, compelling headlines, production-ready out of the box.',
    image: { src: '/images/how-it-works-generate.webp', width: 1400, height: 918, alt: 'A generated winter drinks menu email open in the Emlet editor, with its blocks listed on the left' },
  },
  {
    number: '03',
    title: 'Edit using AI, export & send',
    description: 'Fine-tune every block in the visual editor. Export pixel-perfect HTML and drop it into your email provider.',
    image: { src: '/images/how-it-works-edit.webp', width: 863, height: 433, alt: 'Asking Leo, the AI editor, to change the hero image, next to the Edit with AI and Publish buttons' },
  },
];

const FEATURES = [
  { title: 'Converts, not just looks good', desc: 'AI-written copy engineered to drive clicks, opens, and revenue. Not just pretty words.' },
  { title: '4 design styles', desc: 'Clean minimal, bold modern, warm classic and elegant, all optimised for inboxes.' },
  { title: 'Block-based editor', desc: 'Hero, CTA, testimonial, stats: every block fully editable without touching code.' },
  { title: 'Inbox-ready rendering', desc: 'Production HTML built for Gmail, Outlook, and Apple Mail, with fixes for Outlook’s quirks.' },
  { title: 'Publish or export', desc: 'Push straight to Klaviyo, Mailchimp, Brevo, or MailerLite, or export HTML for any other email tool.' },
  { title: 'Brand profiles', desc: 'Save your colors, voice & logo. Every email stays on-brand, every time.' },
];

const PROFESSIONAL_PRICE_ID = process.env.NEXT_PUBLIC_PADDLE_PRO_PRICE_ID ?? null;
// Beta launch pricing — set in Paddle as a $10-off-forever recurring discount.
// Unset this env var (Vercel) once the beta window ends to revert every new
// checkout to the standard $29 price, with no further code changes needed.
const BETA_DISCOUNT_CODE = process.env.NEXT_PUBLIC_PADDLE_BETA_DISCOUNT_CODE || null;

const FAQS = [
  { q: 'How does Emlet generate emails?', a: "You describe your campaign in plain English. Emlet's AI writes the copy, selects a layout, applies your brand colors, and outputs production-ready HTML and TSX, all in seconds." },
  { q: 'What email platforms does Emlet work with?', a: 'Connect Klaviyo, Mailchimp, Brevo, or MailerLite and publish your email there in one click. For any other platform that accepts HTML, like SendGrid, ConvertKit, or HubSpot, export the HTML and paste it in.' },
  { q: 'Do I need design or coding skills?', a: 'Not at all. Type what you want and Emlet handles the design and code. Every block is also editable in the visual editor. No code required.' },
  { q: 'What do I get for free?', a: `No credit card required: 5 AI actions every month — generate, AI-edit, or regenerate a block, split however you like — plus 3 test sends every month and 1 active brand profile. Upgrade to Professional (${BETA_DISCOUNT_CODE ? '$19/mo during the beta' : '$29/mo'}) any time for unlimited use of all of it.` },
  { q: 'Do unused trial actions roll over or reset?', a: "AI actions and test sends reset to their full amount at the start of each month — unused ones don't roll over. Your brand profile slot is a capacity of 1, not a one-time trial: delete your current one and you can immediately create another. Upgrading is what unlocks unlimited use of everything." },
  { q: 'Can I use my own brand colors and logo?', a: 'Yes. Create a Brand Profile with your colors, typography, and logo. Every email you generate automatically stays on-brand.' },
  { q: 'Will my emails look right in every inbox?', a: 'Every email is production-ready HTML built for Gmail, Outlook, Apple Mail, and other major inboxes, with extra fixes for Outlook’s older rendering engine. Send yourself a test email to check it before your campaign goes out.' },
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


function CheckIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
    </svg>
  );
}

/** The homepage. `templateGallery` is rendered on the server (it reads the template library) and passed in. */
export default function HomePage({ templateGallery }: { templateGallery?: ReactNode }) {
  const router = useRouter();
  const [streamingText, setStreamingText] = useState('');
  const [currentExampleIndex, setCurrentExampleIndex] = useState(0);
  const [isUserTyping, setIsUserTyping] = useState(false);
  const [userInput, setUserInput] = useState('');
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
  // hero, StarField, and hero screenshot all mount/settle after first paint,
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
<div className="landing-page relative min-h-screen bg-black text-white font-sans overflow-x-hidden">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'SoftwareApplication',
            name: 'Emlet',
            url: 'https://www.emlet.app',
            description: 'Generate beautiful, on-brand emails in seconds with AI. Just describe your campaign and get brand-matched HTML emails ready to send.',
            applicationCategory: 'BusinessApplication',
            operatingSystem: 'Web',
            // Both plans as the pricing section shows them: Free Trial, and Professional at the price on the card
            // ($19 while the beta discount is on, else $29), billed monthly.
            offers: [
              { '@type': 'Offer', name: 'Free Trial', price: '0', priceCurrency: 'USD', url: 'https://www.emlet.app/#pricing' },
              {
                '@type': 'Offer',
                name: 'Professional',
                price: BETA_DISCOUNT_CODE ? '19' : '29',
                priceCurrency: 'USD',
                url: 'https://www.emlet.app/#pricing',
                priceSpecification: {
                  '@type': 'UnitPriceSpecification',
                  price: BETA_DISCOUNT_CODE ? '19' : '29',
                  priceCurrency: 'USD',
                  billingDuration: 'P1M',
                },
              },
            ],
          }),
        }}
      />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqPageJsonLdHtml(FAQS) }} />
      <StarField />
      {/* ── Try for free announcement pill ──────────────────────────────────── */}
      <div className="relative z-50 flex items-center justify-center gap-3 bg-primary-bright/10 border-b border-white/5 px-4 py-2 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-bright/10 border border-primary-bright/30 px-3 py-0.5 text-xs font-semibold text-primary tracking-wide uppercase">Free</span>
        <AnimatedShinyText className="text-xs">Try for free, no credit card required.</AnimatedShinyText>
        <a href="/sign-up" className="text-xs font-semibold text-white underline underline-offset-2 hover:text-primary transition-colors whitespace-nowrap">Start free →</a>
      </div>
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 backdrop-blur-xl border-b border-white/5">
        <div className="mx-auto grid max-w-6xl grid-cols-[1fr_auto] items-center gap-4 px-4 py-3 md:grid-cols-[auto_1fr_auto] md:px-6 md:py-4">
          <a href="/" className="flex items-center gap-2 group">
            <Image src="/logo.png" alt="Emlet" width={183} height={256} priority className="h-7 w-auto md:h-8" />
          </a>
          <nav className="hidden items-center justify-center gap-6 whitespace-nowrap text-sm text-white/70 md:flex lg:gap-8">
            <a href="#how-it-works" className="transition-colors hover:text-white">How it works</a>
            <a href="#features" className="transition-colors hover:text-white">Features</a>
            <a href="#pricing" className="transition-colors hover:text-white">Pricing</a>
            <a href="#faq" className="transition-colors hover:text-white">FAQ</a>
            {/* Templates and Tools are in the mobile menu and the footer; they join this bar from lg up, where it has room. */}
            {SHOW_TEMPLATES_IN_NAV && <a href="/templates" className="hidden transition-colors hover:text-white lg:inline">Templates</a>}
            <ToolsMenu className="hidden lg:block" />
            <a href="/blog" className="transition-colors hover:text-white">Blog</a>
          </nav>
          {/* Desktop auth buttons */}
          <div className="hidden items-center justify-end gap-3 whitespace-nowrap md:flex">
            <ThemeToggle />
            {user ? (
              <>
                {isPaidUser && (
                  <Button variant="outline" size="sm" onClick={handleManageBilling} disabled={portalLoading}>
                    {portalLoading ? 'Loading…' : 'Manage billing'}
                  </Button>
                )}
                <Button asChild variant="ink" size="sm">
                  <a href="/dashboard">Dashboard</a>
                </Button>
              </>
            ) : (
              <>
                <Button asChild variant="outline" size="sm">
                  <a href="/sign-in">Sign in</a>
                </Button>
                <Button asChild variant="ink" size="sm">
                  <a href="/sign-up">Get started free</a>
                </Button>
              </>
            )}
          </div>
          {/* Mobile: sign-in/dashboard link + hamburger */}
          <div className="flex items-center gap-2 md:hidden">
            <ThemeToggle size="sm" />
            {user ? (
              <Button asChild variant="outline" size="sm">
                <a href="/dashboard">Dashboard</a>
              </Button>
            ) : (
              <Button asChild variant="outline" size="sm">
                <a href="/sign-in">Sign in</a>
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label="Toggle menu"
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
            </Button>
          </div>
        </div>
        {/* Mobile drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-white/8 bg-black/95 px-4 py-4 md:hidden">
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
                    className="rounded-lg px-3 py-2.5 text-sm text-white/70 hover:bg-white/5 hover:text-white transition-colors"
                  >
                    {link.label}
                  </a>
                ),
              )}
            </nav>
            <div className="mt-4 pt-4 border-t border-white/8 flex flex-col gap-2">
              {user ? (
                <Button asChild variant="ink" className="w-full">
                  <a href="/dashboard">Dashboard</a>
                </Button>
              ) : (
                <Button asChild variant="ink" className="w-full">
                  <a href="/sign-up">Get started free →</a>
                </Button>
              )}
              {isPaidUser && (
                <Button variant="outline" className="w-full" onClick={handleManageBilling}>
                  Manage billing
                </Button>
              )}
            </div>
          </div>
        )}
      </header>

      <main>
      {/* ── Hero / Generator ───────────────────────────────────────────────── */}
      <section className="relative z-10 overflow-hidden">
        {/* A faint grid whose squares light up in orange under the cursor; it fades out toward the bottom so the hero runs into the page. */}
        <InteractiveGrid className="absolute inset-0 [mask-image:radial-gradient(ellipse_90%_75%_at_50%_40%,black_45%,transparent)]" />
        {/* Soft orange rings breathing out from behind the headline. */}
        <Ripple className="-top-[8%] lg:-left-[24%]" />
        <div className="relative mx-auto grid min-h-[calc(100vh-var(--hero-offset,88px))] max-w-6xl items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1.08fr_1fr] lg:gap-14 lg:py-10">
        <div className="w-full space-y-5 text-center lg:text-left">
          <div className="space-y-4">
            <BlurFade delay={0.05}>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-surface/80 px-3 py-1 text-xs font-medium text-white/70 shadow-sm backdrop-blur">
                <span className="size-1.5 rounded-full bg-primary-bright motion-safe:animate-pulse" aria-hidden />
                AI email designer for small businesses
              </span>
            </BlurFade>
            <h1 className="text-[2rem] font-black tracking-[-0.035em] text-white sm:text-5xl md:text-6xl lg:text-[3.6rem] xl:text-[4rem] leading-[1.02]">
              Generate beautiful,
              <br />
              on-brand emails
              <br />
              <span className="text-primary">
                in seconds.
              </span>
            </h1>
            <p className="mx-auto max-w-2xl text-sm text-white/60 sm:text-base md:text-lg leading-relaxed lg:mx-0 lg:max-w-xl">
              Describe your campaign. Emlet's AI writes copy that converts, designs the layout, and outputs
              production-ready HTML, faster than writing a single subject line.
            </p>
          </div>

          {/* Generator input */}
          <div className="relative group text-left">
            <div className="relative rounded-2xl border border-white/10 bg-black/90 p-1.5 shadow-2xl backdrop-blur-sm transition-[border-color,box-shadow] group-hover:border-primary-bright/50 group-focus-within:border-primary-bright/60 group-focus-within:ring-4 group-focus-within:ring-primary-bright/15">
              <textarea
                aria-label="Describe the email you want to create"
                value={isUserTyping ? userInput : streamingText}
                placeholder={isUserTyping ? 'Describe the email you want to create...' : ''}
                onFocus={() => { setIsUserTyping(true); setStreamingText(''); }}
                onChange={(e) => { setIsUserTyping(true); setUserInput(e.target.value); setStreamingText(e.target.value); }}
                className="w-full resize-none rounded-xl border-0 bg-black/60 px-5 py-3 text-base text-white/60 placeholder-white/30 focus:outline-none focus:ring-2 focus:ring-primary focus:text-white min-h-[100px] max-h-[120px]"
              />
              <div className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
                <div className="flex items-center gap-2 text-xs text-white/60">
                  <svg className="h-3.5 w-3.5 flex-shrink-0 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                  <span className="text-primary">AI-powered</span>
                  <span className="hidden sm:inline text-white/60">·</span>
                  <span className="hidden sm:inline">HTML export</span>
                </div>
                <Button variant="ink" onClick={handleGenerateEmail} className="w-full sm:w-auto">
                  Generate Email →
                </Button>
              </div>
            </div>
          </div>

          {/* Quick prompts */}
          <div className="flex flex-wrap items-center gap-2 justify-center lg:justify-start">
            <span className="text-xs text-white/60">Try:</span>
            {['Product launch + 40% off', 'Customer win-back', 'Holiday promotion', 'Welcome newsletter'].map((prompt, i) => (
              <Button
                key={prompt}
                variant="outline"
                size="sm"
                onClick={() => { setIsUserTyping(true); setUserInput(prompt); setStreamingText(prompt); }}
                style={{ animationDelay: `${i * 80}ms` }}
              >
                {prompt}
              </Button>
            ))}
          </div>

          <p className="text-xs text-white/60">
            No credit card required · 5 free AI actions every month · upgrade anytime
          </p>
        </div>
        {/* Scripted live demo: a prompt types itself and a sample email builds block by block (no AI call). */}
        <BlurFade delay={0.25} offset={14} className="w-full">
          <HeroDemo className="mx-auto max-w-[520px] lg:max-w-none" />
        </BlurFade>
        </div>
      </section>

      {/* ── Where your email goes: an idea flows into Emlet, then out to the email tools it really publishes to ── */}
      <section aria-labelledby="works-with" className="relative z-10 mx-auto max-w-4xl px-4 sm:px-6 pb-20">
        <BlurFade inView offset={12}>
          <p id="works-with" className="mb-5 text-center text-xs font-semibold uppercase tracking-widest text-white/60">
            Publish in one click to the tool you already use
          </p>
          <EmailFlowBeam />
        </BlurFade>
      </section>

      {/* ── Made with Emlet: a tilted, drifting wall of emails; hovering a row stops it ── */}
      <section aria-labelledby="made-with-emlet" className="relative z-10 pb-20">
        <div className="mx-auto max-w-6xl px-4 text-center sm:px-6">
          <BlurFade inView offset={10}>
            <p className="mb-4 inline-flex rounded-full border border-primary-bright/25 bg-primary-bright/[0.06] px-3 py-1 text-xs font-semibold uppercase tracking-widest text-primary">Made with Emlet</p>
          </BlurFade>
          <WordsReveal
            text="Emails that look like your brand"
            accentFrom={4}
            className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-white mb-4"
          />
          <BlurFade inView delay={0.2} offset={10}>
            <p id="made-with-emlet" className="text-base text-white/50 max-w-xl mx-auto">
              Cafés, shops, gyms and bookshops: every one built from Emlet's own blocks, in seconds.
            </p>
          </BlurFade>
        </div>
        <BlurFade inView delay={0.15} offset={20} className="mt-4">
          <TemplateMarquee />
        </BlurFade>
      </section>

      {/* ── Hero image (email editor screenshot) ──────────────────────────── */}
      <section className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 pb-24">
        <div className="relative rounded-2xl border border-white/10 overflow-hidden shadow-2xl shadow-pure-black/60">
          {/* Glow behind the image */}
          <div className="relative aspect-[16/9] w-full bg-white/5 flex items-center justify-center">
            {/* ↓ Replace src with your actual screenshot/GIF */}
            <Image
              src="/images/editor-screenshot.webp"
              alt="The Emlet email editor: the layers of a winter drinks menu email on the left and the email itself in the middle"
              fill
              sizes="(max-width: 1152px) 100vw, 1152px"
              className="object-cover object-top"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
                (e.target as HTMLImageElement).parentElement!.querySelector('.placeholder')!.classList.remove('hidden');
              }}
            />
            <div className="placeholder hidden absolute inset-0 flex flex-col items-center justify-center gap-3 text-white/20">
              <svg className="w-12 h-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              <p className="text-sm">Add your editor screenshot to <code className="text-white/40">/public/images/editor-screenshot.webp</code></p>
            </div>
          </div>
          <BorderBeam size={120} duration={10} borderWidth={1.5} />
        </div>
        {/* Caption */}
        <p className="mt-4 text-center text-xs text-white/60">
          The Emlet email editor: write once, deploy anywhere
        </p>
      </section>

      {/* ── Example emails (hidden until the template library has published templates) ── */}
      {templateGallery}

      {/* ── How it works ───────────────────────────────────────────────────── */}
      <section id="how-it-works" className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 py-20 md:py-28 scroll-mt-24">
        <div className="text-center mb-16">
          <p className="mb-4 inline-flex rounded-full border border-primary-bright/25 bg-primary-bright/[0.06] px-3 py-1 text-xs font-semibold uppercase tracking-widest text-primary">How it works</p>
          <WordsReveal
            text="From idea to inbox in 3 steps"
            className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-white mb-4"
          />
          <BlurFade inView delay={0.2} offset={10}>
            <p className="text-base text-white/50 max-w-xl mx-auto">
              No design skills needed. No blank-page anxiety. Just describe your campaign and get a high-converting email, ready to send.
            </p>
          </BlurFade>
        </div>

        <div className="space-y-20 md:space-y-28">
          {STEPS.map((step, i) => (
            <BlurFade key={step.number} inView offset={12}>
            <div
              className={`flex flex-col ${i % 2 === 1 ? 'md:flex-row-reverse' : 'md:flex-row'} items-center gap-10 md:gap-16`}
            >
              {/* Text */}
              <div className="flex-1 space-y-4">
                <span className="text-6xl font-black text-white/5">{step.number}</span>
                <h3 className="text-2xl sm:text-3xl font-bold text-white -mt-4">{step.title}</h3>
                <p className="text-white/55 leading-relaxed">{step.description}</p>
              </div>

              {/* Screenshot of the step, on a soft panel */}
              <div className="flex-1 w-full">
                <div className="flex aspect-[16/10] items-center justify-center rounded-2xl border border-white/10 bg-surface-raised p-4 shadow-[0_24px_60px_-28px_rgb(15_23_42/0.35)] sm:p-6">
                  <Image
                    src={step.image.src}
                    alt={step.image.alt}
                    width={step.image.width}
                    height={step.image.height}
                    sizes="(max-width: 768px) 90vw, 540px"
                    className="h-auto max-h-full w-auto max-w-full rounded-lg border border-white/10 shadow-[0_12px_32px_-16px_rgb(15_23_42/0.4)]"
                  />
                </div>
              </div>
            </div>
            </BlurFade>
          ))}
        </div>
      </section>

      {/* ── Features grid ──────────────────────────────────────────────────── */}
      <section id="features" className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 py-20 md:py-28 scroll-mt-24">
        <div className="text-center mb-14">
          <p className="mb-4 inline-flex rounded-full border border-primary-bright/25 bg-primary-bright/[0.06] px-3 py-1 text-xs font-semibold uppercase tracking-widest text-primary">Features</p>
          <WordsReveal
            text="Everything you need to convert"
            className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-white mb-4"
          />
          <BlurFade inView delay={0.2} offset={10}>
            <p className="text-base text-white/50 max-w-xl mx-auto">
              High-converting emails, production-ready designs, and brand consistency, all generated in seconds.
            </p>
          </BlurFade>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURES.map((f, i) => (
            <BlurFade key={f.title} inView delay={0.05 * i} className="h-full">
            {/* Magic Card: a spotlight follows the cursor across the card, like the dots in the hero. */}
            <MagicCard className="h-full shadow-sm">
              <Card className="h-full border-0 bg-transparent shadow-none">
                <CardHeader>
                  <CardTitle>{f.title}</CardTitle>
                  <CardDescription className="leading-relaxed">{f.desc}</CardDescription>
                </CardHeader>
              </Card>
            </MagicCard>
            </BlurFade>
          ))}
        </div>
      </section>

      {/* ── Pricing ─────────────────────────────────────────────────────────── */}
      <section id="pricing" className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6 py-20 md:py-28 scroll-mt-36">
        <div className="text-center mb-14">
          <p className="mb-4 inline-flex rounded-full border border-primary-bright/25 bg-primary-bright/[0.06] px-3 py-1 text-xs font-semibold uppercase tracking-widest text-primary">Pricing</p>
          <BlurFade inView offset={12}>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-white mb-4">
              Try it free. Then go{' '}
              <span className="text-primary">unlimited</span>.
            </h2>
          </BlurFade>
          <BlurFade inView delay={0.15} offset={10}>
            <p className="text-base text-white/50 max-w-xl mx-auto">
              Start with a real, no-card-required trial. When you're ready for more, Professional removes
              every limit for one flat price.
            </p>
          </BlurFade>
        </div>

        <BlurFade inView delay={0.1} offset={16}>
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.15fr] gap-5 items-stretch">
          {/* Free Trial card */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-7 sm:p-8 flex flex-col gap-6">
            <div>
              <p className="text-white/50 text-sm font-semibold uppercase tracking-widest mb-2">Free Trial</p>
              <div className="flex items-end gap-1 mb-1">
                <span className="text-3xl font-black text-white">$0</span>
                <span className="text-white/60 mb-0.5 text-sm">/mo, no card needed</span>
              </div>
              <p className="text-white/60 text-sm">Try the real product before you pay.</p>
            </div>

            <ul className="flex flex-col gap-3.5 flex-1">
              {TRIAL_ITEMS.map((item) => (
                <li key={item.label} className="flex items-start gap-3">
                  <CheckIcon className="w-4 h-4 mt-0.5 shrink-0 text-white/40" />
                  <div>
                    <p className="text-sm text-white/85 font-medium leading-tight">{item.label}</p>
                    <p className="text-xs text-white/60 leading-snug mt-0.5">{item.desc}</p>
                  </div>
                </li>
              ))}
            </ul>

            {user ? (
              <Button asChild variant="outline" className="w-full">
                <a href="/dashboard">Go to dashboard</a>
              </Button>
            ) : (
              <Button asChild variant="outline" className="w-full">
                <a href="/sign-up">Start free trial</a>
              </Button>
            )}
          </div>

          {/* Professional card — the centerpiece */}
          <div className="relative rounded-2xl border border-primary-bright/40 bg-primary-bright/[0.04] shadow-lg shadow-primary-bright/10 p-7 sm:p-8 flex flex-col gap-6">
            <div className="absolute -top-3 left-7 px-3 py-0.5 rounded-full bg-primary text-on-primary text-xs font-black uppercase tracking-wide">
              {isPaidUser ? 'Your plan' : BETA_DISCOUNT_CODE ? 'Beta pricing - locked in forever' : 'Unlock everything'}
            </div>
            <BorderBeam size={90} duration={8} colorFrom="var(--primary-bright)" colorTo="var(--primary)" />

            <div>
              <p className="text-white/50 text-sm font-semibold uppercase tracking-widest mb-2">Professional</p>
              <div className="flex items-end gap-2 mb-1">
                {BETA_DISCOUNT_CODE && (
                  <span className="text-xl text-white/30 line-through mb-1.5">$29</span>
                )}
                <span className="text-4xl font-black text-white">{BETA_DISCOUNT_CODE ? '$19' : '$29'}</span>
                <span className="text-white/60 mb-1">/mo</span>
              </div>
              <p className="text-white/60 text-sm">
                {BETA_DISCOUNT_CODE
                  ? 'Beta price, locked in for as long as you stay subscribed.'
                  : 'No limits, no per-email cost. Cancel anytime.'}
              </p>
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 flex-1">
              {PROFESSIONAL_FEATURES.map((feature) => (
                <li key={feature} className="flex items-center gap-2.5 text-sm text-white/85">
                  <CheckIcon className="w-4 h-4 shrink-0 text-brand-lime" />
                  {feature}
                </li>
              ))}
            </ul>

            {isPaidUser ? (
              <Button variant="outline" className="w-full" disabled>
                Current plan
              </Button>
            ) : (
              <Button onClick={handleUpgrade} disabled={checkoutLoading} className="w-full">
                {checkoutLoading ? 'Opening checkout…' : user ? 'Upgrade to Professional' : 'Sign up & upgrade'}
              </Button>
            )}
          </div>
        </div>
        </BlurFade>
      </section>

      {/* ── Your data (each point is from the privacy policy; keep them in step) ── */}
      <section aria-labelledby="your-data" className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 py-16">
        <div className="text-center mb-10">
          <p className="mb-4 inline-flex rounded-full border border-primary-bright/25 bg-primary-bright/[0.06] px-3 py-1 text-xs font-semibold uppercase tracking-widest text-primary">Your data</p>
          <WordsReveal
            text="Your emails stay yours"
            className="text-2xl sm:text-3xl md:text-4xl font-black tracking-tight text-white"
          />
          <span id="your-data" className="sr-only">Your data</span>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[
            { title: 'Never used to train AI', desc: 'Your prompts and emails are not used to train AI models, ours or our providers’.' },
            { title: 'We never see your card', desc: 'Payments run through Paddle, our merchant of record. Your card details never touch Emlet.' },
            { title: 'You stay in control', desc: 'Emlet designs your emails; your own email tool sends them. Export your HTML, or delete your account anytime.' },
          ].map((item, i) => (
            <BlurFade key={item.title} inView delay={0.05 * i} className="h-full">
              <Card className="h-full">
                <CardHeader>
                  <CardTitle>{item.title}</CardTitle>
                  <CardDescription className="leading-relaxed">{item.desc}</CardDescription>
                </CardHeader>
              </Card>
            </BlurFade>
          ))}
        </div>
        <p className="mt-6 text-center text-sm text-white/50">
          Details in our{' '}
          <a href="/privacy" className="underline underline-offset-2 hover:text-white">privacy policy</a>.
        </p>
      </section>

      {/* ── About + FAQ ────────────────────────────────────────────────────── */}
      <section className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 py-20 md:py-28">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-16">

          {/* About / founder note */}
          <div>
            <p className="text-xs font-semibold tracking-widest text-primary/60 uppercase mb-6">About</p>
            <div className="flex items-center gap-4 mb-6">
              {/* Photo — replace src with the real headshot at /public/images/founder-aarya.jpg */}
              <div className="relative flex-shrink-0 w-14 h-14">
                <img
                  src="/images/founder-aarya.jpg"
                  alt="Aarya, founder of Emlet"
                  className="w-14 h-14 rounded-full object-cover border-2 border-white/10"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = 'none';
                    (e.target as HTMLImageElement).parentElement!.querySelector('.founder-placeholder')!.classList.remove('hidden');
                  }}
                />
                <div className="founder-placeholder hidden absolute inset-0 flex items-center justify-center rounded-full border-2 border-white/10 bg-primary-bright/10 text-lg font-black text-white">
                  A
                </div>
              </div>
              <p className="text-2xl sm:text-3xl font-bold text-white">
                Hi, I'm Aarya 👋🏻
              </p>
            </div>
            <div className="space-y-4">
              <p className="text-base sm:text-lg text-white/70 leading-relaxed">
                I'm a founder myself, and I know the struggle of putting together a marketing email that actually looks good, fast.
              </p>
              <p className="text-base sm:text-lg text-white/70 leading-relaxed">
                Every time I needed one, I was either stuck fighting a clunky template builder for hours, or paying a designer just to change a headline.
              </p>
              <p className="text-base sm:text-lg text-white/70 leading-relaxed">
                I wanted a simple, affordable, and time-efficient way to go from an idea to a ready-to-send email, and that's how Emlet started.
              </p>
            </div>
          </div>

          {/* FAQ */}
          <div id="faq" className="scroll-mt-24">
            <p className="text-xs font-semibold tracking-widest text-primary/60 uppercase mb-6">FAQ</p>
            <FaqList faqs={FAQS} />
          </div>

        </div>
      </section>

      {/* ── CTA: the pitch on one side, what Emlet handles orbiting the logo on the other ── */}
      <section className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6 py-20">
        <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-surface px-6 py-12 shadow-sm sm:px-12 md:py-14">
          <DotPattern className="fill-white/15 [mask-image:radial-gradient(420px_circle_at_75%_50%,black,transparent)]" />
          <div className="relative grid items-center gap-10 md:grid-cols-[1.1fr_1fr]">
            <div className="text-center md:text-left">
              <WordsReveal
                text="Start generating high-converting marketing emails today"
                accentFrom={3}
                className="text-3xl font-black tracking-[-0.03em] text-white sm:text-4xl md:text-5xl mb-4 leading-[1.05]"
              />
              <p className="text-base text-white/60 mb-8 max-w-lg mx-auto md:mx-0">
                Try it free, with 5 AI actions every month and no credit card. Get your first email in under 60 seconds.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center md:justify-start gap-3">
                <Button asChild variant="ink" size="lg">
                  <a href="/sign-up">Get started free →</a>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <a href="#pricing">See pricing</a>
                </Button>
              </div>
            </div>
            <EmailOrbit className="mx-auto" />
          </div>
        </div>
      </section>

      </main>

      {/* ── Footer ─────────────────────────────────────────────────────────── */}
      <footer className="relative z-10 border-t border-white/8 bg-black/80 backdrop-blur-sm">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-8 mb-10">
            {/* Brand */}
            <div className="col-span-2 md:col-span-1">
              <a href="/" className="flex items-center gap-2 mb-4 w-fit">
                <Image src="/logo.png" alt="Emlet" width={183} height={256} className="h-8 w-auto" />
              </a>
              <p className="text-sm text-white/60 leading-relaxed">
                Generate beautiful, on-brand emails in seconds.<br />Idea to inbox, instantly.
              </p>
            </div>

            {/* Product */}
            <div>
              <h3 className="text-xs font-semibold tracking-widest text-white/60 uppercase mb-4">Product</h3>
              <ul className="space-y-3 text-sm text-white/50">
                <li><a href="#how-it-works" className="hover:text-white transition-colors">How it works</a></li>
                <li><a href="#features" className="hover:text-white transition-colors">Features</a></li>
                <li><a href="#pricing" className="hover:text-white transition-colors">Pricing</a></li>
                <li><a href="/dashboard" className="hover:text-white transition-colors">Dashboard</a></li>
                {SHOW_TEMPLATES_IN_NAV && <li><a href="/templates" className="hover:text-white transition-colors">Templates</a></li>}
                <li><a href="/tools" className="hover:text-white transition-colors">Tools</a></li>
                <li><a href="/blog" className="hover:text-white transition-colors">Blog</a></li>
                <li><a href="/alternatives" className="hover:text-white transition-colors">Alternatives</a></li>
                <li><a href="/for/shops" className="hover:text-white transition-colors">For shops & cafés</a></li>
              </ul>
            </div>

            {/* Account */}
            <div>
              <h3 className="text-xs font-semibold tracking-widest text-white/60 uppercase mb-4">Account</h3>
              <ul className="space-y-3 text-sm text-white/50">
                <li><a href="/sign-in" className="hover:text-white transition-colors">Sign in</a></li>
                <li><a href="/sign-up" className="hover:text-white transition-colors">Sign up</a></li>
              </ul>
            </div>

            {/* Support */}
            <div>
              <h3 className="text-xs font-semibold tracking-widest text-white/60 uppercase mb-4">Support</h3>
              <ul className="space-y-3 text-sm text-white/50">
                <li><a href="mailto:support@emlet.app" className="hover:text-white transition-colors">support@emlet.app</a></li>
              </ul>
            </div>

            {/* Legal */}
            <div>
              <h3 className="text-xs font-semibold tracking-widest text-white/60 uppercase mb-4">Legal</h3>
              <ul className="space-y-3 text-sm text-white/50">
                <li><a href="/terms" className="hover:text-white transition-colors">Terms of Service</a></li>
                <li><a href="/privacy" className="hover:text-white transition-colors">Privacy Policy</a></li>
                <li><a href="/refunds" className="hover:text-white transition-colors">Refund Policy</a></li>
                <li><CookieSettingsLink className="hover:text-white transition-colors" /></li>
              </ul>
            </div>
          </div>

          <div className="border-t border-white/8 pt-8 flex flex-col sm:flex-row justify-between items-center gap-4">
            <p className="text-xs text-white/60">
              © {new Date().getFullYear()} Emlet. All rights reserved.
            </p>
            <div className="flex items-center gap-4">
              <a href="https://x.com" aria-label="X / Twitter" className="text-white/30 hover:text-white transition-colors">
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
