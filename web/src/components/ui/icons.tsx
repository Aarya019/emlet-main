import * as React from 'react';

// Small stand-ins for the lucide icons shadcn components use, so we don't add a dependency.
type IconProps = React.ComponentProps<'svg'>;
const base = { xmlns: 'http://www.w3.org/2000/svg', width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };

export const ChevronDownIcon = (p: IconProps) => (<svg {...base} {...p}><path d="m6 9 6 6 6-6" /></svg>);
export const ChevronRightIcon = (p: IconProps) => (<svg {...base} {...p}><path d="m9 18 6-6-6-6" /></svg>);
export const CheckIcon = (p: IconProps) => (<svg {...base} {...p}><path d="M20 6 9 17l-5-5" /></svg>);
export const CircleIcon = (p: IconProps) => (<svg {...base} {...p}><circle cx="12" cy="12" r="10" /></svg>);
export const XIcon = (p: IconProps) => (<svg {...base} {...p}><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>);
