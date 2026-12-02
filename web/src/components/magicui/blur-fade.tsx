'use client';

import { useRef } from 'react';
import { motion, useInView, useReducedMotion, type UseInViewOptions, type Variants } from 'motion/react';

type MarginType = UseInViewOptions['margin'];

interface BlurFadeProps {
  children: React.ReactNode;
  className?: string;
  duration?: number;
  delay?: number;
  offset?: number;
  direction?: 'up' | 'down' | 'left' | 'right';
  inView?: boolean;
  inViewMargin?: MarginType;
  blur?: string;
}

/** Magic UI Blur Fade: content fades and un-blurs into place, here once it scrolls into view. */
export function BlurFade({
  children,
  className,
  duration = 0.4,
  delay = 0,
  offset = 6,
  direction = 'down',
  inView = false,
  inViewMargin = '-50px',
  blur = '6px',
}: BlurFadeProps) {
  const ref = useRef(null);
  const inViewResult = useInView(ref, { once: true, margin: inViewMargin });
  const reduceMotion = useReducedMotion();
  const isInView = !inView || inViewResult;

  if (reduceMotion) return <div className={className}>{children}</div>;

  const axis = direction === 'left' || direction === 'right' ? 'x' : 'y';
  const variants: Variants = {
    hidden: { [axis]: direction === 'right' || direction === 'down' ? -offset : offset, opacity: 0, filter: `blur(${blur})` },
    visible: { [axis]: 0, opacity: 1, filter: 'blur(0px)' },
  };

  return (
    <motion.div
      ref={ref}
      initial="hidden"
      animate={isInView ? 'visible' : 'hidden'}
      variants={variants}
      transition={{ delay: 0.04 + delay, duration, ease: 'easeOut' }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
