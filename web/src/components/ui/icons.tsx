import * as React from 'react';

// Small stand-ins for the lucide icons shadcn components use, so we don't add a dependency.
type IconProps = React.ComponentProps<'svg'>;
const base = { xmlns: 'http://www.w3.org/2000/svg', width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };

export const ChevronDownIcon = (p: IconProps) => (<svg {...base} {...p}><path d="m6 9 6 6 6-6" /></svg>);
export const ChevronRightIcon = (p: IconProps) => (<svg {...base} {...p}><path d="m9 18 6-6-6-6" /></svg>);
export const CheckIcon = (p: IconProps) => (<svg {...base} {...p}><path d="M20 6 9 17l-5-5" /></svg>);
export const CircleIcon = (p: IconProps) => (<svg {...base} {...p}><circle cx="12" cy="12" r="10" /></svg>);
export const XIcon = (p: IconProps) => (<svg {...base} {...p}><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>);
export const ArrowUpIcon = (p: IconProps) => (<svg {...base} {...p}><path d="m5 12 7-7 7 7" /><path d="M12 19V5" /></svg>);
export const ArrowDownIcon = (p: IconProps) => (<svg {...base} {...p}><path d="M12 5v14" /><path d="m19 12-7 7-7-7" /></svg>);
export const CopyIcon = (p: IconProps) => (<svg {...base} {...p}><rect width="14" height="14" x="8" y="8" rx="2" ry="2" /><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" /></svg>);
export const Trash2Icon = (p: IconProps) => (<svg {...base} {...p}><path d="M3 6h18" /><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" /><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" /><path d="M10 11v6" /><path d="M14 11v6" /></svg>);
export const SparklesIcon = (p: IconProps) => (<svg {...base} {...p}><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" /><path d="M20 3v4" /><path d="M22 5h-4" /></svg>);
export const SlidersHorizontalIcon = (p: IconProps) => (<svg {...base} {...p}><path d="M21 4h-7" /><path d="M10 4H3" /><path d="M21 12h-9" /><path d="M8 12H3" /><path d="M21 20h-5" /><path d="M12 20H3" /><path d="M14 2v4" /><path d="M8 10v4" /><path d="M16 18v4" /></svg>);
export const EllipsisIcon = (p: IconProps) => (<svg {...base} {...p}><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /><circle cx="5" cy="12" r="1" /></svg>);
export const CircleCheckIcon = (p: IconProps) => (<svg {...base} {...p}><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></svg>);
export const SendIcon = (p: IconProps) => (<svg {...base} {...p}><path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z" /><path d="m21.854 2.147-10.94 10.939" /></svg>);
export const DownloadIcon = (p: IconProps) => (<svg {...base} {...p}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /><path d="M12 15V3" /></svg>);
export const UploadIcon = (p: IconProps) => (<svg {...base} {...p}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m17 8-5-5-5 5" /><path d="M12 3v12" /></svg>);
export const ArrowLeftIcon = (p: IconProps) => (<svg {...base} {...p}><path d="m12 19-7-7 7-7" /><path d="M19 12H5" /></svg>);
export const RotateCcwIcon = (p: IconProps) => (<svg {...base} {...p}><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /></svg>);
export const BookmarkPlusIcon = (p: IconProps) => (<svg {...base} {...p}><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" /><line x1="12" x2="12" y1="7" y2="13" /><line x1="15" x2="9" y1="10" y2="10" /></svg>);
export const PlusIcon = (p: IconProps) => (<svg {...base} {...p}><path d="M5 12h14" /><path d="M12 5v14" /></svg>);
export const LayersIcon = (p: IconProps) => (<svg {...base} {...p}><path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z" /><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65" /><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65" /></svg>);
export const LayoutGridIcon = (p: IconProps) => (<svg {...base} {...p}><rect width="7" height="7" x="3" y="3" rx="1" /><rect width="7" height="7" x="14" y="3" rx="1" /><rect width="7" height="7" x="14" y="14" rx="1" /><rect width="7" height="7" x="3" y="14" rx="1" /></svg>);
export const GripVerticalIcon = (p: IconProps) => (<svg {...base} {...p}><circle cx="9" cy="12" r="1" /><circle cx="9" cy="5" r="1" /><circle cx="9" cy="19" r="1" /><circle cx="15" cy="12" r="1" /><circle cx="15" cy="5" r="1" /><circle cx="15" cy="19" r="1" /></svg>);
export const KeyboardIcon = (p: IconProps) => (<svg {...base} {...p}><path d="M10 8h.01" /><path d="M12 12h.01" /><path d="M14 8h.01" /><path d="M16 12h.01" /><path d="M18 8h.01" /><path d="M6 8h.01" /><path d="M7 16h10" /><path d="M8 12h.01" /><rect width="20" height="16" x="2" y="4" rx="2" /></svg>);
export const MonitorIcon = (p: IconProps) => (<svg {...base} {...p}><rect width="20" height="14" x="2" y="3" rx="2" /><path d="M8 21h8" /><path d="M12 17v4" /></svg>);
export const SmartphoneIcon = (p: IconProps) => (<svg {...base} {...p}><rect width="14" height="20" x="5" y="2" rx="2" ry="2" /><path d="M12 18h.01" /></svg>);
export const Undo2Icon = (p: IconProps) => (<svg {...base} {...p}><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11" /></svg>);
export const Redo2Icon = (p: IconProps) => (<svg {...base} {...p}><path d="m15 14 5-5-5-5" /><path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13" /></svg>);
export const PencilIcon = (p: IconProps) => (<svg {...base} {...p}><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" /><path d="m15 5 4 4" /></svg>);
export const MinusIcon = (p: IconProps) => (<svg {...base} {...p}><path d="M5 12h14" /></svg>);
export const MailIcon = (p: IconProps) => (<svg {...base} {...p}><rect width="20" height="16" x="2" y="4" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" /></svg>);
export const PaletteIcon = (p: IconProps) => (<svg {...base} {...p}><circle cx="13.5" cy="6.5" r=".5" fill="currentColor" /><circle cx="17.5" cy="10.5" r=".5" fill="currentColor" /><circle cx="8.5" cy="7.5" r=".5" fill="currentColor" /><circle cx="6.5" cy="12.5" r=".5" fill="currentColor" /><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" /></svg>);
export const SearchIcon = (p: IconProps) => (<svg {...base} {...p}><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>);
