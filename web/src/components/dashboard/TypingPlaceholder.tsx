'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

/** Example prompts that type themselves out in the empty prompt box. */
export const EXAMPLE_PROMPTS = [
  'A Black Friday sale for my café: 30% off all coffee beans this weekend only',
  'Welcome email for new subscribers to my handmade candle shop',
  'Launch of our autumn clothing collection, with three featured products',
  'Invite regulars to a live music night at our bar next Friday',
  'Win back customers who haven’t ordered in 3 months, with free shipping',
  'Monthly newsletter for my bookshop: new arrivals and a staff pick',
];

const TYPE_MS = 38;
const ERASE_MS = 18;
const HOLD_MS = 2200;
const GAP_MS = 400;

/**
 * Shows example prompts typing themselves out over an empty textarea, like a moving placeholder.
 * While `paused` (the box is hovered or focused) the current prompt shows in full and holds still.
 * With reduced motion it shows one prompt, still. Purely visual: the textarea keeps its own label.
 */
export function TypingPlaceholder({ paused, hidden, className }: { paused: boolean; hidden: boolean; className?: string }) {
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(0);
  const [erasing, setErasing] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduceMotion(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const text = EXAMPLE_PROMPTS[index];
  const still = paused || reduceMotion || hidden;

  useEffect(() => {
    if (still) return;
    let delay: number;
    let step: () => void;
    if (!erasing && shown < text.length) {
      delay = TYPE_MS + (text[shown] === ' ' ? 20 : 0);
      step = () => setShown(n => n + 1);
    } else if (!erasing) {
      delay = HOLD_MS;
      step = () => setErasing(true);
    } else if (shown > 0) {
      delay = ERASE_MS;
      step = () => setShown(n => Math.max(0, n - 2));
    } else {
      delay = GAP_MS;
      step = () => {
        setErasing(false);
        setIndex(i => (i + 1) % EXAMPLE_PROMPTS.length);
      };
    }
    const t = window.setTimeout(step, delay);
    return () => window.clearTimeout(t);
  }, [still, erasing, shown, text]);

  if (hidden) return null;
  // Paused or reduced motion: the whole prompt, still, so it reads as a normal placeholder.
  const visible = paused || reduceMotion ? text : text.slice(0, shown);

  return (
    <div aria-hidden className={cn('pointer-events-none select-none', className)}>
      <span>e.g. {visible}</span>
      {!paused && !reduceMotion && (
        <span className="ml-px inline-block h-[1.1em] w-[2px] translate-y-[0.2em] animate-pulse rounded-full bg-primary" />
      )}
    </div>
  );
}
