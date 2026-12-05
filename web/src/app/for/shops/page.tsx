import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import MarketingLayout from '@/components/MarketingLayout';
import { ShopsPromptBox, StartWithPrompt } from '@/components/shops/ShopsPromptBox';
import { EmailFlowBeam } from '@/components/home/HomeVisuals';
import { BlurFade } from '@/components/magicui/blur-fade';
import { BorderBeam } from '@/components/magicui/border-beam';
import { DotPattern } from '@/components/magicui/dot-pattern';
import { MagicCard } from '@/components/magicui/magic-card';
import { WordsReveal } from '@/components/magicui/words-reveal';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FaqList } from '@/components/FaqList';
import { faqPageJsonLdHtml } from '@/lib/faq-jsonld';
import { DEFAULT_OG_IMAGE } from '@/lib/seo';

const SITE_URL = 'https://www.emlet.app';
const PAGE_URL = `${SITE_URL}/for/shops`;
const TITLE = 'Email designer for shops, cafés and venues';
const DESCRIPTION =
  'Say what’s happening at your shop and Emlet writes and designs the email in your colours. Send it from Mailchimp, Brevo, MailerLite or Klaviyo.';

export const metadata: Metadata = {
  title: `${TITLE} | Emlet`,
  description: DESCRIPTION,
  alternates: { canonical: PAGE_URL },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: PAGE_URL,
    siteName: 'Emlet',
    type: 'website',
    // Next.js doesn't merge openGraph with the layout's, so the share image has to be listed here too.
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: [DEFAULT_OG_IMAGE.url],
  },
};

// Same env var the homepage reads: set during the beta, unset to show the standard price.
const BETA = Boolean(process.env.NEXT_PUBLIC_PADDLE_BETA_DISCOUNT_CODE);

const EXAMPLES = [
  {
    business: 'Record shop',
    prompt: 'Welcome email for new subscribers to our record shop, with early looks at new arrivals and first pick of rare pressings',
    image: '/template-previews/retro-welcome-record-store-full.webp',
    alt: 'A retro welcome email from a record shop',
  },
  {
    business: 'Bakery',
    prompt: 'Valentine’s heart cookie boxes in three sizes, with an Order button for each',
    image: '/template-previews/retro-valentines-bakery-offer-full.webp',
    alt: 'A Valentine’s offer email from a small bakery',
  },
  {
    business: 'Venue',
    prompt: 'Invite to our listening night: one album start to finish, 40 seats, drinks at the bar afterwards',
    image: '/template-previews/bauhaus-listening-night-invitation-full.webp',
    alt: 'An invitation email to a listening night at a small venue',
  },
];

const PROMISES = [
  { title: 'Design in Emlet', desc: 'One sentence in, a finished email out, in your shop’s colours.' },
  { title: 'Send with your tool', desc: 'Publish straight to Mailchimp, Klaviyo, Brevo or MailerLite, or copy the HTML into anything else.' },
  { title: 'Keep your list where it is', desc: 'No moving contacts, no new sending account, no per-contact fees.' },
];

const STEPS = [
  { title: 'Add your website', desc: 'Emlet picks up your shop’s name, colours and tone. Add your logo and it’s saved with your brand.' },
  { title: 'Say what’s happening', desc: 'A sale, an event, a new menu, a holiday. One sentence is enough.' },
  { title: 'Send it your way', desc: 'Change anything you like in the editor, then publish to your email tool or copy the HTML.' },
];

const IDEAS = [
  { title: 'Holiday opening hours', prompt: 'Our holiday opening hours, plus a thank-you to our regulars for a great year' },
  { title: 'New Year sale', prompt: 'New Year sale: 20% off selected items for the first week of January' },
  { title: 'Valentine’s offer', prompt: 'Valentine’s gift boxes in three sizes, order by the 12th for collection' },
  { title: 'Spring menu', prompt: 'Our spring menu is here: three new dishes and a new house drink' },
  { title: 'Live music night', prompt: 'Live music night this Friday at 8pm, free entry, first drink half price' },
  { title: 'Loyalty thank-you', prompt: 'A thank-you to our loyal customers with a 10% off code for their next visit' },
];

const REASONS = [
  { title: 'No moving your list', desc: 'Emlet works with the email tool and subscribers you already have.' },
  { title: 'No builder to learn', desc: 'You start from one sentence, not a blank canvas of blocks and columns.' },
  { title: 'One flat price', desc: 'Pro costs the same whether you have 200 subscribers or 20,000.' },
];

const FAQS = [
  { q: 'Do I need a designer?', a: 'No. You describe the email, Emlet designs it, and you can change any part of it in the editor.' },
  { q: 'Does Emlet send my emails?', a: 'No. Emlet makes the email. You send it from Mailchimp, Brevo, MailerLite, Klaviyo or any email tool that takes HTML.' },
  { q: 'Which email tools work?', a: 'Klaviyo, Mailchimp, Brevo and MailerLite in one click. Anything else that accepts HTML by copying the HTML in.' },
  { q: 'Can I use my own photos and logo?', a: 'Yes. Upload your photos in the editor, and save your logo with your brand so every email uses it.' },
  {
    q: 'What does it cost?',
    a: `Free gives you 5 AI actions and 3 test sends every month. Pro is ${BETA ? '$19 a month during the beta' : '$29 a month'} for unlimited use, with no limit on list size.`,
  },
];

const breadcrumbJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
    { '@type': 'ListItem', position: 2, name: 'For shops, cafés and venues', item: PAGE_URL },
  ],
};

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-4 inline-flex rounded-full border border-primary-bright/25 bg-primary-bright/[0.06] px-3 py-1 text-xs font-semibold uppercase tracking-widest text-primary">
      {children}
    </p>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
    </svg>
  );
}

export default function ShopsLandingPage() {
  return (
    <MarketingLayout contentClassName="max-w-6xl">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqPageJsonLdHtml(FAQS) }} />

      {/* ── 1. Hero: the pitch and a prompt box already filled with a shop example ── */}
      <section className="relative -mt-4 grid items-center gap-12 pb-20 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
        <DotPattern className="fill-white/10 [mask-image:radial-gradient(520px_circle_at_30%_40%,black,transparent)]" />
        <div className="relative space-y-6 text-center lg:text-left">
          <BlurFade delay={0.05}>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-surface/80 px-3 py-1 text-xs font-medium text-white/70 shadow-sm">
              <span className="size-1.5 rounded-full bg-primary-bright" aria-hidden />
              For shops, cafés and venues
            </span>
          </BlurFade>
          <h1 className="text-4xl font-black leading-[1.04] tracking-[-0.035em] text-white sm:text-5xl lg:text-[3.4rem]">
            Your shop’s next email,
            <br />
            <span className="text-primary">designed in a minute.</span>
          </h1>
          <p className="mx-auto max-w-xl text-base leading-relaxed text-white/60 sm:text-lg lg:mx-0">
            Emlet writes and designs your shop’s marketing emails in your own colours, and you send them from
            Mailchimp, Brevo, MailerLite or Klaviyo to the list you already have. Say what’s happening, a sale, a gig,
            a new menu, and the email is ready to edit and send.
          </p>
          <ShopsPromptBox />
        </div>

        <BlurFade delay={0.2} offset={14} className="relative mx-auto w-full max-w-[380px]">
          <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-surface shadow-[0_24px_60px_-28px_rgb(15_23_42/0.45)]">
            <div className="relative aspect-[3/4] w-full">
              <Image
                src="/template-previews/retro-welcome-record-store-full.webp"
                alt="A finished email for a record shop, made in Emlet"
                fill
                priority
                sizes="380px"
                className="object-cover object-top"
              />
            </div>
            <BorderBeam size={110} duration={9} borderWidth={1.5} colorFrom="var(--primary-bright)" colorTo="var(--primary)" />
          </div>
          <p className="mt-3 text-center text-xs text-white/60">A sample record shop email, made from one sentence</p>
        </BlurFade>
      </section>

      {/* ── 2. We make it, you send it ── */}
      <section aria-labelledby="make-send" className="pb-24">
        <div className="mb-10 text-center">
          <Eyebrow>We make it, you send it</Eyebrow>
          <WordsReveal
            text="Design in Emlet, send with the tool you already use"
            accentFrom={3}
            className="mx-auto max-w-3xl text-3xl font-black tracking-tight text-white sm:text-4xl"
          />
          <span id="make-send" className="sr-only">We make it, you send it</span>
        </div>
        <BlurFade inView offset={12} className="mx-auto max-w-4xl">
          <EmailFlowBeam />
        </BlurFade>
        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
          {PROMISES.map((p, i) => (
            <BlurFade key={p.title} inView delay={0.05 * i} className="h-full">
              <Card className="h-full">
                <CardHeader>
                  <CardTitle>{p.title}</CardTitle>
                  <CardDescription className="leading-relaxed">{p.desc}</CardDescription>
                </CardHeader>
              </Card>
            </BlurFade>
          ))}
        </div>
      </section>

      {/* ── 3. Examples: a one-line prompt next to the finished email ── */}
      <section aria-labelledby="examples" className="pb-24">
        <div className="mb-12 text-center">
          <Eyebrow>Examples</Eyebrow>
          <WordsReveal
            text="What a one-line prompt turns into"
            accentFrom={3}
            className="text-3xl font-black tracking-tight text-white sm:text-4xl"
          />
          <p id="examples" className="mx-auto mt-4 max-w-xl text-base text-white/60">
            Three sample shops. Each email started as the sentence above it.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {EXAMPLES.map((ex, i) => (
            <BlurFade key={ex.business} inView delay={0.06 * i} className="h-full">
              <MagicCard className="h-full shadow-sm" gradientTo="var(--primary-bright)">
                <div className="flex h-full flex-col gap-4 p-5">
                  <p className="text-xs font-semibold uppercase tracking-widest text-white/60">{ex.business}</p>
                  <p className="text-sm leading-relaxed text-white/80">“{ex.prompt}”</p>
                  <div className="relative aspect-[4/5] w-full overflow-hidden rounded-xl border border-white/10 bg-surface-raised">
                    <Image src={ex.image} alt={ex.alt} fill sizes="(max-width: 768px) 100vw, 360px" className="object-cover object-top" />
                  </div>
                  <StartWithPrompt prompt={ex.prompt} label="Make one like this" className="mt-auto w-full" />
                </div>
              </MagicCard>
            </BlurFade>
          ))}
        </div>
        <p className="mt-6 text-center text-xs text-white/60">Sample shops, made with Emlet. Real customer emails coming soon.</p>
      </section>

      {/* ── 4. How it works ── */}
      <section aria-labelledby="how-it-works" className="pb-24">
        <div className="mb-12 text-center">
          <Eyebrow>How it works</Eyebrow>
          <WordsReveal text="Three steps, no builder to learn" className="text-3xl font-black tracking-tight text-white sm:text-4xl" />
          <span id="how-it-works" className="sr-only">How it works</span>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <BlurFade key={s.title} inView delay={0.06 * i} className="h-full">
              <div className="h-full rounded-2xl border border-white/10 bg-surface p-6 shadow-sm">
                <span className="mb-4 flex size-9 items-center justify-center rounded-full bg-primary-bright/10 text-sm font-black text-primary">
                  {i + 1}
                </span>
                <h3 className="mb-2 text-lg font-bold text-white">{s.title}</h3>
                <p className="text-sm leading-relaxed text-white/60">{s.desc}</p>
              </div>
            </BlurFade>
          ))}
        </div>
      </section>

      {/* ── 5. Ideas for the next few weeks: each one starts the generator with that prompt ── */}
      <section aria-labelledby="ideas" className="pb-24">
        <div className="mb-12 text-center">
          <Eyebrow>Ideas</Eyebrow>
          <WordsReveal text="What you could send this season" accentFrom={3} className="text-3xl font-black tracking-tight text-white sm:text-4xl" />
          <p id="ideas" className="mx-auto mt-4 max-w-xl text-base text-white/60">
            Pick one and Emlet starts with it. Change the details to fit your shop.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {IDEAS.map((idea, i) => (
            <BlurFade key={idea.title} inView delay={0.04 * i} className="h-full">
              <div className="flex h-full flex-col gap-3 rounded-2xl border border-white/10 bg-surface p-5 shadow-sm">
                <h3 className="text-base font-bold text-white">{idea.title}</h3>
                <p className="flex-1 text-sm leading-relaxed text-white/60">{idea.prompt}</p>
                <StartWithPrompt prompt={idea.prompt} label="Use this idea" className="self-start" />
              </div>
            </BlurFade>
          ))}
        </div>
      </section>

      {/* ── 6. Built for a shop, not a marketing department ── */}
      <section aria-labelledby="why" className="pb-24">
        <div className="mb-12 text-center">
          <Eyebrow>Why Emlet</Eyebrow>
          <WordsReveal text="Built for a shop, not a marketing department" accentFrom={4} className="text-3xl font-black tracking-tight text-white sm:text-4xl" />
          <span id="why" className="sr-only">Why Emlet</span>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {REASONS.map((r, i) => (
            <BlurFade key={r.title} inView delay={0.05 * i} className="h-full">
              <Card className="h-full">
                <CardHeader>
                  <CardTitle>{r.title}</CardTitle>
                  <CardDescription className="leading-relaxed">{r.desc}</CardDescription>
                </CardHeader>
              </Card>
            </BlurFade>
          ))}
        </div>
      </section>

      {/* ── 7. Pricing ── */}
      <section aria-labelledby="pricing" className="pb-24">
        <div className="mb-12 text-center">
          <Eyebrow>Pricing</Eyebrow>
          <h2 id="pricing" className="text-3xl font-black tracking-tight text-white sm:text-4xl">
            Start free. Go <span className="text-primary">unlimited</span> when you’re ready.
          </h2>
        </div>
        <div className="mx-auto grid max-w-4xl grid-cols-1 items-stretch gap-5 md:grid-cols-2">
          <div className="flex flex-col gap-6 rounded-2xl border border-white/10 bg-surface p-7 shadow-sm">
            <div>
              <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-white/60">Free</p>
              <p className="text-3xl font-black text-white">
                $0<span className="ml-1 text-sm font-normal text-white/60">/mo, no card needed</span>
              </p>
            </div>
            <ul className="flex flex-1 flex-col gap-3 text-sm text-white/80">
              {['5 AI actions every month', '3 test sends every month', '1 brand profile'].map((item) => (
                <li key={item} className="flex items-center gap-2.5">
                  <CheckIcon className="size-4 shrink-0 text-white/40" />
                  {item}
                </li>
              ))}
            </ul>
            <Button asChild variant="outline" className="w-full">
              <Link href="/sign-up">Start free</Link>
            </Button>
          </div>

          <div className="relative flex flex-col gap-6 rounded-2xl border border-primary-bright/40 bg-primary-bright/[0.04] p-7 shadow-lg shadow-primary-bright/10">
            <BorderBeam size={90} duration={8} colorFrom="var(--primary-bright)" colorTo="var(--primary)" />
            <div>
              <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-white/60">Professional</p>
              <p className="flex items-end gap-2 text-4xl font-black text-white">
                {BETA && <span className="mb-1 text-xl font-normal text-white/40 line-through">$29</span>}
                {BETA ? '$19' : '$29'}
                <span className="mb-1 text-base font-normal text-white/60">/mo</span>
              </p>
              <p className="mt-1 text-sm text-white/60">One flat price, whatever the size of your list.</p>
            </div>
            <ul className="flex flex-1 flex-col gap-3 text-sm text-white/80">
              {['Unlimited emails, AI edits and test sends', 'Unlimited brand profiles', 'All design styles', 'Priority support'].map((item) => (
                <li key={item} className="flex items-center gap-2.5">
                  <CheckIcon className="size-4 shrink-0 text-brand-lime" />
                  {item}
                </li>
              ))}
            </ul>
            <Button asChild className="w-full">
              <Link href="/#pricing">See Professional</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* ── 8. A note from Aarya, then 9. FAQ ── */}
      <section className="grid grid-cols-1 gap-16 pb-24 lg:grid-cols-2">
        <div>
          <p className="mb-6 text-xs font-semibold uppercase tracking-widest text-primary">A note from the founder</p>
          <div className="mb-6 flex items-center gap-4">
            <Image
              src="/images/founder-aarya.jpg"
              alt="Aarya, founder of Emlet"
              width={56}
              height={56}
              className="size-14 rounded-full border-2 border-white/10 object-cover"
            />
            <p className="text-2xl font-bold text-white">Hi, I’m Aarya</p>
          </div>
          <div className="space-y-4 text-base leading-relaxed text-white/70 sm:text-lg">
            <p>I build Emlet myself, and I made it for people who run a shop, a café or a venue and don’t have time to fight an email builder.</p>
            <p>Sign up, then reply to your welcome email and tell me what you’re sending next. I’ll help you make your first one.</p>
          </div>
        </div>

        <div id="faq" className="scroll-mt-24">
          <p className="mb-6 text-xs font-semibold uppercase tracking-widest text-primary">FAQ</p>
          <FaqList faqs={FAQS} />
        </div>
      </section>

      {/* ── 10. Closing call to action ── */}
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-surface px-6 py-14 text-center shadow-sm sm:px-12">
        <DotPattern className="fill-white/15 [mask-image:radial-gradient(420px_circle_at_50%_50%,black,transparent)]" />
        <div className="relative">
          <WordsReveal text="Got something happening this week?" accentFrom={3} className="mb-4 text-3xl font-black tracking-[-0.03em] text-white sm:text-4xl" />
          <p className="mx-auto mb-8 max-w-lg text-base text-white/60">
            Tell Emlet in one sentence and get a finished email in about a minute.
          </p>
          <StartWithPrompt prompt="" label="Make the email free →" variant="default" className="h-10 px-6 text-sm" />
        </div>
      </section>
    </MarketingLayout>
  );
}
