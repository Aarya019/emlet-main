'use client';

import Image from 'next/image';
import { Marquee } from '@/components/magicui/marquee';
import { DEMO_EMAILS, DemoEmailView } from '@/components/home/demo-emails';
import { cn } from '@/lib/utils';

/** Emails rendered from Emlet's own templates (scripts/render-template-previews.ts), plus the hero demo's emails. */
const TEMPLATE_PREVIEWS = [
  { slug: 'retro-valentines-bakery-offer', alt: 'A bakery offer email in a retro style' },
  { slug: 'bold-black-friday-offer', alt: 'A bold Black Friday sale email' },
  { slug: 'bauhaus-listening-night-invitation', alt: 'A Bauhaus-style invitation to a listening night' },
  { slug: 'retro-welcome-record-store', alt: 'A retro welcome email from a record store' },
];

const card =
  'relative h-[280px] w-[210px] shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-surface shadow-[0_18px_40px_-20px_rgb(15_23_42/0.45)] transition-transform duration-300 hover:-translate-y-2 hover:scale-[1.04]';

function PreviewCard({ slug, alt }: { slug: string; alt: string }) {
  return (
    <div className={card}>
      <Image src={`/template-previews/${slug}-thumb.webp`} alt={alt} fill sizes="210px" className="object-cover object-top" />
    </div>
  );
}

function DemoCard({ index }: { index: number }) {
  const email = DEMO_EMAILS[index];
  return (
    <div className={card} role="img" aria-label={`A sample ${email.label.toLowerCase()} email`}>
      {/* Drawn at 400px wide, then scaled to the card, like a thumbnail. */}
      <div className="w-[400px] origin-top-left scale-[0.525]">
        <DemoEmailView email={email} animate={false} />
      </div>
    </div>
  );
}

const ROW_A = [<PreviewCard key="a1" {...TEMPLATE_PREVIEWS[0]} />, <DemoCard key="a2" index={0} />, <PreviewCard key="a3" {...TEMPLATE_PREVIEWS[1]} />, <DemoCard key="a4" index={1} />];
const ROW_B = [<DemoCard key="b1" index={2} />, <PreviewCard key="b2" {...TEMPLATE_PREVIEWS[2]} />, <DemoCard key="b3" index={3} />, <PreviewCard key="b4" {...TEMPLATE_PREVIEWS[3]} />];

/**
 * Two rows of email designs drifting past on a tilted plane; hovering a row stops it so a design can be looked at.
 * The plane is centred with one transform only (a Tailwind translate class here would add a second shift), and the
 * section is tall enough for both tilted rows, with soft fades on all four edges where they run off.
 */
export function TemplateMarquee({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'relative h-[480px] overflow-hidden [perspective:1400px] sm:h-[640px] xl:h-[700px]',
        '[mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent),linear-gradient(to_bottom,transparent,black_8%,black_92%,transparent)] [mask-composite:intersect]',
        className,
      )}
    >
      <div className="absolute left-1/2 top-1/2 flex w-[135%] flex-col gap-5 [transform-style:preserve-3d] [transform:translate(-50%,-50%)_scale(0.72)_rotateX(14deg)_rotateZ(-4deg)] sm:gap-6 sm:[transform:translate(-50%,-50%)_rotateX(14deg)_rotateZ(-4deg)]">
        <Marquee pauseOnHover repeat={4} className="[--duration:46s] [--gap:1.5rem] py-3">{ROW_A}</Marquee>
        <Marquee pauseOnHover reverse repeat={4} className="[--duration:52s] [--gap:1.5rem] py-3">{ROW_B}</Marquee>
      </div>
    </div>
  );
}
