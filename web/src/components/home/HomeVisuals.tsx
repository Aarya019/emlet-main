'use client';

import { forwardRef, useRef, type ReactNode } from 'react';
import Image from 'next/image';
import { AnimatedBeam } from '@/components/magicui/animated-beam';
import { OrbitingCircles } from '@/components/magicui/orbiting-circles';
import { cn } from '@/lib/utils';

/** The email tools Emlet publishes to, in the order the publish menu lists them. */
const PLATFORMS = ['Klaviyo', 'Mailchimp', 'Brevo', 'MailerLite'] as const;

const Node = forwardRef<HTMLDivElement, { className?: string; children: ReactNode; label?: string }>(
  ({ className, children, label }, ref) => (
    <div className="flex flex-col items-center gap-2">
      <div
        ref={ref}
        className={cn(
          'relative z-10 flex size-12 items-center justify-center rounded-2xl border border-white/10 bg-surface shadow-[0_8px_24px_-12px_rgb(15_23_42/0.25)] sm:size-14',
          className,
        )}
      >
        {children}
      </div>
      {label && <span className="text-[11px] font-medium text-white/60 sm:text-xs">{label}</span>}
    </div>
  ),
);
Node.displayName = 'Node';

/** A two-letter mark for an email tool. Emlet shows names rather than the companies' logos. */
function PlatformMark({ name }: { name: string }) {
  const mark = name === 'MailerLite' ? 'ML' : name.slice(0, 1);
  return <span className="text-sm font-black tracking-tight text-white sm:text-base">{mark}</span>;
}

function PlatformRow({ name, nodeRef }: { name: string; nodeRef: React.RefObject<HTMLDivElement | null> }) {
  return (
    <div className="flex items-center gap-3">
      <div
        ref={nodeRef}
        className="relative z-10 flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-surface shadow-[0_8px_24px_-12px_rgb(15_23_42/0.25)] sm:size-12"
      >
        <PlatformMark name={name} />
      </div>
      <span className="text-sm font-semibold text-white/80">{name}</span>
    </div>
  );
}

/** Hero companion: an idea flows into Emlet, and Emlet's email flows out to each email tool along animated beams. */
export function EmailFlowBeam() {
  const containerRef = useRef<HTMLDivElement>(null);
  const ideaRef = useRef<HTMLDivElement>(null);
  const emletRef = useRef<HTMLDivElement>(null);
  const outRefs = [
    useRef<HTMLDivElement>(null),
    useRef<HTMLDivElement>(null),
    useRef<HTMLDivElement>(null),
    useRef<HTMLDivElement>(null),
    useRef<HTMLDivElement>(null),
  ];

  return (
    <div
      ref={containerRef}
      className="relative mx-auto flex w-full max-w-3xl items-center justify-between gap-6 overflow-hidden rounded-3xl border border-white/10 bg-surface/70 px-5 py-8 shadow-sm backdrop-blur-sm sm:px-10 sm:py-10"
    >
      <Node ref={ideaRef} label="Your idea">
        <svg className="size-5 text-white/70 sm:size-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.087.16 2.185.283 3.293.369V21l4.076-4.076a1.526 1.526 0 0 1 1.037-.443 48.282 48.282 0 0 0 5.68-.494c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0 0 12 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018Z" />
        </svg>
      </Node>

      <Node ref={emletRef} label="Emlet designs it" className="size-16 rounded-3xl border-primary-bright/40 ring-8 ring-primary-bright/10 sm:size-20">
        <Image src="/logo.png" alt="" width={46} height={64} className="h-9 w-auto sm:h-11" />
      </Node>

      <div className="flex flex-col gap-3 sm:gap-4">
        {PLATFORMS.map((name, i) => (
          <PlatformRow key={name} name={name} nodeRef={outRefs[i]} />
        ))}
        <div className="flex items-center gap-3">
          <div
            ref={outRefs[4]}
            className="relative z-10 flex size-10 shrink-0 items-center justify-center rounded-xl border border-dashed border-white/20 bg-surface sm:size-12"
          >
            <span className="font-mono text-xs font-bold text-white/70">&lt;/&gt;</span>
          </div>
          <span className="text-sm font-semibold text-white/80">HTML export</span>
        </div>
      </div>

      <AnimatedBeam containerRef={containerRef} fromRef={ideaRef} toRef={emletRef} duration={3.5} />
      {outRefs.map((ref, i) => (
        <AnimatedBeam
          key={i}
          containerRef={containerRef}
          fromRef={emletRef}
          toRef={ref}
          curvature={(2 - i) * 22}
          duration={3.5}
          delay={0.6 + i * 0.15}
        />
      ))}
    </div>
  );
}

function OrbitIcon({ children, title }: { children: ReactNode; title: string }) {
  return (
    <span title={title} className="flex size-full items-center justify-center rounded-full border border-white/10 bg-surface text-white/70 shadow-sm">
      {children}
    </span>
  );
}

const icon = 'size-5';

/** CTA companion: what Emlet takes care of, orbiting the logo. Inner ring: how the email looks; outer ring: where it goes. */
export function EmailOrbit({ className }: { className?: string }) {
  return (
    <div className={cn('relative flex size-[320px] items-center justify-center', className)} aria-hidden>
      <div className="relative z-10 flex size-20 items-center justify-center rounded-3xl border border-primary-bright/40 bg-surface shadow-lg ring-8 ring-primary-bright/10">
        <Image src="/logo.png" alt="" width={46} height={64} className="h-11 w-auto" />
      </div>
      <OrbitingCircles radius={78} iconSize={40} duration={22}>
        <OrbitIcon title="Brand kit">
          <svg className={icon} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d="M4.098 19.902a3.75 3.75 0 0 0 5.304 0l6.401-6.402M6.75 21A3.75 3.75 0 0 1 3 17.25V4.125C3 3.504 3.504 3 4.125 3h5.25c.621 0 1.125.504 1.125 1.125v4.072M6.75 21a3.75 3.75 0 0 0 3.75-3.75V8.197M6.75 21h13.125c.621 0 1.125-.504 1.125-1.125v-5.25c0-.621-.504-1.125-1.125-1.125h-4.072M10.5 8.197l2.88-2.88c.438-.439 1.15-.439 1.59 0l3.712 3.713c.44.44.44 1.152 0 1.59l-2.879 2.88M6.75 17.25h.008v.008H6.75v-.008Z" /></svg>
        </OrbitIcon>
        <OrbitIcon title="Mobile">
          <svg className={icon} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d="M10.5 1.5H8.25A2.25 2.25 0 0 0 6 3.75v16.5a2.25 2.25 0 0 0 2.25 2.25h7.5A2.25 2.25 0 0 0 18 20.25V3.75a2.25 2.25 0 0 0-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3" /></svg>
        </OrbitIcon>
        <OrbitIcon title="Dark mode">
          <svg className={icon} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.72 9.72 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z" /></svg>
        </OrbitIcon>
        <OrbitIcon title="Every inbox">
          <svg className={icon} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75" /></svg>
        </OrbitIcon>
      </OrbitingCircles>
      <OrbitingCircles radius={140} iconSize={46} duration={34} reverse>
        {PLATFORMS.map((name) => (
          <OrbitIcon key={name} title={name}><PlatformMark name={name} /></OrbitIcon>
        ))}
        <OrbitIcon title="HTML export"><span className="font-mono text-xs font-bold">&lt;/&gt;</span></OrbitIcon>
      </OrbitingCircles>
    </div>
  );
}
