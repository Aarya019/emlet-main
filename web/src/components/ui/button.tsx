import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

/**
 * shadcn/ui Button, styled to Emlet's existing look. `bg-white` / `text-black` are Emlet's ink and page
 * colours (they flip with the theme, see globals.css), so `default` is the site's main ink button in both themes.
 */
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:shadow-none outline-none focus-visible:ring-2 focus-visible:ring-primary [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        default: 'bg-white text-black hover:shadow-xl hover:shadow-white/20 hover:-translate-y-0.5',
        primary: 'bg-primary text-on-primary hover:bg-primary/90',
        outline: 'border border-white/20 bg-white/5 text-white hover:bg-white/10 hover:border-white/40',
        secondary: 'bg-white/10 text-white hover:bg-white/15',
        ghost: 'text-white/70 hover:text-white hover:bg-white/5',
        destructive: 'bg-red-500 text-pure-white hover:bg-red-600',
        link: 'text-primary hover:text-primary/80 underline-offset-4 hover:underline',
      },
      size: {
        default: 'px-4 py-3',
        sm: 'px-3 py-2 text-sm',
        lg: 'px-6 py-3.5 text-base',
        icon: 'size-10',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  }
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : 'button';
  return <Comp data-slot="button" className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}

export { Button, buttonVariants };
