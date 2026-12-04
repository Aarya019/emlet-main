import { Children, type CSSProperties, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface OrbitingCirclesProps {
  children?: ReactNode;
  className?: string;
  reverse?: boolean;
  /** Seconds for one full turn. */
  duration?: number;
  radius?: number;
  path?: boolean;
  iconSize?: number;
  speed?: number;
}

/** Magic UI Orbiting Circles: items that circle the centre of a `relative` parent, spread evenly round the ring. */
export function OrbitingCircles({
  children,
  className,
  reverse,
  duration = 24,
  radius = 160,
  path = true,
  iconSize = 44,
  speed = 1,
}: OrbitingCirclesProps) {
  const items = Children.toArray(children);
  const calculatedDuration = duration / speed;
  return (
    <>
      {path && (
        <svg aria-hidden className="pointer-events-none absolute inset-0 size-full" xmlns="http://www.w3.org/2000/svg">
          <circle className="stroke-white/10" cx="50%" cy="50%" r={radius} fill="none" strokeDasharray="4 6" />
        </svg>
      )}
      {items.map((child, index) => (
        <div
          key={index}
          style={{
            '--duration': calculatedDuration,
            '--radius': radius,
            '--angle': (360 / items.length) * index,
            '--icon-size': `${iconSize}px`,
          } as CSSProperties}
          className={cn(
            'absolute left-1/2 top-1/2 -ml-[calc(var(--icon-size)/2)] -mt-[calc(var(--icon-size)/2)] flex size-[var(--icon-size)] transform-gpu animate-orbit items-center justify-center rounded-full',
            reverse && '[animation-direction:reverse]',
            className,
          )}
        >
          {child}
        </div>
      ))}
    </>
  );
}
