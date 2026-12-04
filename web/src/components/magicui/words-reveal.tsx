'use client';

import { useRef, type ElementType } from 'react';
import { motion, useInView, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

interface WordsRevealProps {
  text: string;
  /** Words from this index on get the accent colour (e.g. the last line of a headline). */
  accentFrom?: number;
  as?: ElementType;
  className?: string;
  accentClassName?: string;
  delay?: number;
}

/**
 * A heading whose words un-blur and rise into place one after another when it scrolls into view, in the
 * spirit of Magic UI's Text Reveal and Blur Fade. Screen readers get the whole sentence at once.
 */
export function WordsReveal({ text, accentFrom, as: Tag = 'h2', className, accentClassName = 'text-primary', delay = 0 }: WordsRevealProps) {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });
  const reduceMotion = useReducedMotion();
  const words = text.split(' ');
  return (
    <Tag ref={ref} className={className} aria-label={text}>
      {words.map((word, i) => {
        const accent = accentFrom !== undefined && i >= accentFrom;
        return (
          <span key={i} aria-hidden className="inline-block whitespace-pre">
            {reduceMotion ? (
              <span className={cn(accent && accentClassName)}>{word}</span>
            ) : (
              <motion.span
                className={cn('inline-block', accent && accentClassName)}
                initial={{ opacity: 0, y: 14, filter: 'blur(8px)' }}
                animate={inView ? { opacity: 1, y: 0, filter: 'blur(0px)' } : undefined}
                transition={{ duration: 0.5, delay: delay + i * 0.06, ease: 'easeOut' }}
              >
                {word}
              </motion.span>
            )}
            {i < words.length - 1 ? ' ' : ''}
          </span>
        );
      })}
    </Tag>
  );
}
