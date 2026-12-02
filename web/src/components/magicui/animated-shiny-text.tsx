import type { ComponentPropsWithoutRef, CSSProperties, FC } from 'react';

import { cn } from '@/lib/utils';

// Magic UI "Animated Shiny Text": a light sweep that passes across the text every few seconds.
export interface AnimatedShinyTextProps extends ComponentPropsWithoutRef<'span'> {
  shimmerWidth?: number;
}

export const AnimatedShinyText: FC<AnimatedShinyTextProps> = ({ children, className, shimmerWidth = 100, ...props }) => {
  return (
    <span
      style={{ '--shiny-width': `${shimmerWidth}px` } as CSSProperties}
      className={cn(
        'mx-auto max-w-md text-muted-foreground',
        // Shine effect
        'animate-shiny-text bg-clip-text bg-no-repeat [background-position:0_0] [background-size:var(--shiny-width)_100%] [transition:background-position_1s_cubic-bezier(.6,.6,0,1)_infinite]',
        // Shine gradient: the electric blue
        'bg-gradient-to-r from-transparent via-primary/80 via-50% to-transparent',
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
};
