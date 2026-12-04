import { type CSSProperties } from 'react';
import { cn } from '@/lib/utils';

interface RippleProps {
  mainCircleSize?: number;
  mainCircleOpacity?: number;
  numCircles?: number;
  className?: string;
}

/** Magic UI Ripple: soft rings that breathe out from the centre. Put it in a `relative` parent; it fills it and ignores the pointer. */
export function Ripple({ mainCircleSize = 220, mainCircleOpacity = 0.22, numCircles = 7, className }: RippleProps) {
  return (
    <div
      aria-hidden
      className={cn(
        'pointer-events-none absolute inset-0 select-none [mask-image:radial-gradient(circle_at_center,white,transparent_72%)]',
        className,
      )}
    >
      {Array.from({ length: numCircles }, (_, i) => {
        const size = mainCircleSize + i * 90;
        const opacity = Math.max(mainCircleOpacity - i * 0.03, 0.03);
        return (
          <div
            key={i}
            className="absolute left-1/2 top-1/2 animate-ripple rounded-full border border-primary-bright/40 bg-primary-bright/[0.04]"
            style={{
              width: size,
              height: size,
              opacity,
              borderStyle: i === numCircles - 1 ? 'dashed' : 'solid',
              '--i': i,
            } as CSSProperties}
          />
        );
      })}
    </div>
  );
}
