'use client';

import { useEffect, useRef, useState } from 'react';
import { useInView, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';
import { DEMO_EMAILS, DemoEmailView, photosIn, useDemoPhotos } from '@/components/home/demo-emails';

const TYPE_MS = 32;          // per character of the prompt
const THINK_MS = 650;        // pause on "Generate" before the first block
const BLOCK_MS = 520;        // between blocks
const HOLD_MS = 4200;        // finished email stays before the next demo plays

type Phase = 'typing' | 'thinking' | 'building' | 'done';

/**
 * The hero's live demo: pick a business, its prompt types itself out, then a pre-made email builds block by
 * block. A fixed script with no AI call, so it is instant and costs nothing. It plays the businesses in turn
 * until someone picks one, waits until it is on screen, and shows the finished email at once for people who
 * ask for reduced motion.
 */
export function HeroDemo({ className }: { className?: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inView = useInView(rootRef, { margin: '-80px' });
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState(false);
  const [typed, setTyped] = useState(0);
  const [shown, setShown] = useState(0);
  const [phase, setPhase] = useState<Phase>('typing');
  const email = DEMO_EMAILS[index];
  const credits = photosIn(email, useDemoPhotos());

  const play = (i: number, byHand: boolean) => {
    setIndex(i);
    setPicked((p) => p || byHand);
    setTyped(0);
    setShown(0);
    setPhase('typing');
    scrollRef.current?.scrollTo({ top: 0 });
  };

  useEffect(() => {
    if (reduceMotion) {
      setTyped(email.prompt.length);
      setShown(email.blocks.length);
      setPhase('done');
      return;
    }
    if (!inView) return;
    let timer: ReturnType<typeof setTimeout>;
    if (phase === 'typing') {
      timer = typed < email.prompt.length
        ? setTimeout(() => setTyped((n) => n + 1), TYPE_MS)
        : setTimeout(() => setPhase('thinking'), 250);
    } else if (phase === 'thinking') {
      timer = setTimeout(() => setPhase('building'), THINK_MS);
    } else if (phase === 'building') {
      timer = shown < email.blocks.length
        ? setTimeout(() => setShown((n) => n + 1), shown === 0 ? 0 : BLOCK_MS)
        : setTimeout(() => setPhase('done'), 0);
    } else if (!picked) {
      timer = setTimeout(() => play((index + 1) % DEMO_EMAILS.length, false), HOLD_MS);
    }
    return () => clearTimeout(timer);
  }, [phase, typed, shown, inView, picked, index, email, reduceMotion]);

  // Keep the newest block in view while the email builds.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && phase === 'building' && shown > 2) el.scrollTo({ top: el.scrollHeight, behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [shown, phase, reduceMotion]);

  return (
    <div ref={rootRef} className={cn('w-full', className)}>
      {/* Business picker */}
      <div role="tablist" aria-label="Pick a business to see its email" className="mb-3 flex flex-wrap justify-center gap-1.5 lg:justify-start">
        {DEMO_EMAILS.map((d, i) => (
          <button
            key={d.id}
            type="button"
            role="tab"
            aria-selected={i === index}
            onClick={() => play(i, true)}
            className={cn(
              'cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
              i === index
                ? 'border-primary bg-primary text-on-primary'
                : 'border-white/15 bg-surface text-white/70 hover:border-primary-bright/50 hover:text-white',
            )}
          >
            {d.label}
          </button>
        ))}
      </div>

      {/* App window */}
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-surface shadow-[0_24px_60px_-24px_rgb(15_23_42/0.35)]">
        <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2.5">
          <span className="size-2.5 rounded-full bg-white/15" /><span className="size-2.5 rounded-full bg-white/15" /><span className="size-2.5 rounded-full bg-white/15" />
          <span className="ml-2 truncate text-xs text-white/60">{phase === 'typing' ? 'New email' : email.subject}</span>
        </div>

        {/* Prompt bar */}
        <div className="flex items-start gap-3 border-b border-white/10 px-4 py-3">
          <p className="min-h-[2.5rem] flex-1 text-left text-sm leading-snug text-white" aria-live="polite">
            {email.prompt.slice(0, typed)}
            {phase === 'typing' && <span className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 bg-primary motion-safe:animate-pulse" aria-hidden />}
          </p>
          <span
            className={cn(
              'shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors',
              phase === 'typing' ? 'bg-surface-raised text-white/60' : 'bg-primary text-on-primary',
            )}
          >
            {phase === 'thinking' || phase === 'building' ? 'Designing…' : phase === 'done' ? 'Done ✓' : 'Generate'}
          </span>
        </div>

        {/* The email */}
        <div ref={scrollRef} className="relative h-[380px] overflow-y-auto overscroll-contain bg-surface-raised sm:h-[420px]">
          {shown === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-white/60">
              {phase === 'thinking' ? (
                <span className="inline-flex items-center gap-2"><span className="size-3 rounded-full border-2 border-primary/30 border-t-primary motion-safe:animate-spin" />Designing your email…</span>
              ) : 'Your email appears here'}
            </div>
          ) : (
            <DemoEmailView email={email} shown={shown} />
          )}
        </div>
      </div>

      <p className="mt-3 text-center text-xs text-white/60 lg:text-left">
        A sample, played instantly. <a href="/sign-up" className="font-semibold text-primary underline-offset-2 hover:underline">Make one for your business, free →</a>
      </p>
      {credits.length > 0 && (
        <p className="mt-1 text-center text-[11px] text-white/50 lg:text-left">
          Photos by{' '}
          {credits.map((c, i) => (
            <span key={c.pexelsUrl}>
              {i > 0 && (i === credits.length - 1 ? ' and ' : ', ')}
              <a href={c.photographerUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-white">{c.photographer}</a>
            </span>
          ))}{' '}
          on <a href="https://www.pexels.com" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-white">Pexels</a>
        </p>
      )}
    </div>
  );
}
