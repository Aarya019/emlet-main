import type { ComponentPropsWithoutRef, CSSProperties } from 'react';
import { cn } from '@/lib/utils';

interface AnimatedShinyTextProps extends ComponentPropsWithoutRef<'span'> {
  shimmerWidth?: number;
}

/**
 * Magic UI Animated Shiny Text: a light sweeps across the text. Uses Emlet's ink colour (`white`, which flips
 * with the theme) instead of Magic UI's dark: classes, so it works in both themes.
 */
export function AnimatedShinyText({ children, className, shimmerWidth = 100, ...props }: AnimatedShinyTextProps) {
  return (
    <span
      style={{ '--shiny-width': `${shimmerWidth}px` } as CSSProperties}
      className={cn(
        'text-white/60 animate-shiny-text bg-clip-text bg-no-repeat [background-position:0_0] [background-size:var(--shiny-width)_100%] [transition:background-position_1s_cubic-bezier(.6,.6,0,1)_infinite]',
        'bg-gradient-to-r from-transparent via-white/90 via-50% to-transparent',
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}
