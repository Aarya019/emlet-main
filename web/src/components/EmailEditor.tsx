'use client';

import { createContext, useContext, useEffect, useLayoutEffect, useState, useCallback, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type { EmailGeneration } from '@/lib/db/types';
import type { GeneratedEmail, EmailSection, FrameOverride, BorderOverride, ElementStyle } from '@/lib/ai/claude';
import { FONT_REGISTRY, fontFamilyCSS, fontVariants, resolveFontName, styleStartFonts, type FontCategory } from '@/lib/email/renderer';
import { outlookFontStack, SYSTEM_FONT_NAMES } from '@/lib/email/outlook';
import { runEmailChecklist } from '@/lib/email/checklist';
import { keepLockedLayout } from '@/lib/email/locked';
import { clipLevel, emailHtmlBytes, formatKb, GMAIL_CLIP_BYTES } from '@/lib/email/gmail-clip';
import PollResults from '@/components/PollResults';
import ImageUploadInput from '@/components/ImageUploadInput';
import IconPicker from '@/components/IconPicker';
import EmailVerifyModal from '@/components/EmailVerifyModal';
import UpgradeModal from '@/components/UpgradeModal';
import BorderControls from '@/components/BorderControls';
import ElementToolbar, { type ComputedElementStyle } from '@/components/ElementToolbar';
import { describeElement, wildcardOf } from '@/lib/email/element-ids';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { EDITOR_THEME, readTheme, applyTheme } from '@/lib/theme';
import PublishToEspModal from '@/components/esp/PublishToEspModal';
import { useEspConnections } from '@/components/esp/useEspConnections';
import { ESP_META } from '@/lib/esp/meta';
import { localizeMergeTags } from '@/lib/esp/merge-tags';
import type { EspSlug } from '@/lib/esp/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import ConfirmDialog from '@/components/ConfirmDialog';
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowUpIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  BookmarkPlusIcon,
  CopyIcon,
  DownloadIcon,
  EllipsisIcon,
  GripVerticalIcon,
  KeyboardIcon,
  LayersIcon,
  LockIcon,
  LockOpenIcon,
  MinusIcon,
  PencilIcon,
  MonitorIcon,
  PlusIcon,
  Redo2Icon,
  RotateCcwIcon,
  SmartphoneIcon,
  TextAlignCenterIcon,
  TextAlignLeftIcon,
  TextAlignRightIcon,
  Undo2Icon,
  XIcon,
  SendIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  Trash2Icon,
  UploadIcon,
} from '@/components/ui/icons';
import { DEFAULT_PRIMARY_COLOR } from '@/lib/colors/defaults';
import { withSamplePhotos, type SamplePhotos } from '@/lib/images/sample-photos';

type PreviewWindow = Window & {
  __emSelect?: (si: number | null, id: string | null) => void;
  __emSimulate?: (mode: InboxSim, clipFrom: number | null) => void;
};

/** Where the selected block sits inside the desktop preview, for the floating block toolbar. */
/** What a drag onto the email canvas carries. */
type CanvasDragPayload =
  | { kind: 'new'; type: EmailSection['type'] }
  | { kind: 'saved'; saved: SavedBlock }
  | { kind: 'move'; from: number };

type SelectionRect = { index: number; top: number; left: number; width: number; height: number; frameWidth: number };

/** Blocks the per-block AI rewrite doesn't apply to. */
const NO_AI_REWRITE: EmailSection['type'][] = ['divider', 'header', 'social-links', 'spacer', 'html'];

/**
 * The Quick Poll block is off for now (Dec 2026): it is left out of the Add block list, so nothing new depends on the
 * poll_responses table. Emails that already have a poll still render and edit as before. Set to true to bring it back.
 */
const POLL_BLOCK_ENABLED = false;

/** A short random id for a poll block; its answer links carry it so each poll counts its own answers. */
const newPollId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, '').slice(0, 12);

/** Shown in the shortcuts dialog (keys, what they do). They work when focus isn't in a text field. */
/** Inbox previews the canvas can approximate. These are simulations in the browser, not renders from the real apps. */
type InboxSim = 'design' | 'dark' | 'outlook' | 'gmail';
const INBOX_SIMS: Array<{ value: InboxSim; label: string; note: string }> = [
  { value: 'design', label: 'Design', note: '' },
  { value: 'dark', label: 'Dark mode', note: 'Simulates apps that fully invert colours in dark mode, like Outlook on Windows. Your email asks to stay light, which Gmail\u2019s apps and Apple Mail respect, so this is the worst case. Photos keep their colours, and your logo keeps the colour behind it, though Outlook on Windows can still darken that. A logo with a thin white outline is safest.' },
  { value: 'outlook', label: 'Outlook', note: 'Approximates classic Outlook on Windows: square corners (rounded buttons keep theirs), no shadows or gradients, background photos only from Emlet\u2019s own photos and uploads, padding set on tables dropped, images at their set pixel width, and Arial or Georgia in place of web fonts (the fonts in Email settings are kept). It can\u2019t fully reproduce Outlook, so send a test before a big send.' },
  { value: 'gmail', label: 'Gmail', note: 'Approximates Gmail: web fonts fall back to Arial or Georgia (the fonts in Email settings are kept), and anything past Gmail\u2019s 102KB limit is cut off behind \u201cMessage clipped\u201d.' },
];


/**
 * Size of the email as it would be sent (editor-only attributes removed), and the first block that would sit past
 * Gmail's clipping point, if any.
 */
function measureEmailHtml(html: string | null | undefined): { bytes: number; clipFrom: number | null } {
  if (!html) return { bytes: 0, clipFrom: null };
  const bytes = emailHtmlBytes(html);
  let clipFrom: number | null = null;
  if (bytes > GMAIL_CLIP_BYTES) {
    const re = /data-em-root="(\d+)"/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html))) {
      const before = emailHtmlBytes(html.slice(0, m.index));
      if (before > GMAIL_CLIP_BYTES) { clipFrom = parseInt(m[1], 10); break; }
    }
  }
  return { bytes, clipFrom };
}

/** How close the email is to Gmail's clipping limit. Over the limit, a click shows the Gmail preview with the cut. */
function GmailSizeMeter({ bytes, onShowClip }: { bytes: number; onShowClip: () => void }) {
  if (!bytes) return null;
  const kb = bytes / 1024;
  const ratio = bytes / GMAIL_CLIP_BYTES;
  const level = clipLevel(bytes);
  const barColor = level === 'over' ? 'bg-red-500' : level === 'near' ? 'bg-amber-500' : 'bg-emerald-500';
  const textColor = level === 'over' ? 'text-red-600' : level === 'near' ? 'text-amber-600' : 'text-white/60';
  const title = level === 'over'
    ? 'Gmail will clip this email: the end (often the footer and unsubscribe link) is hidden behind "Message clipped". Remove blocks or images to get under 102KB.'
    : level === 'near'
      ? 'Getting close to Gmail\u2019s 102KB limit, and your email platform adds a little for tracking links. Past the limit, Gmail hides the end of the email.'
      : 'Well under Gmail\u2019s 102KB clipping limit. Sizes are approximate: your email platform adds a little for tracking.';
  return (
    <button
      type="button"
      onClick={level === 'over' ? onShowClip : undefined}
      title={title}
      aria-label={`Email size about ${Math.round(kb)} KB of Gmail's 102 KB limit`}
      className={`group/meter flex items-center gap-2 rounded-md border border-white/10 bg-surface px-2.5 py-1.5 text-xs transition-colors ${level === 'over' ? 'cursor-pointer hover:border-red-400' : 'cursor-default'}`}
    >
      <span className={`font-medium tabular-nums ${textColor}`}>{formatKb(bytes)}</span>
      <span className="relative h-1.5 w-20 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
        <span className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 ease-out ${barColor}`} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
      </span>
      <span className="text-white/45">of 102 KB</span>
      {level === 'over' && <span className="font-medium text-red-600">Gmail clips this</span>}
    </button>
  );
}

/** The email's brand kit as the editor shows it (logo, colours and fonts saved on the brand). */
/** A block the user saved to reuse in other emails. */
type SavedBlock = { id: string; name: string; block: EmailSection; created_at: string };

type BrandKit = {
  id: string;
  name: string;
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string | null;
  backgroundColor: string | null;
  headingFont: string | null;
  bodyFont: string | null;
};

/** Editor side panels: default, narrowest and widest widths in px (desktop only). Users drag the inner edge to resize. */
const PANEL_LIMITS = {
  left:  { def: 320, min: 240, max: 480 },
  right: { def: 400, min: 300, max: 600 },
} as const;
type PanelSide = keyof typeof PANEL_LIMITS;
/** The canvas never gets narrower than this when the panels are widened (the email itself is 600px). */
const MIN_CANVAS_WIDTH = 520;
const PANEL_WIDTHS_KEY = 'emlet.editor.panelWidths';
const ZOOM_KEY = 'emlet.editor.zoom';
/** Canvas zoom levels for the desktop preview. */
const ZOOM_STEPS = [0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5];
function stepZoom(z: number, dir: 1 | -1): number {
  if (dir > 0) return ZOOM_STEPS.find(s => s > z + 0.001) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1];
  return [...ZOOM_STEPS].reverse().find(s => s < z - 0.001) ?? ZOOM_STEPS[0];
}

function clampPanel(side: PanelSide, w: number): number {
  const { min, max } = PANEL_LIMITS[side];
  return Math.round(Math.min(max, Math.max(min, w)));
}

/**
 * The widths actually drawn: the user's chosen widths, shrunk proportionally (never below each panel's minimum)
 * when the window is too narrow to fit both next to a usable canvas.
 */
function effectivePanelWidths(chosen: Record<PanelSide, number>, viewport: number): Record<PanelSide, number> {
  const room = viewport - MIN_CANVAS_WIDTH;
  const total = chosen.left + chosen.right;
  if (total <= room) return chosen;
  const minTotal = PANEL_LIMITS.left.min + PANEL_LIMITS.right.min;
  if (room <= minTotal) return { left: PANEL_LIMITS.left.min, right: PANEL_LIMITS.right.min };
  // Share the room so each panel keeps its minimum and the extra splits in proportion to what the user chose.
  const extra = room - minTotal;
  const wantLeft = chosen.left - PANEL_LIMITS.left.min;
  const wantRight = chosen.right - PANEL_LIMITS.right.min;
  const share = wantLeft + wantRight > 0 ? wantLeft / (wantLeft + wantRight) : 0.5;
  return {
    left: Math.round(PANEL_LIMITS.left.min + extra * share),
    right: Math.round(PANEL_LIMITS.right.min + extra * (1 - share)),
  };
}

/** The drag handle on a panel's inner edge: drag, arrow keys (Shift for bigger steps), double-click to reset. */
function PanelResizeHandle({ side, label, active, onPointerDown, onPointerMove, onPointerUp, onKeyStep, onReset, value }: {
  side: PanelSide;
  label: string;
  active: boolean;
  value: number;
  onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => void;
  onKeyStep: (delta: number) => void;
  onReset: () => void;
}) {
  const { min, max } = PANEL_LIMITS[side];
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      tabIndex={0}
      title="Drag to resize. Double-click to reset."
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={onReset}
      onKeyDown={e => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        e.stopPropagation();
        const step = e.shiftKey ? 48 : 16;
        // Arrow toward the canvas widens the panel.
        const towardCanvas = side === 'left' ? e.key === 'ArrowRight' : e.key === 'ArrowLeft';
        onKeyStep(towardCanvas ? step : -step);
      }}
      className={`group/resize absolute inset-y-0 z-20 hidden w-3 cursor-col-resize touch-none outline-none lg:block ${
        side === 'left' ? '-right-1.5' : '-left-1.5'
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 rounded-full transition-colors duration-150 ${
          active ? 'bg-primary' : 'bg-transparent group-hover/resize:bg-primary/50 group-focus-visible/resize:bg-primary'
        }`}
      />
      <span
        aria-hidden="true"
        className={`absolute left-1/2 top-1/2 flex h-8 w-1.5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-surface shadow-sm transition-opacity duration-150 ${
          active ? 'opacity-100' : 'opacity-0 group-hover/resize:opacity-100 group-focus-visible/resize:opacity-100'
        }`}
      />
    </div>
  );
}

const EDITOR_SHORTCUTS: Array<[string[], string]> = [
  [['↑', '↓'], 'Select the block above or below'],
  [['Alt', '↑', '↓'], 'Move the selected block up or down'],
  [['Ctrl/⌘', 'D'], 'Duplicate the selected block'],
  [['Del'], 'Delete the selected block'],
  [['Esc'], 'Deselect'],
  [['Ctrl/⌘', 'Z'], 'Undo'],
  [['Ctrl/⌘', 'Shift', 'Z'], 'Redo'],
  [['Ctrl/⌘', 'S'], 'Save'],
  [['Ctrl/⌘', '+'], 'Zoom in'],
  [['Ctrl/⌘', '−'], 'Zoom out'],
  [['Ctrl/⌘', '0'], 'Zoom to 100%'],
  [['?'], 'Show these shortcuts'],
];

type ShortcutKey = { key: string; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean };

interface EmailEditorProps {
  emailId: string;
}

/** Which optional fields each block type actually renders, so the editor offers them even when the generated JSON left them out. */
const FIELD_SUPPORT: Record<'heading' | 'subheading' | 'button' | 'secondaryButton' | 'image', EmailSection['type'][]> = {
  heading: ['hero', 'content', 'cta', 'announcement', 'image-text', 'feature-list', 'testimonials', 'pricing-table', 'stats', 'gallery', 'columns', 'coupon', 'social-links', 'code-block', 'product', 'video', 'table', 'poll'],
  subheading: ['hero', 'testimonials', 'image-block', 'code-block'],
  button: ['hero', 'content', 'cta', 'announcement', 'image-text', 'coupon', 'footer', 'button', 'video'],
  secondaryButton: ['hero', 'cta', 'announcement', 'footer'],
  image: ['hero', 'image-text'],
};
const supportsField = (type: EmailSection['type'], field: keyof typeof FIELD_SUPPORT) => FIELD_SUPPORT[field].includes(type);

/**
 * "+ First name": puts a personal greeting tag where the cursor is in a heading or text field. {{first_name|there}} is
 * swapped for each email platform's own tag when the email is pushed, so readers without a name get "there".
 */
function FirstNameButton({ targetId, value, onInsert }: { targetId: string; value: string; onInsert: (next: string) => void }) {
  const TAG = '{{first_name|there}}';
  return (
    <button
      type="button"
      title="Adds the reader's first name, or “there” when the platform has no name for them"
      onMouseDown={e => e.preventDefault()}
      onClick={() => {
        const el = document.getElementById(targetId) as HTMLInputElement | HTMLTextAreaElement | null;
        const start = el?.selectionStart ?? value.length;
        const end = el?.selectionEnd ?? value.length;
        const next = value.slice(0, start) + TAG + value.slice(end);
        onInsert(next);
        requestAnimationFrame(() => {
          el?.focus();
          el?.setSelectionRange(start + TAG.length, start + TAG.length);
        });
      }}
      className="rounded px-1.5 py-0.5 text-[11px] font-medium text-primary hover:bg-primary-bright/10 cursor-pointer"
    >
      + First name
    </button>
  );
}

const fieldInputCls =
  'w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/30';

const layoutInputCls =
  'w-full h-7 px-2 bg-surface border border-white/15 rounded-md text-white text-xs focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-colors placeholder-white/30';
const layoutLabelCls = 'block text-[11px] font-medium text-white/55 mb-1';

/** True while the email's layout is locked: the size, spacing and layout controls below hide themselves. */
const LayoutLockedContext = createContext(false);

function LayoutNumber({ label, value, placeholder, min = 0, max = 999, onChange }: {
  label: string; value: number | undefined; placeholder: string; min?: number; max?: number; onChange: (v: number | undefined) => void;
}) {
  if (useContext(LayoutLockedContext)) return null;
  return (
    <div>
      <label className={layoutLabelCls}>{label}</label>
      <input
        type="number"
        min={min}
        max={max}
        value={value ?? ''}
        placeholder={placeholder}
        onChange={e => onChange(e.target.value === '' ? undefined : Math.min(max, Math.max(min, Number(e.target.value))))}
        className={layoutInputCls}
      />
    </div>
  );
}

function LayoutText({ label, value, placeholder, onChange, wide, hint }: {
  label: string; value: string | undefined; placeholder: string; onChange: (v: string | undefined) => void; wide?: boolean; hint?: string;
}) {
  return (
    <div className={wide ? 'col-span-2' : ''}>
      <label className={layoutLabelCls}>{label}</label>
      <input type="text" value={value ?? ''} placeholder={placeholder} onChange={e => onChange(e.target.value === '' ? undefined : e.target.value)} className={layoutInputCls} />
      {hint && <p className="text-[10px] text-white/25 mt-1">{hint}</p>}
    </div>
  );
}

function LayoutSelect<T extends string>({ label, value, options, onChange }: {
  label: string; value: T | undefined; options: Array<{ value: T | ''; label: string }>; onChange: (v: T | undefined) => void;
}) {
  if (useContext(LayoutLockedContext)) return null;
  return (
    <div>
      <label className={layoutLabelCls}>{label}</label>
      <select value={value ?? ''} onChange={e => onChange(e.target.value === '' ? undefined : (e.target.value as T))} className={layoutInputCls}>
        {options.map(o => (
          <option key={o.value} value={o.value} className="bg-black">{o.label}</option>
        ))}
      </select>
    </div>
  );
}

/** Checkbox for a setting that is ON unless explicitly set to false. */
function LayoutToggle({ label, value, onChange }: { label: string; value: boolean | undefined; onChange: (v: boolean | undefined) => void }) {
  if (useContext(LayoutLockedContext)) return null;
  return (
    <label className="flex items-center gap-2 text-[11px] text-white/50 cursor-pointer col-span-2">
      <input type="checkbox" checked={value !== false} onChange={e => onChange(e.target.checked ? undefined : false)} className="accent-primary" />
      {label}
    </label>
  );
}

/** Merges a patch into the frame overrides, dropping undefined fields and returning undefined once nothing is left. */
function mergeFrame(current: FrameOverride | undefined, patch: Partial<FrameOverride>): FrameOverride | undefined {
  const next: Record<string, unknown> = { ...(current || {}), ...patch };
  for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
  return Object.keys(next).length ? (next as FrameOverride) : undefined;
}

function nextSpacing(current: EmailSection['spacing'], key: 'top' | 'bottom', v: number | undefined): EmailSection['spacing'] {
  const next = { ...(current || {}), [key]: v };
  return next.top == null && next.bottom == null ? undefined : next;
}

function SortableSectionItem({ id, children }: { id: number; children: (dragHandleProps: React.HTMLAttributes<HTMLElement>) => React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
    position: 'relative',
    zIndex: isDragging ? 50 : undefined,
  };
  return (
    <div ref={setNodeRef} style={style}>
      {children({ ...attributes, ...listeners })}
    </div>
  );
}

// Soft check, not a hard block — catches the common typos (stray spaces,
// missing scheme) without rejecting legitimate relative paths, anchors, or
// mailto:/tel: links.
function isLikelyValidUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (/\s/.test(trimmed)) return false;
  return /^(https?:\/\/|mailto:|tel:|\/|#)/i.test(trimmed);
}

function UrlWarning({ url }: { url: string | undefined }) {
  if (!url || isLikelyValidUrl(url)) return null;
  return (
    <p className="text-[10px] text-yellow-500/80 mt-1">
      Doesn&apos;t look like a valid link — expected https://, /path, #anchor, mailto:, or tel:
    </p>
  );
}

/** Swaps the item at `index` with its neighbor in `direction` — a no-op past either end. */
function moveArrayItem<T>(arr: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= arr.length) return arr;
  const next = [...arr];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** Small up/down pair for reordering one item within an array field — pairs with the existing delete button on each array-item row. */
function ReorderButtons({ index, count, onMove, hidden }: { index: number; count: number; onMove: (direction: -1 | 1) => void; hidden?: boolean }) {
  if (hidden) return null;
  return (
    <div className="flex items-center flex-shrink-0">
      <button
        type="button"
        onClick={() => onMove(-1)}
        disabled={index === 0}
        title="Move up"
        className="p-1 rounded text-white/30 hover:text-white transition-colors disabled:opacity-20 disabled:hover:text-white/30"
      >
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" /></svg>
      </button>
      <button
        type="button"
        onClick={() => onMove(1)}
        disabled={index === count - 1}
        title="Move down"
        className="p-1 rounded text-white/30 hover:text-white transition-colors disabled:opacity-20 disabled:hover:text-white/30"
      >
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
      </button>
    </div>
  );
}

export default function EmailEditor({ emailId }: EmailEditorProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState<EmailGeneration | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deletingThisEmail, setDeletingThisEmail] = useState(false);
  const [aiChatOpen, setAiChatOpen] = useState(false);
  const [aiMessage, setAiMessage] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiHistory, setAiHistory] = useState<Array<{ role: 'user' | 'ai'; content: string; isUpgradeError?: boolean }>>([]);
  const [trialStatus, setTrialStatus] = useState<{ planType: string; creditsRemaining: number; testSendCreditsRemaining: number } | null>(null);
  const aiInputRef = useRef<HTMLInputElement | null>(null);
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');

  // Editor state
  const [editedEmail, setEditedEmailState] = useState<GeneratedEmail | null>(null);
  // Every change goes through here, so a locked email keeps its layout whatever control or shortcut made the
  // change (lib/email/locked.ts). The controls for layout are also hidden while it's locked.
  const setEditedEmail = useCallback((next: React.SetStateAction<GeneratedEmail | null>) => {
    setEditedEmailState(prev => {
      const value = typeof next === 'function' ? next(prev) : next;
      return prev && value ? keepLockedLayout(prev, value) : value;
    });
  }, []);
  const locked = !!editedEmail?.locked;
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  // Autosave bookkeeping: every edit bumps editSeqRef, so a save that finishes after newer
  // edits leaves the email marked unsaved, and a failed save isn't retried until the next edit.
  const editSeqRef = useRef(0);
  const failedSeqRef = useRef<number | null>(null);
  const savedHtmlRef = useRef<string | null>(null);
  const [senderName, setSenderName] = useState<string | null>(null);
  const [brandKit, setBrandKit] = useState<BrandKit | null>(null);
  // Saved blocks (reusable across emails). available is false until the saved_blocks table exists.
  const [savedBlocks, setSavedBlocks] = useState<SavedBlock[]>([]);
  const [savedBlocksAvailable, setSavedBlocksAvailable] = useState<boolean | null>(null);
  const [saveBlockDraft, setSaveBlockDraft] = useState<{ index: number; name: string } | null>(null);
  const [savingBlock, setSavingBlock] = useState(false);
  const [saveBlockError, setSaveBlockError] = useState<string | null>(null);
  const [blockToForget, setBlockToForget] = useState<SavedBlock | null>(null);
  // Left panel: the email's blocks in order (Layers) or the palette to add one (Add block).
  const [leftTab, setLeftTab] = useState<'layers' | 'add'>('layers');
  // Side panel widths: what the user chose (remembered in this browser) and the window width they're fitted to.
  const [panelWidths, setPanelWidths] = useState<Record<PanelSide, number>>({ left: PANEL_LIMITS.left.def, right: PANEL_LIMITS.right.def });
  const [viewportWidth, setViewportWidth] = useState(1440);
  const [resizingPanel, setResizingPanel] = useState<PanelSide | null>(null);
  const panelDragRef = useRef<{ side: PanelSide; startX: number; startWidth: number } | null>(null);
  const panelWidthsLoadedRef = useRef(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const canvasRef = useRef<HTMLElement | null>(null);
  // Set when a selection comes from outside the canvas (Layers, a shortcut, a new block) so the canvas scrolls to it.
  const revealSelectionRef = useRef(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [toast, setToast] = useState<{ id: number; message: string; actionLabel?: string; onAction?: () => void } | null>(null);
  // Lock or unlock the layout. Anyone can unlock it: it guards against slips, it isn't a permission.
  const toggleLayoutLock = () => {
    if (!editedEmail) return;
    const lockNow = !editedEmail.locked;
    setEditedEmail(prev => prev ? { ...prev, locked: lockNow ? true : undefined } : prev);
    setIsDirty(true);
    setToast({
      id: Date.now(),
      message: lockNow ? 'Layout locked: text, links, photos and colours can still change.' : 'Layout unlocked.',
      actionLabel: 'Undo',
      onAction: () => { setEditedEmail(prev => prev ? { ...prev, locked: lockNow ? undefined : true } : prev); setIsDirty(true); },
    });
  };

  // Undo/redo — a capped stack of full editedEmail snapshots. Rapid edits
  // (typing) are coalesced into one entry via debounce; structural actions
  // (delete/duplicate/add/reorder section) flush immediately so Ctrl+Z right
  // after one of those always undoes exactly that action.
  const MAX_HISTORY = 50;
  const [historyState, setHistoryState] = useState<{ stack: GeneratedEmail[]; index: number }>({ stack: [], index: -1 });
  const historyStateRef = useRef(historyState);
  useEffect(() => { historyStateRef.current = historyState; }, [historyState]);
  const applyingHistoryRef = useRef(false);
  const forceImmediateHistoryRef = useRef(false);
  const historyDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Set<number>>(new Set());
  const [showSendModal, setShowSendModal] = useState(false);
  // Back from Mailchimp's OAuth screen (?esp_connected=… / ?esp_error=…): reopen the Publish modal.
  const [showPublishModal, setShowPublishModal] = useState(
    () => typeof window !== 'undefined' && /[?&]esp_(connected|error)=/.test(window.location.search),
  );
  // Email tool connections (Mailchimp, Klaviyo, Brevo, MailerLite). `available` is false until the
  // deployment has ESP_ENCRYPTION_KEY and the esp_connections table, and the Publish button stays hidden.
  const esp = useEspConnections();
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [sendToEmail, setSendToEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sendResult, setSendResult] = useState<{ success: boolean; message: string; isUpgradeError?: boolean } | null>(null);
  const [defaultColors, setDefaultColors] = useState<{ bodyBg: string; bodyColor: string; primaryColor: string; secondaryColor: string } | null>(null);
  const [regeneratingSection, setRegeneratingSection] = useState<number | null>(null);
  const [blockError, setBlockError] = useState<{ index: number; message: string; isUpgradeError?: boolean } | null>(null);
  const [upgradeModalMessage, setUpgradeModalMessage] = useState<string | null>(null);
  const [selectedSection, setSelectedSection] = useState<number | null>(null);
  // The element (heading, button, card, icon...) selected in the preview, styled via ElementToolbar.
  const [selectedElement, setSelectedElement] = useState<{ sectionIndex: number; id: string; kind: string; computed: ComputedElementStyle | null } | null>(null);
  const selectedElementRef = useRef(selectedElement);
  useEffect(() => { selectedElementRef.current = selectedElement; }, [selectedElement]);
  const selectedSectionRef = useRef(selectedSection);
  useEffect(() => { selectedSectionRef.current = selectedSection; }, [selectedSection]);
  const previewModeRef = useRef(previewMode);
  useEffect(() => { previewModeRef.current = previewMode; }, [previewMode]);
  const editedEmailRef = useRef(editedEmail);
  useEffect(() => { editedEmailRef.current = editedEmail; }, [editedEmail]);
  const [aiOpenSection, setAiOpenSection] = useState<number | null>(null);
  const [headingFontDropdownOpen, setHeadingFontDropdownOpen] = useState(false);
  const [bodyFontDropdownOpen, setBodyFontDropdownOpen] = useState(false);

  // Always-current ref so the iframe onLoad handler reads latest sections without stale closure

  // Live preview state. The preview iframe is mounted once per view (desktop or mobile) from
  // frameDoc; after that every re-render is swapped into the same document in place, so the
  // scroll position and selection stay put and nothing flashes.
  const [frameDoc, setFrameDoc] = useState<string | null>(null);
  // Which inbox the canvas imitates (Design shows the email as built), and the live HTML's size for the Gmail meter.
  const [inboxSim, setInboxSim] = useState<InboxSim>('design');
  const inboxSimRef = useRef<InboxSim>('design');
  const [htmlStats, setHtmlStats] = useState<{ bytes: number; clipFrom: number | null }>({ bytes: 0, clipFrom: null });
  const htmlStatsRef = useRef(htmlStats);
  const latestHtmlRef = useRef<string | null>(null);
  const lastHeadRef = useRef<string>('');
  const [selRect, setSelRect] = useState<SelectionRect | null>(null);
  // Drag and drop onto the canvas: what's being dragged (a new block, a saved block or a block being moved),
  // and where it would land. The drop layer only exists while something is being dragged.
  const dragPayloadRef = useRef<CanvasDragPayload | null>(null);
  const [canvasDrag, setCanvasDrag] = useState<{ label: string; move: boolean } | null>(null);
  const [dropAt, setDropAt] = useState<{ index: number; top: number } | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const previewDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewAbortRef = useRef<AbortController | null>(null);
  const sectionRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  // The editor is always light (orange on white), whatever the rest of the site uses. The theme script picks
  // light before first paint on this page; this covers arriving from the dashboard and puts the theme back on leave.
  useLayoutEffect(() => {
    const previous = readTheme();
    if (previous !== EDITOR_THEME) applyTheme(EDITOR_THEME, { persist: false });
    return () => { if (previous !== EDITOR_THEME) applyTheme(previous, { persist: false }); };
  }, []);

  const BLOCK_TYPES: Array<{ type: EmailSection['type']; label: string; description: string; icon: string }> = [
    { type: 'hero',          label: 'Hero',          description: 'Large banner with heading & image',   icon: 'M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z' },
    { type: 'content',       label: 'Content',       description: 'Heading + body text block',           icon: 'M4 6h16M4 12h16M4 18h7' },
    { type: 'cta',           label: 'Call to Action', description: 'Heading, text & button',             icon: 'M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5' },
    { type: 'announcement',  label: 'Announcement',  description: 'Highlighted notice or alert',         icon: 'M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.952 9.168-5v14c-1.543-3.048-5.068-5-9.168-5H7a3.988 3.988 0 01-1.564-.317z' },
    { type: 'image-text',    label: 'Image + Text',  description: 'Side-by-side image and copy',        icon: 'M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2' },
    { type: 'feature-list',  label: 'Feature List',  description: 'Icon + title + description rows',    icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4' },
    { type: 'testimonial',   label: 'Testimonial',   description: 'Quote with author attribution',      icon: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z' },
    { type: 'testimonials',  label: 'Testimonials Grid', description: 'Multiple quote cards with ratings', icon: 'M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87m6-1.13a4 4 0 10-4-4 4 4 0 004 4zm6 0a4 4 0 10-4-4' },
    { type: 'stats',         label: 'Stats',         description: 'Key numbers / metrics',              icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z' },
    { type: 'gallery',       label: 'Gallery',       description: 'Grid of images',                     icon: 'M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z' },
    { type: 'image-block',   label: 'Image Block',   description: 'Full-bleed photo(s), no padding',    icon: 'M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14M4 8h16M4 4h16v16H4V4z' },
    { type: 'pricing-table', label: 'Pricing Table', description: 'Plan comparison cards',              icon: 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z' },
    { type: 'coupon',        label: 'Coupon',        description: 'Promo code with expiry',             icon: 'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z' },
    { type: 'columns',       label: 'Columns',       description: 'Multi-column layout',                icon: 'M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7' },
    { type: 'social-links',  label: 'Social Links',  description: 'Social media icon links',            icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1' },
    { type: 'header',        label: 'Header',        description: 'Logo + navigation bar',              icon: 'M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6z' },
    { type: 'footer',        label: 'Footer',        description: 'Unsubscribe + fine print',           icon: 'M16 4v12l-4-2-4 2V4M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z' },
    { type: 'divider',       label: 'Divider',       description: 'Horizontal rule spacer',             icon: 'M5 12h14' },
    { type: 'quote',         label: 'Quote',         description: 'Large pull-quote with attribution',   icon: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z' },
    { type: 'code-block',    label: 'Code Block',    description: 'Syntax-highlighted code snippet',    icon: 'M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4' },
    { type: 'product',       label: 'Products',      description: 'Product cards with price & Shop now', icon: 'M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z' },
    { type: 'button',        label: 'Button',        description: 'A single button on its own',         icon: 'M4 9a2 2 0 012-2h12a2 2 0 012 2v6a2 2 0 01-2 2H6a2 2 0 01-2-2V9zm4 3h8' },
    { type: 'spacer',        label: 'Spacer',        description: 'Empty space between blocks',         icon: 'M8 7l4-4 4 4M8 17l4 4 4-4M12 3v18' },
    { type: 'video',         label: 'Video',         description: 'Thumbnail that links to a video',    icon: 'M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664zM21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
    { type: 'table',         label: 'Table',         description: 'Rows and columns of text',           icon: 'M3 10h18M3 14h18M10 3v18M5 3h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2z' },
    { type: 'poll',          label: 'Quick Poll',    description: 'One question, answers in one click', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6m6 0h6m-6 0V9a2 2 0 012-2h2a2 2 0 012 2v10m0 0h4a2 2 0 002-2V5a2 2 0 00-2-2h-2a2 2 0 00-2 2v14' },
    { type: 'html',          label: 'Custom HTML',   description: 'Your own HTML, kept exactly as written', icon: 'M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4' },
  ];

  // What a newly added block starts with: short, finished-sounding copy, real icons and (filled in from
  // /api/sample-photos when it answers) sample photos, so a block looks designed the moment it lands.
  const DEFAULT_SECTION: Record<EmailSection['type'], Partial<EmailSection>> = {
    hero:          { heading: 'Something new is here', subheading: 'A short line on why it matters to the reader.', text: '', imageUrl: '', buttonText: 'Discover more', buttonUrl: 'https://' },
    content:       { heading: 'A note from us', text: 'Write a few sentences here. One idea per block reads best, especially on a phone.' },
    cta:           { heading: 'Ready when you are', text: 'One clear reason to click, in a single sentence.', buttonText: 'Get started', buttonUrl: 'https://' },
    announcement:  { heading: 'An update worth knowing', text: 'What changed, when, and what it means for the reader.', buttonText: '', buttonUrl: '' },
    'image-text':  { heading: 'Made with care', text: 'Tell the story behind the photo in two or three sentences.', imageUrl: '', imagePosition: 'left', buttonText: 'Learn more', buttonUrl: 'https://' },
    'feature-list': { heading: 'Why people choose us', features: [
      { iconName: 'feather', title: 'Thoughtfully made', description: 'A sentence on what makes this one different.' },
      { iconName: 'leaf', title: 'Built to last', description: 'A sentence on quality, materials or care.' },
      { iconName: 'hand-heart', title: 'Here to help', description: 'A sentence on support, returns or service.' },
    ] },
    testimonial:   { quote: 'Beautifully made, and a joy to use every day.', author: 'Alex Morgan', authorTitle: 'Customer' },
    testimonials:  { heading: 'Kind words', testimonials: [{ quote: 'Beautifully made, and a joy to use every day.', author: 'Alex Morgan', authorTitle: 'Customer', rating: 5 }, { quote: 'Thoughtful from start to finish. I keep coming back.', author: 'Sam Lee', authorTitle: 'Customer', rating: 5 }] },
    stats:         { heading: 'By the numbers', stats: [{ value: '10k+', label: 'Happy customers' }, { value: '4.9', label: 'Average rating' }, { value: '30 days', label: 'Free returns' }] },
    gallery:       { heading: 'A closer look', images: [{ url: '', alt: 'Photo 1' }, { url: '', alt: 'Photo 2' }, { url: '', alt: 'Photo 3' }] },
    'image-block': { images: [{ url: '', alt: 'Photo 1' }, { url: '', alt: 'Photo 2' }] },
    'pricing-table': { heading: 'Pricing', plans: [{ name: 'Pro', price: '$29', period: '/mo', features: ['Feature A', 'Feature B'], buttonText: 'Start free trial' }] },
    coupon:        { heading: 'A little something for you', text: 'Use this code at checkout.', code: 'WELCOME10', expiryText: 'Valid for 7 days' },
    columns:       { heading: '', columns: [{ heading: 'First point', text: 'A short line about it.' }, { heading: 'Second point', text: 'A short line about it.' }] },
    'social-links': { heading: 'Follow along', socialLinks: [{ platform: 'Instagram', url: 'https://' }, { platform: 'LinkedIn', url: 'https://' }, { platform: 'X', url: 'https://' }] },
    header:        { logoUrl: '', logoAlt: '', tagline: '', columns: [] },
    footer:        {
      text: "You're receiving this email because you signed up for our updates.",
      buttonText: '', buttonUrl: '', logoUrl: '',
      columns: [{ heading: 'Shop', buttonUrl: 'https://' }, { heading: 'About', buttonUrl: 'https://' }, { heading: 'Help', buttonUrl: 'https://' }],
      socialLinks: [{ platform: 'Instagram', url: 'https://' }, { platform: 'LinkedIn', url: 'https://' }, { platform: 'X', url: 'https://' }],
      copyright: `© ${new Date().getFullYear()} Your company. All rights reserved.`,
    },
    divider:       { text: '' },
    quote:         { text: 'A memorable line that stands on its own.', author: 'Author name', authorTitle: 'Title, Company' },
    'code-block':  { heading: 'Code example', text: 'console.log("Hello, world!");', language: 'javascript', subheading: 'Caption or explanation of the code.' },
    product:       { heading: 'New in', products: [
      { name: 'Product name', price: '$49', oldPrice: '', imageUrl: '', url: 'https://', buttonText: 'Shop now' },
      { name: 'Product name', price: '$39', oldPrice: '', imageUrl: '', url: 'https://', buttonText: 'Shop now' },
    ] },
    button:        { buttonText: 'Shop now', buttonUrl: 'https://', align: 'center' },
    spacer:        { spacerHeight: 32 },
    video:         { heading: 'Watch the video', videoUrl: 'https://', imageUrl: '', buttonText: 'Watch the video' },
    table:         { heading: '', tableHeader: true, tableRows: [['Item', 'Detail'], ['Opening hours', 'Mon to Fri, 9 to 5'], ['Where', 'Our shop']] },
    poll:          { heading: 'Quick question', text: 'Tap an answer, it takes one click.', pollOptions: ['Yes', 'Not yet', 'Tell me more'] },
    html:          { html: '' },
  };

  useEffect(() => {
    loadEmail();
  }, [emailId]);

  // Warn before closing/refreshing the tab with unsaved edits — the browser
  // shows its own generic message; custom text is ignored by modern browsers.
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  // Sync editedEmail when email loads (only on first load), seeding section colors from brand defaults
  useEffect(() => {
    if (email && !editedEmail && defaultColors && email.content_json) {
      const raw = email.content_json as GeneratedEmail;
      // Poll blocks need ids that tie their answer links to this email (a copied email gets its own).
      let pollsFilled = false;
      const seeded: GeneratedEmail = {
        ...raw,
        sections: raw.sections.map(s => {
          const needsPollIds = s.type === 'poll' && (!s.pollId || s.pollEmailId !== email.id);
          if (needsPollIds) pollsFilled = true;
          return {
            ...s,
            backgroundColor: s.backgroundColor ?? defaultColors.bodyBg,
            textColor:       s.textColor       ?? defaultColors.bodyColor,
            buttonColor:     s.buttonColor     ?? defaultColors.primaryColor,
            ...(needsPollIds ? { pollId: s.pollId || newPollId(), pollEmailId: email.id } : {}),
          };
        }),
      };
      setEditedEmail(seeded);
      if (pollsFilled) setIsDirty(true);
      // A blank email ("Start from blank") opens on the block palette so the first block is one click away.
      if (seeded.sections.length === 0) setLeftTab('add');
      // Collapse all sections by default
      setCollapsedSections(new Set(seeded.sections.map((_, i) => i)));
      // Baseline for undo/redo — the loaded state is index 0, nothing to undo past it.
      applyingHistoryRef.current = true;
      setHistoryState({ stack: [seeded], index: 0 });
    }
  }, [email, editedEmail, defaultColors, setEditedEmail]);

  const pushHistorySnapshot = useCallback((snapshot: GeneratedEmail) => {
    setHistoryState(prev => {
      const trimmed = prev.stack.slice(0, prev.index + 1);
      const top = trimmed[trimmed.length - 1];
      if (top && JSON.stringify(top) === JSON.stringify(snapshot)) return prev;
      const next = [...trimmed, snapshot];
      const overflow = next.length - MAX_HISTORY;
      const capped = overflow > 0 ? next.slice(overflow) : next;
      return { stack: capped, index: capped.length - 1 };
    });
  }, []);

  // Records a debounced snapshot after every settled edit, coalescing rapid
  // typing into one undo step. Structural actions (delete/duplicate/add/
  // reorder section) set forceImmediateHistoryRef first so they commit on the
  // next tick instead of waiting out the full debounce — otherwise Ctrl+Z
  // pressed right after one of those would skip past it.
  useEffect(() => {
    if (!editedEmail) return;
    if (applyingHistoryRef.current) { applyingHistoryRef.current = false; return; }
    if (historyDebounceRef.current) clearTimeout(historyDebounceRef.current);
    const delay = forceImmediateHistoryRef.current ? 0 : 600;
    forceImmediateHistoryRef.current = false;
    historyDebounceRef.current = setTimeout(() => pushHistorySnapshot(editedEmail), delay);
    return () => { if (historyDebounceRef.current) clearTimeout(historyDebounceRef.current); };
  }, [editedEmail, pushHistorySnapshot]);

  const undo = useCallback(() => {
    const { stack, index } = historyStateRef.current;
    if (index <= 0) return;
    const newIndex = index - 1;
    applyingHistoryRef.current = true;
    setEditedEmail(stack[newIndex]);
    setIsDirty(true);
    setHistoryState({ stack, index: newIndex });
  }, [setEditedEmail]);

  const redo = useCallback(() => {
    const { stack, index } = historyStateRef.current;
    if (index >= stack.length - 1) return;
    const newIndex = index + 1;
    applyingHistoryRef.current = true;
    setEditedEmail(stack[newIndex]);
    setIsDirty(true);
    setHistoryState({ stack, index: newIndex });
  }, [setEditedEmail]);

  // Global Ctrl/Cmd+Z / Ctrl/Cmd+Shift+Z — skipped while focus is inside a
  // text input/textarea so the browser's native per-character undo in that
  // field still works as expected; the toolbar buttons remain the reliable
  // way to undo/redo regardless of focus.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'z' || !(e.metaKey || e.ctrlKey)) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [undo, redo]);

  // Re-outlines the selection, fits the desktop iframe to its content and measures the selected
  // block for the floating toolbar. Runs after every load, in-place swap, resize and selection change.
  const syncFrame = useCallback(() => {
    const iframe = iframeRef.current;
    const doc = iframe?.contentDocument;
    const win = iframe?.contentWindow as PreviewWindow | null | undefined;
    if (!iframe || !doc?.body) return;
    const el = selectedElementRef.current;
    const si = el ? el.sectionIndex : selectedSectionRef.current;
    win?.__emSelect?.(si ?? null, el ? el.id : null);
    let next: SelectionRect | null = null;
    if (previewModeRef.current === 'desktop') {
      const cs = win?.getComputedStyle(doc.body);
      const h = doc.body.offsetHeight + (cs ? (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0) : 0);
      if (h > 0) iframe.style.height = `${Math.max(480, Math.ceil(h))}px`;
      if (si !== null && si !== undefined) {
        const root = doc.querySelector(`[data-em-root="${si}"]`);
        if (root) {
          const r = root.getBoundingClientRect();
          next = { index: si, top: r.top, left: r.left, width: r.width, height: r.height, frameWidth: iframe.clientWidth };
        }
      }
    }
    setSelRect(prev => {
      if (prev === next) return prev;
      if (prev && next && prev.index === next.index && prev.top === next.top && prev.left === next.left
        && prev.width === next.width && prev.height === next.height && prev.frameWidth === next.frameWidth) return prev;
      return next;
    });
  }, []);

  /** Re-applies the chosen inbox simulation inside the preview (after every load and in-place swap). */
  const runInboxSim = useCallback(() => {
    const win = iframeRef.current?.contentWindow as PreviewWindow | null | undefined;
    win?.__emSimulate?.(inboxSimRef.current, htmlStatsRef.current.clipFrom);
  }, []);

  /** Records the size of the HTML now in the preview, for the meter and Gmail clipping. */
  const recordHtml = useCallback((html: string | null | undefined) => {
    const stats = measureEmailHtml(html);
    htmlStatsRef.current = stats;
    setHtmlStats(prev => (prev.bytes === stats.bytes && prev.clipFrom === stats.clipFrom ? prev : stats));
  }, []);

  // Swaps freshly rendered HTML into the mounted preview without reloading it.
  const applyPreviewHtml = useCallback((html: string) => {
    latestHtmlRef.current = html;
    recordHtml(html);
    const doc = iframeRef.current?.contentDocument;
    if (!doc?.body || !doc.head || !doc.getElementById('em-editor-style')) {
      setFrameDoc(html);
      return;
    }
    try {
      const next = new DOMParser().parseFromString(html, 'text/html');
      const copyAttrs = (from: Element, to: Element) => {
        Array.from(to.attributes).forEach(a => to.removeAttribute(a.name));
        Array.from(from.attributes).forEach(a => to.setAttribute(a.name, a.value));
      };
      copyAttrs(next.documentElement, doc.documentElement);
      const headHtml = next.head.innerHTML;
      if (headHtml !== lastHeadRef.current) {
        lastHeadRef.current = headHtml;
        const editorStyle = doc.getElementById('em-editor-style');
        doc.head.innerHTML = headHtml;
        if (editorStyle) doc.head.appendChild(editorStyle);
      }
      copyAttrs(next.body, doc.body);
      doc.body.innerHTML = next.body.innerHTML;
      runInboxSim();
      syncFrame();
    } catch {
      setFrameDoc(html);
    }
  }, [syncFrame, recordHtml, runInboxSim]);

  // Switching inbox: restore the untouched render, then apply the new simulation to it.
  const changeInboxSim = useCallback((next: InboxSim) => {
    inboxSimRef.current = next;
    setInboxSim(next);
    const html = latestHtmlRef.current;
    if (html) applyPreviewHtml(html);
    else runInboxSim();
  }, [applyPreviewHtml, runInboxSim]);

  // Debounced live preview: re-render on every edit with 700ms debounce
  useEffect(() => {
    if (!editedEmail) return;
    if (previewDebounceRef.current) clearTimeout(previewDebounceRef.current);
    previewDebounceRef.current = setTimeout(async () => {
      if (previewAbortRef.current) previewAbortRef.current.abort();
      const controller = new AbortController();
      previewAbortRef.current = controller;
      setPreviewing(true);
      try {
        const res = await fetch(`/api/email-generations/${emailId}/preview`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content_json: editedEmail }),
          signal: controller.signal,
        });
        if (res.ok) {
          const data = await res.json();
          if (typeof data.html === 'string') applyPreviewHtml(data.html);
        }
      } catch (e) {
        if ((e as Error).name !== 'AbortError') console.error('Preview error:', e);
      } finally {
        setPreviewing(false);
      }
    }, 700);
    return () => {
      if (previewDebounceRef.current) clearTimeout(previewDebounceRef.current);
      previewAbortRef.current?.abort();
    };
  }, [editedEmail, emailId, applyPreviewHtml]);

  // Keep the outline and floating toolbar in step with the selection, and with the window size.
  useEffect(() => { syncFrame(); }, [selectedElement, selectedSection, previewMode, syncFrame]);
  useEffect(() => {
    window.addEventListener('resize', syncFrame);
    return () => window.removeEventListener('resize', syncFrame);
  }, [syncFrame]);

  // Toasts (block deleted · Undo) dismiss themselves after a few seconds.
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const loadEmail = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const res = await fetch(`/api/email-generations/${emailId}`);
      
      if (!res.ok) {
        setError('Failed to load email');
        return;
      }

      const data = await res.json();
      setEmail(data.generation);
      if (data.defaultColors) setDefaultColors(data.defaultColors);
      if (data.trialStatus) setTrialStatus(data.trialStatus);
      if (typeof data.senderName === 'string') setSenderName(data.senderName);
      setBrandKit(data.brandKit ?? null);
      savedHtmlRef.current = data.generation?.html_code ?? null;
      // The preview iframe starts from the saved render; later edits are swapped in place.
      setFrameDoc(data.generation?.html_code ?? null);
      if (!latestHtmlRef.current && data.generation?.html_code) {
        latestHtmlRef.current = data.generation.html_code;
        recordHtml(data.generation.html_code);
      }
    } catch (err) {
      console.error('Error loading email:', err);
      setError('An error occurred while loading the email');
    } finally {
      setLoading(false);
    }
  };

  const updateEmailField = useCallback((field: keyof GeneratedEmail, value: string) => {
    setEditedEmail(prev => prev ? { ...prev, [field]: value } : prev);
    setIsDirty(true);
  }, [setEditedEmail]);

  const updateSection = useCallback((index: number, updates: Partial<EmailSection>) => {
    setEditedEmail(prev => {
      if (!prev) return prev;
      const sections = prev.sections.map((s, i) => i === index ? { ...s, ...updates } : s);
      return { ...prev, sections };
    });
    setIsDirty(true);
  }, [setEditedEmail]);

  const updateFrame = useCallback((frame: FrameOverride | undefined) => {
    setEditedEmail(prev => (prev ? { ...prev, frame } : prev));
    setIsDirty(true);
  }, [setEditedEmail]);

  // Copies one block's border settings onto every block (outline stays per-block).
  const applyBorderToAllSections = useCallback((border: BorderOverride | undefined) => {
    forceImmediateHistoryRef.current = true;
    setEditedEmail(prev => {
      if (!prev) return prev;
      const shared = border ? { ...border, outline: undefined } : undefined;
      return { ...prev, sections: prev.sections.map(s => ({ ...s, border: shared ? { ...shared } : undefined })) };
    });
    setIsDirty(true);
  }, [setEditedEmail]);

  // Writes (or clears) one element's style override. When the element's role has an
  // "apply to all" wildcard active and no individual override, the wildcard is edited instead.
  const setElementStyle = useCallback((sectionIndex: number, id: string, patch: Partial<ElementStyle>) => {
    setEditedEmail(prev => {
      if (!prev) return prev;
      const sections = prev.sections.map((s, i) => {
        if (i !== sectionIndex) return s;
        const styles: Record<string, ElementStyle> = { ...(s.styles || {}) };
        const wild = wildcardOf(id);
        const key = wild && styles[wild] && !styles[id] ? wild : id;
        const merged: Record<string, unknown> = { ...(styles[key] || {}), ...patch };
        for (const k of Object.keys(merged)) if (merged[k] === undefined) delete merged[k];
        if (Object.keys(merged).length === 0) delete styles[key];
        else styles[key] = merged as ElementStyle;
        return { ...s, styles: Object.keys(styles).length ? styles : undefined };
      });
      return { ...prev, sections };
    });
    setIsDirty(true);
  }, [setEditedEmail]);

  const toggleElementApplyAll = useCallback((sectionIndex: number, id: string, on: boolean) => {
    const wild = wildcardOf(id);
    if (!wild) return;
    setEditedEmail(prev => {
      if (!prev) return prev;
      const sections = prev.sections.map((s, i) => {
        if (i !== sectionIndex) return s;
        const styles: Record<string, ElementStyle> = { ...(s.styles || {}) };
        if (on) {
          styles[wild] = { ...(styles[wild] || {}), ...(styles[id] || {}) };
          delete styles[id];
        } else {
          styles[id] = { ...(styles[wild] || {}) };
        }
        return { ...s, styles };
      });
      return { ...prev, sections };
    });
    setIsDirty(true);
  }, [setEditedEmail]);

  const resetElementStyle = useCallback((sectionIndex: number, id: string) => {
    setEditedEmail(prev => {
      if (!prev) return prev;
      const sections = prev.sections.map((s, i) => {
        if (i !== sectionIndex || !s.styles) return s;
        const styles: Record<string, ElementStyle> = { ...s.styles };
        const wild = wildcardOf(id);
        if (styles[id]) delete styles[id];
        else if (wild) delete styles[wild];
        return { ...s, styles: Object.keys(styles).length ? styles : undefined };
      });
      return { ...prev, sections };
    });
    setIsDirty(true);
  }, [setEditedEmail]);

  // Shared iframe onLoad: element click-to-select + inline text editing
  const handleIframeLoad = useCallback(() => {
    const iframe = iframeRef.current;
    if (!iframe?.contentDocument?.body) return;
    const doc = iframe.contentDocument;
    if (doc.getElementById('em-editor-style')) return;
    // The head as the email renders it, so in-place swaps only rewrite it when it changes.
    lastHeadRef.current = doc.head.innerHTML;

    const style = doc.createElement('style');
    style.id = 'em-editor-style';
    style.textContent = `
      [data-em-root] { cursor: pointer !important; outline: 1.5px solid transparent !important; outline-offset: -1.5px !important; transition: outline-color 0.15s ease, box-shadow 0.15s ease !important; }
      [data-em-root]:hover { outline-color: rgba(234,88,12,0.6) !important; }
      [data-em-root].em-selected, [data-em-root].em-selected:hover { outline: 2px solid #ea580c !important; outline-offset: -2px !important; box-shadow: inset 0 0 0 2px rgba(255,255,255,0.85), inset 0 0 0 6px rgba(234,88,12,0.10) !important; }
      [data-em-el] { transition: outline-color 0.15s ease !important; }
      [data-em-el]:hover { outline: 1px dashed rgba(234,88,12,0.55) !important; outline-offset: 2px !important; cursor: pointer !important; }
      [data-em-field]:not([contenteditable="true"]):hover { cursor: text !important; }
      .em-el-selected, .em-el-selected:hover { outline: 2px solid #ea580c !important; outline-offset: 2px !important; box-shadow: 0 0 0 2px rgba(255,255,255,0.9) !important; }
      [data-em-field][contenteditable="true"] { outline: 2px solid #ea580c !important; outline-offset: 2px !important; box-shadow: 0 0 0 2px rgba(255,255,255,0.9) !important; border-radius: 2px !important; cursor: text !important; }
    `;
    doc.head.appendChild(style);

    const script = doc.createElement('script');
    script.textContent = `(function() {
  // Blocks are looked up on every call: the editor swaps new HTML into this document in place.
  function roots() { return Array.from(document.querySelectorAll('[data-em-root]')); }

  function toHex(c) {
    var m = (c || '').match(/[\\d.]+/g);
    if (!m || m.length < 3) return undefined;
    if (m.length >= 4 && parseFloat(m[3]) === 0) return undefined;
    return '#' + m.slice(0, 3).map(function(x) {
      var h = Math.round(parseFloat(x)).toString(16);
      return h.length < 2 ? '0' + h : h;
    }).join('');
  }

  // What the element actually looks like right now, so the toolbar can show real values.
  function describe(el) {
    var cs = getComputedStyle(el);
    return {
      color: toHex(cs.color),
      backgroundColor: toHex(cs.backgroundColor),
      fontSize: parseFloat(cs.fontSize),
      bold: parseInt(cs.fontWeight, 10) >= 600,
      italic: cs.fontStyle === 'italic',
      underline: (cs.textDecorationLine || '').indexOf('underline') >= 0,
      align: cs.textAlign
    };
  }

  // Called by the editor (also after every preview reload) to outline the selected element or block.
  window.__emSelect = function(si, id) {
    Array.from(document.querySelectorAll('.em-el-selected')).forEach(function(n) { n.classList.remove('em-el-selected'); });
    roots().forEach(function(r) { r.classList.remove('em-selected'); });
    if (si === null || si === undefined) return;
    if (id) {
      var el = Array.from(document.querySelectorAll('[data-em-el]')).filter(function(n) {
        return n.getAttribute('data-em-si') === String(si) && n.getAttribute('data-em-el') === id;
      })[0];
      if (el) { el.classList.add('em-el-selected'); return; }
    }
    roots().forEach(function(r) { if (r.getAttribute('data-em-root') === String(si)) r.classList.add('em-selected'); });
  };

  // One delegated click handler: the innermost tagged element under the cursor is selected;
  // text fields also start inline editing. Clicking elsewhere in a block selects the block.
  document.addEventListener('click', function(e) {
    if (document.querySelector('[contenteditable="true"]')) return;
    var target = e.target;
    var root = target.closest ? target.closest('[data-em-root]') : null;
    if (!root) { window.parent.postMessage({ type: 'em-deselect' }, '*'); return; }
    var si = parseInt(root.getAttribute('data-em-root'), 10);
    if (isNaN(si)) return;
    e.preventDefault();
    e.stopPropagation();
    var el = target.closest('[data-em-el]');
    if (el) {
      var id = el.getAttribute('data-em-el');
      window.__emSelect(si, id);
      window.parent.postMessage({ type: 'element-click', sectionIndex: si, id: id, kind: el.getAttribute('data-em-kind'), computed: describe(el) }, '*');
      if (el.hasAttribute('data-em-field')) startEdit(el);
    } else {
      window.__emSelect(si, null);
      window.parent.postMessage({ type: 'element-click', sectionIndex: si, id: null }, '*');
    }
    window.parent.postMessage({ type: 'section-click', index: si }, '*');
  }, true);

  // Inbox simulations. The editor restores the untouched HTML before each call, so this only ever adds.
  // Web fonts become Arial or Georgia. Fonts every computer has are kept, as Outlook and Gmail keep them;
  // Windows has no Helvetica, so the Outlook view shows Arial for it.
  var SYSTEM_FONTS = ${JSON.stringify(SYSTEM_FONT_NAMES)};
  function fontFallbacks(mode) {
    var els = Array.from(document.body.querySelectorAll('*'));
    var picks = els.map(function(el) {
      var ff = (getComputedStyle(el).fontFamily || '').toLowerCase();
      var first = ff.split(',')[0].replace(/["']/g, '').trim();
      var helvetica = first === 'helvetica' || first === 'helvetica neue';
      if (helvetica) return mode === 'outlook' ? 'Arial, sans-serif' : null;
      if (SYSTEM_FONTS.indexOf(first) !== -1) return null;
      return /serif/.test(ff.replace(/sans-serif/g, '')) ? 'Georgia, serif' : 'Arial, sans-serif';
    });
    els.forEach(function(el, i) { if (picks[i]) el.style.setProperty('font-family', picks[i], 'important'); });
  }
  window.__emSimulate = function(mode, clipFrom) {
    var old = document.getElementById('em-sim-style');
    if (old) old.remove();
    if (!mode || mode === 'design') return;
    var css = '';
    if (mode === 'dark') {
      css = 'html{filter:invert(1) hue-rotate(180deg)!important;background:#fff!important}' +
        'img,picture,video,[style*="background-image"]{filter:invert(1) hue-rotate(180deg)!important}';
    }
    if (mode === 'outlook') {
      css = 'body *:not(.em-btn){border-radius:0!important}' +
        'body *{box-shadow:none!important;text-shadow:none!important;background-image:none!important}' +
        'table[style*="padding"],div[style*="padding"]{padding:0!important}';
      // Sent emails carry an Outlook-only copy (VML) of rounded buttons and of background photos from Emlet's own
      // image hosts, with the tint drawn into the photo and the block's padding kept, so those stay as designed.
      Array.from(document.querySelectorAll('[data-em-bgphoto]')).forEach(function(el) {
        el.style.setProperty('background-image', el.style.backgroundImage, 'important');
        var inner = el.querySelector('.em-section');
        if (inner) {
          inner.style.setProperty('background-image', inner.style.backgroundImage, 'important');
          ['padding-top', 'padding-right', 'padding-bottom', 'padding-left'].forEach(function(p) {
            inner.style.setProperty(p, inner.style.getPropertyValue(p), 'important');
          });
        }
      });
      Array.from(document.querySelectorAll('img[width]')).forEach(function(img) {
        var w = img.getAttribute('width');
        if (!/^\\d+$/.test(w || '')) return;
        img.style.setProperty('width', w + 'px', 'important');
        img.style.setProperty('max-width', 'none', 'important');
        img.style.setProperty('height', 'auto', 'important');
      });
      fontFallbacks('outlook');
    }
    if (mode === 'gmail') {
      fontFallbacks('gmail');
      if (clipFrom !== null && clipFrom !== undefined) {
        var hidden = false;
        roots().forEach(function(r) {
          var i = parseInt(r.getAttribute('data-em-root'), 10);
          if (i >= clipFrom) { r.style.setProperty('display', 'none', 'important'); hidden = true; }
        });
        if (hidden) {
          var bar = document.createElement('div');
          bar.id = 'em-sim-clip';
          bar.setAttribute('style', 'font:13px Arial,sans-serif;color:#202124;padding:16px 24px;text-align:left;');
          bar.innerHTML = '[Message clipped]&nbsp;&nbsp;<span style="color:#1a73e8;text-decoration:underline">View entire message</span>';
          document.body.appendChild(bar);
        }
      }
    }
    if (css) {
      var st = document.createElement('style');
      st.id = 'em-sim-style';
      st.textContent = css;
      document.head.appendChild(st);
    }
  };

  // Editor shortcuts still work after clicking into the email (but not while editing text in it).
  document.addEventListener('keydown', function(e) {
    if (document.querySelector('[contenteditable="true"]')) return;
    var k = e.key;
    var mod = e.metaKey || e.ctrlKey;
    var wanted = k === 'Escape' || k === 'Delete' || k === 'Backspace' || k === 'ArrowUp' || k === 'ArrowDown' || k === '?' ||
      (mod && (k === 'd' || k === 'D' || k === 'z' || k === 'Z' || k === 's' || k === 'S' || k === '=' || k === '+' || k === '-' || k === '0'));
    if (!wanted) return;
    e.preventDefault();
    window.parent.postMessage({ type: 'em-key', key: k, metaKey: e.metaKey, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey }, '*');
  });

  function startEdit(el) {
    var field = el.getAttribute('data-em-field');
    var si = parseInt(el.getAttribute('data-em-si'), 10);
    if (!field || isNaN(si)) return;
    var isText = field === 'text';
    // Walk up from the clicked element itself to find its block (closest() is correct
    // whatever the block's DOM order is).
    var sectionEl = el.closest('[data-em-root]');
    var textGroup = isText
      ? Array.from(sectionEl ? sectionEl.querySelectorAll('[data-em-field="text"]') : [el])
      : null;
    var origContent = el.textContent || '';
    el.setAttribute('contenteditable', 'true');
    el.setAttribute('data-em-editing', '1');
    el.focus();
    try {
      var r = document.createRange();
      r.selectNodeContents(el);
      var sel = window.getSelection();
      if (sel) { sel.removeAllRanges(); sel.addRange(r); }
    } catch(err) {}
    var done = false;
    function commit() {
      if (done) return; done = true;
      el.setAttribute('contenteditable', 'false');
      el.removeAttribute('data-em-editing');
      var value = isText && textGroup && textGroup.length > 1
        ? textGroup.map(function(p) { return (p.textContent || '').trim(); }).join('\\n\\n')
        : (el.textContent || '').trim();
      if (value !== origContent.trim()) {
        window.parent.postMessage({ type: 'field-update', sectionIndex: si, field: field, value: value }, '*');
      }
    }
    function cancel() {
      if (done) return; done = true;
      el.setAttribute('contenteditable', 'false');
      el.removeAttribute('data-em-editing');
      el.textContent = origContent;
    }
    el.addEventListener('blur', function() { setTimeout(commit, 80); }, { once: true });
    el.addEventListener('keydown', function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); el.removeEventListener('keydown', onKey); cancel(); return; }
      if (e.key === 'Enter' && !e.shiftKey && !isText) { e.preventDefault(); el.removeEventListener('keydown', onKey); el.blur(); }
    });
  }
})();`;
    doc.body.appendChild(script);
    // Refit whenever the email's height changes (images loading, blocks added or removed).
    const RO = (iframe.contentWindow as (Window & typeof globalThis) | null)?.ResizeObserver;
    if (RO) new RO(() => syncFrame()).observe(doc.body);
    runInboxSim();
    // A fresh mount (first load, or switching desktop/mobile): re-outline whatever is selected.
    syncFrame();
  }, [syncFrame, runInboxSim]);

  const deleteSection = useCallback((index: number) => {
    if (editedEmailRef.current?.locked) return; // locked layout: blocks can't be added, removed or moved
    forceImmediateHistoryRef.current = true;
    setSelectedElement(null);
    setEditedEmail(prev => {
      if (!prev) return prev;
      return { ...prev, sections: prev.sections.filter((_, i) => i !== index) };
    });
    setCollapsedSections(prev => {
      const next = new Set<number>();
      prev.forEach(i => { if (i < index) next.add(i); else if (i > index) next.add(i - 1); });
      return next;
    });
    // Same reindexing every other section index below has to do — otherwise
    // deleting a section above the selected/AI-open one leaves that state
    // pointing at whatever section slid into the old index.
    const shiftOrClear = (i: number | null) => i === null ? null : i === index ? null : i > index ? i - 1 : i;
    setSelectedSection(shiftOrClear);
    setAiOpenSection(shiftOrClear);
    setIsDirty(true);
  }, [setEditedEmail]);

  const duplicateSection = useCallback((index: number) => {
    if (editedEmailRef.current?.locked) return; // locked layout: blocks can't be added, removed or moved
    forceImmediateHistoryRef.current = true;
    setSelectedElement(null);
    setEditedEmail(prev => {
      if (!prev) return prev;
      const sections = [...prev.sections];
      const copy = structuredClone(sections[index]);
      sections.splice(index + 1, 0, copy.type === 'poll' ? { ...copy, pollId: newPollId(), pollEmailId: emailId } : copy);
      return { ...prev, sections };
    });
    // Existing collapsed/selected/AI-open state below the insertion point needs
    // to shift down by one, same reasoning as deleteSection/reorderSections —
    // otherwise it ends up pointing at whatever slid into its old index.
    setCollapsedSections(prev => {
      const next = new Set<number>();
      prev.forEach(i => next.add(i > index ? i + 1 : i));
      return next;
    });
    const shiftForInsert = (i: number | null) => i === null ? null : i > index ? i + 1 : i;
    setSelectedSection(shiftForInsert);
    setAiOpenSection(shiftForInsert);
    setIsDirty(true);
  }, [emailId, setEditedEmail]);

  const reorderSections = useCallback((oldIndex: number, newIndex: number) => {
    if (editedEmailRef.current?.locked) return; // locked layout: blocks can't be added, removed or moved
    forceImmediateHistoryRef.current = true;
    setSelectedElement(null);
    setEditedEmail(prev => {
      if (!prev) return prev;
      return { ...prev, sections: arrayMove(prev.sections, oldIndex, newIndex) };
    });
    setCollapsedSections(prev => {
      if (prev.size === 0) return prev;
      const next = new Set<number>();
      prev.forEach(i => {
        if (i === oldIndex) { next.add(newIndex); return; }
        if (oldIndex < newIndex && i > oldIndex && i <= newIndex) { next.add(i - 1); return; }
        if (oldIndex > newIndex && i >= newIndex && i < oldIndex) { next.add(i + 1); return; }
        next.add(i);
      });
      return next;
    });
    const shiftForMove = (prev: number | null) => {
      if (prev === null) return null;
      if (prev === oldIndex) return newIndex;
      if (oldIndex < newIndex && prev > oldIndex && prev <= newIndex) return prev - 1;
      if (oldIndex > newIndex && prev >= newIndex && prev < oldIndex) return prev + 1;
      return prev;
    };
    setSelectedSection(shiftForMove);
    setAiOpenSection(shiftForMove);
    setIsDirty(true);
  }, [setEditedEmail]);

  // Puts a block back where it was (the Undo on the "Block deleted" toast).
  const insertSectionAt = useCallback((index: number, section: EmailSection) => {
    forceImmediateHistoryRef.current = true;
    setSelectedElement(null);
    setEditedEmail(prev => {
      if (!prev) return prev;
      const sections = [...prev.sections];
      sections.splice(Math.min(index, sections.length), 0, section);
      return { ...prev, sections };
    });
    setCollapsedSections(prev => {
      const next = new Set<number>();
      prev.forEach(i => next.add(i >= index ? i + 1 : i));
      next.add(index);
      return next;
    });
    const shiftForInsert = (i: number | null) => i === null ? null : i >= index ? i + 1 : i;
    setSelectedSection(shiftForInsert);
    setAiOpenSection(shiftForInsert);
    setIsDirty(true);
  }, [setEditedEmail]);

  // A new block goes below the selected one (or at the end) and is selected, so its settings open on the right.
  const samplePhotosRef = useRef<SamplePhotos | null>(null);
  const addSection = useCallback((type: EmailSection['type'], index?: number) => {
    if (editedEmailRef.current?.locked) return; // locked layout: blocks can't be added, removed or moved
    const newSection: EmailSection = withSamplePhotos(structuredClone({ type, ...DEFAULT_SECTION[type] }) as EmailSection, samplePhotosRef.current);
    if (type === 'poll') Object.assign(newSection, { pollId: newPollId(), pollEmailId: emailId });
    const sel = selectedSectionRef.current;
    const count = editedEmailRef.current?.sections.length ?? 0;
    const at = index !== undefined ? Math.max(0, Math.min(index, count)) : sel !== null && sel < count ? sel + 1 : count;
    insertSectionAt(at, newSection);
    revealSelectionRef.current = true;
    setSelectedSection(at);
    setAiOpenSection(null);
  }, [insertSectionAt, emailId]);

  // Sample photos for new image blocks: load once. Without them a new block simply starts without a photo.
  useEffect(() => {
    let cancelled = false;
    fetch('/api/sample-photos')
      .then(res => (res.ok ? res.json() : null))
      .then((data: SamplePhotos | null) => {
        if (cancelled || !data || !Array.isArray(data.wide) || !Array.isArray(data.square)) return;
        samplePhotosRef.current = { wide: data.wide.filter(u => typeof u === 'string'), square: data.square.filter(u => typeof u === 'string') };
      })
      .catch(() => { /* blocks still add, just without a sample photo */ });
    return () => { cancelled = true; };
  }, []);

  // Saved blocks: load once, insert a copy like any new block, save the selected block under a name.
  useEffect(() => {
    let cancelled = false;
    fetch('/api/saved-blocks')
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (cancelled || !data) return;
        setSavedBlocksAvailable(!!data.available);
        setSavedBlocks(Array.isArray(data.blocks) ? data.blocks : []);
      })
      .catch(() => { /* the palette still works without them */ });
    return () => { cancelled = true; };
  }, []);

  const insertSavedBlock = useCallback((saved: SavedBlock, index?: number) => {
    const copy = JSON.parse(JSON.stringify(saved.block)) as EmailSection;
    if (copy.type === 'poll') Object.assign(copy, { pollId: newPollId(), pollEmailId: emailId });
    const sel = selectedSectionRef.current;
    const count = editedEmailRef.current?.sections.length ?? 0;
    const at = index !== undefined ? Math.max(0, Math.min(index, count)) : sel !== null && sel < count ? sel + 1 : count;
    insertSectionAt(at, copy);
    revealSelectionRef.current = true;
    setSelectedSection(at);
    setAiOpenSection(null);
  }, [insertSectionAt, emailId]);

  // ── Drag and drop onto the canvas ──
  // The preview is an iframe, which swallows drag events, so while something is being dragged a clear layer
  // covers it. That layer works out which gap between blocks the pointer is nearest and draws a line there.
  const startCanvasDrag = useCallback((e: React.DragEvent, payload: CanvasDragPayload, label: string) => {
    dragPayloadRef.current = payload;
    e.dataTransfer.effectAllowed = payload.kind === 'move' ? 'move' : 'copy';
    e.dataTransfer.setData('text/plain', label);
    // Shown on the next frame: changing the page inside dragstart can cancel the drag in some browsers.
    requestAnimationFrame(() => {
      if (dragPayloadRef.current === payload) setCanvasDrag({ label, move: payload.kind === 'move' });
    });
  }, []);

  const endCanvasDrag = useCallback(() => {
    dragPayloadRef.current = null;
    setCanvasDrag(null);
    setDropAt(null);
  }, []);

  // A drop anywhere, or a drag cancelled with Esc, always clears the layer (the dragged button may be gone by then).
  useEffect(() => {
    if (!canvasDrag) return;
    window.addEventListener('dragend', endCanvasDrag);
    window.addEventListener('drop', endCanvasDrag);
    return () => {
      window.removeEventListener('dragend', endCanvasDrag);
      window.removeEventListener('drop', endCanvasDrag);
    };
  }, [canvasDrag, endCanvasDrag]);

  /** The gap nearest the pointer: the index a block dropped there would get, and where to draw the line (preview px). */
  const measureDrop = useCallback((clientY: number, layer: HTMLElement): { index: number; top: number } | null => {
    const iframe = iframeRef.current;
    const doc = iframe?.contentDocument;
    const win = iframe?.contentWindow;
    if (!iframe || !doc || !win) return null;
    const rect = layer.getBoundingClientRect();
    // The canvas can be zoomed; the preview measures in its own pixels.
    const scale = win.innerHeight > 0 && rect.height > 0 ? rect.height / win.innerHeight : 1;
    const y = (clientY - rect.top) / scale;
    const count = editedEmailRef.current?.sections.length ?? 0;
    let lastBottom: number | null = null;
    for (let i = 0; i < count; i++) {
      const el = doc.querySelector(`[data-em-root="${i}"]`);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (y < r.top + r.height / 2) return { index: i, top: r.top };
      lastBottom = r.bottom;
    }
    return { index: count, top: lastBottom ?? 24 };
  }, []);

  const overCanvas = useCallback((e: React.DragEvent<HTMLElement>) => {
    if (!dragPayloadRef.current) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = dragPayloadRef.current.kind === 'move' ? 'move' : 'copy';
    const next = measureDrop(e.clientY, e.currentTarget);
    setDropAt(prev => (prev && next && prev.index === next.index && prev.top === next.top ? prev : next));
  }, [measureDrop]);

  /** Puts the dragged block at `index`: a new block, a copy of a saved one, or the moved block. */
  const dropBlockAt = useCallback((index: number) => {
    const payload = dragPayloadRef.current;
    endCanvasDrag();
    if (!payload) return;
    if (payload.kind === 'new') addSection(payload.type, index);
    else if (payload.kind === 'saved') insertSavedBlock(payload.saved, index);
    else {
      const to = index > payload.from ? index - 1 : index;
      if (to !== payload.from) reorderSections(payload.from, to);
    }
  }, [endCanvasDrag, addSection, insertSavedBlock, reorderSections]);

  const dropOnCanvas = useCallback((e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    const at = measureDrop(e.clientY, e.currentTarget);
    if (at) dropBlockAt(at.index);
    else endCanvasDrag();
  }, [measureDrop, dropBlockAt, endCanvasDrag]);

  /** The clear layer over the preview while a block is dragged, with the line showing where it will land. */
  const renderDropLayer = () => canvasDrag && (
    <div
      className="absolute inset-0 z-20"
      onDragOver={overCanvas}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropAt(null); }}
      onDrop={dropOnCanvas}
      aria-hidden
    >
      <div className="pointer-events-none absolute inset-0 rounded-sm bg-primary/[0.03] ring-2 ring-inset ring-primary/25" />
      {dropAt && (
        <div className="pointer-events-none absolute inset-x-3 h-[3px] -translate-y-1/2 rounded-full bg-primary shadow-[0_0_0_3px_rgb(255_255_255/0.6)]" style={{ top: dropAt.top }}>
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-primary px-2 py-0.5 text-[11px] font-medium text-on-primary shadow-sm">
            {canvasDrag.move ? 'Move here' : `Drop ${canvasDrag.label.toLowerCase()} here`}
          </span>
        </div>
      )}
    </div>
  );

  const saveBlock = async () => {
    if (!saveBlockDraft || !editedEmail) return;
    const block = editedEmail.sections[saveBlockDraft.index];
    if (!block) return;
    setSavingBlock(true);
    setSaveBlockError(null);
    try {
      const res = await fetch('/api/saved-blocks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: saveBlockDraft.name, block }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.available === false) setSavedBlocksAvailable(false);
        setSaveBlockError(data.error || "Couldn't save the block. Please try again.");
        return;
      }
      setSavedBlocks(prev => [data.block, ...prev]);
      setSavedBlocksAvailable(true);
      setSaveBlockDraft(null);
      setToast({ id: Date.now(), message: `Saved \u201c${data.block.name}\u201d to your blocks`, actionLabel: 'View', onAction: () => setLeftTab('add') });
    } catch {
      setSaveBlockError("Couldn't save the block. Please try again.");
    } finally {
      setSavingBlock(false);
    }
  };

  const forgetSavedBlock = async (saved: SavedBlock) => {
    setSavedBlocks(prev => prev.filter(b => b.id !== saved.id));
    const res = await fetch(`/api/saved-blocks/${saved.id}`, { method: 'DELETE' }).catch(() => null);
    if (!res?.ok) {
      setSavedBlocks(prev => [saved, ...prev.filter(b => b.id !== saved.id)]);
      setToast({ id: Date.now(), message: "Couldn't delete that saved block" });
    }
  };

  // Deleting is instant; the toast offers an Undo instead of asking first.
  const deleteSectionWithUndo = useCallback((index: number) => {
    if (editedEmailRef.current?.locked) return; // locked layout: blocks can't be added, removed or moved
    const removed = editedEmailRef.current?.sections[index];
    deleteSection(index);
    if (!removed) return;
    const label = BLOCK_TYPES.find(b => b.type === removed.type)?.label ?? 'Block';
    setToast({
      id: Date.now(),
      message: `${label} block deleted`,
      actionLabel: 'Undo',
      onAction: () => insertSectionAt(index, removed),
    });
  }, [deleteSection, insertSectionAt]);

  // Selecting from Layers or the keyboard: open that block's settings and bring it into view on the canvas.
  const selectBlock = useCallback((index: number) => {
    revealSelectionRef.current = previewModeRef.current === 'desktop';
    setSelectedSection(index);
    setSelectedElement(null);
    setAiOpenSection(prev => (prev === index ? prev : null));
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedSection(null);
    setSelectedElement(null);
    setAiOpenSection(null);
  }, []);

  // With nothing selected the right panel shows the email's own settings (subject, preview text, fonts, frame).
  const openEmailSettings = clearSelection;

  // Scroll the canvas to a block selected from outside it, once its position is measured.
  useEffect(() => {
    if (!revealSelectionRef.current || !selRect || selRect.index !== selectedSectionRef.current) return;
    revealSelectionRef.current = false;
    const canvas = canvasRef.current;
    const iframe = iframeRef.current;
    if (!canvas || !iframe) return;
    const c = canvas.getBoundingClientRect();
    const top = iframe.getBoundingClientRect().top - c.top + selRect.top * zoomRef.current;
    if (top < 48 || top + Math.min(selRect.height * zoomRef.current, c.height / 2) > c.height - 24) {
      canvas.scrollTo({ top: Math.max(0, canvas.scrollTop + top - 96), behavior: 'smooth' });
    }
  }, [selRect]);

  // Editor shortcuts. Returns true when the key was used. Ctrl/Cmd+Z is handled by the undo effect for the page
  // itself; from inside the email (fromFrame) it's handled here too.
  const runShortcut = useCallback((k: ShortcutKey, fromFrame: boolean): boolean => {
    const mod = k.metaKey || k.ctrlKey;
    const key = k.key;
    if (key === '?') { setShortcutsOpen(true); return true; }
    if (fromFrame && mod && key.toLowerCase() === 'z') { if (k.shiftKey) redo(); else undo(); return true; }
    if (fromFrame && mod && key.toLowerCase() === 's') { void handleSaveRef.current(); return true; }
    if (mod && !k.altKey && (key === '=' || key === '+')) { setZoom(z => stepZoom(z, 1)); return true; }
    if (mod && !k.altKey && key === '-') { setZoom(z => stepZoom(z, -1)); return true; }
    if (mod && !k.altKey && key === '0') { setZoom(1); return true; }
    const sel = selectedSectionRef.current;
    const count = editedEmailRef.current?.sections.length ?? 0;
    if (key === 'Escape') {
      if (selectedElementRef.current) { setSelectedElement(null); return true; }
      if (sel !== null) { clearSelection(); return true; }
      return false;
    }
    const isVertical = key === 'ArrowUp' || key === 'ArrowDown';
    if (sel === null || sel >= count) {
      if (isVertical && !mod && !k.altKey && count > 0) { selectBlock(key === 'ArrowDown' ? 0 : count - 1); return true; }
      return false;
    }
    const isLocked = !!editedEmailRef.current?.locked;
    if (key === 'Delete' || key === 'Backspace') { if (!isLocked) deleteSectionWithUndo(sel); return true; }
    if (mod && key.toLowerCase() === 'd') {
      if (isLocked) return true;
      duplicateSection(sel);
      selectBlock(sel + 1);
      return true;
    }
    if (isVertical && k.altKey && !mod) {
      const to = key === 'ArrowUp' ? sel - 1 : sel + 1;
      if (to >= 0 && to < count) { revealSelectionRef.current = previewModeRef.current === 'desktop'; reorderSections(sel, to); }
      return true;
    }
    if (isVertical && !mod && !k.altKey) {
      const to = key === 'ArrowUp' ? Math.max(0, sel - 1) : Math.min(count - 1, sel + 1);
      selectBlock(to);
      return true;
    }
    return false;
  }, [undo, redo, clearSelection, selectBlock, deleteSectionWithUndo, duplicateSection, reorderSections]);
  const runShortcutRef = useRef(runShortcut);
  useEffect(() => { runShortcutRef.current = runShortcut; }, [runShortcut]);
  const aiChatOpenRef = useRef(aiChatOpen);
  useEffect(() => { aiChatOpenRef.current = aiChatOpen; }, [aiChatOpen]);

  // Shortcuts on the page itself: skipped while typing, in menus, tabs and dialogs, and during a keyboard drag.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (target) {
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable) return;
        if (target.closest('[role="dialog"], [role="menu"], [role="tablist"], [role="listbox"], [aria-roledescription="sortable"]')) return;
      }
      if (document.querySelector('[role="dialog"]') || aiChatOpenRef.current) return;
      if (e.key.toLowerCase() === 'z' && (e.metaKey || e.ctrlKey)) return;
      if (runShortcutRef.current(e, false)) e.preventDefault();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Messages from the email preview: a key pressed inside it, or a click on empty space around the blocks.
  useEffect(() => {
    const handler = (e: MessageEvent) => {
      if (!iframeRef.current || e.source !== iframeRef.current.contentWindow) return;
      if (e.data?.type === 'em-deselect') { setSelectedSection(null); setSelectedElement(null); setAiOpenSection(null); }
      if (e.data?.type === 'em-key' && typeof e.data.key === 'string') {
        if (document.querySelector('[role="dialog"]') || aiChatOpenRef.current) return;
        runShortcutRef.current({
          key: e.data.key,
          metaKey: !!e.data.metaKey,
          ctrlKey: !!e.data.ctrlKey,
          shiftKey: !!e.data.shiftKey,
          altKey: !!e.data.altKey,
        }, true);
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  const handleSave = async (): Promise<boolean> => {
    if (!editedEmail) return false;
    const seq = editSeqRef.current;
    setSaving(true);
    setSaveError(null);
    try {
      const res = await fetch(`/api/email-generations/${emailId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content_json: editedEmail }),
      });
      if (!res.ok) {
        failedSeqRef.current = seq;
        setSaveError("Couldn't save");
        return false;
      }
      const data = await res.json();
      setEmail(data.generation);
      savedHtmlRef.current = data.generation?.html_code ?? savedHtmlRef.current;
      failedSeqRef.current = null;
      // Edits made while this save was in flight still need saving.
      if (editSeqRef.current === seq) setIsDirty(false);
      setLastSavedAt(new Date());
      return true;
    } catch (err) {
      console.error('Save error:', err);
      failedSeqRef.current = seq;
      setSaveError("Couldn't save");
      return false;
    } finally {
      setSaving(false);
    }
  };

  // Autosave: a moment after the last edit, save quietly. A failed save waits for the next edit
  // (or the Retry in the header) instead of retrying in a loop.
  const handleSaveRef = useRef(handleSave);
  handleSaveRef.current = handleSave;
  useEffect(() => { editSeqRef.current += 1; }, [editedEmail]);
  useEffect(() => {
    if (!isDirty || saving) return;
    if (failedSeqRef.current !== null && failedSeqRef.current === editSeqRef.current) return;
    const t = setTimeout(() => { void handleSaveRef.current(); }, 1500);
    return () => clearTimeout(t);
  }, [editedEmail, isDirty, saving]);

  // Export always downloads what's saved, so save any pending edits first. With a platform picked, the
  // unsubscribe link and first-name placeholders become that platform's own merge tags, as Publish does.
  const exportHtml = async (platform?: EspSlug) => {
    if (isDirty || saving) {
      const ok = await handleSave();
      if (!ok) return;
    }
    const saved = savedHtmlRef.current ?? email?.html_code;
    if (!saved) return;
    const html = platform ? localizeMergeTags(saved, platform) : saved;
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(editedEmail?.subject || email?.subject_line || 'email').replace(/[^a-z0-9]/gi, '_')}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const leaveEditor = async () => {
    if (isDirty || saving) {
      const ok = await handleSave();
      if (!ok) { setLeaveConfirmOpen(true); return; }
    }
    router.push('/dashboard');
  };

  const handleAiEdit = async () => {
    const instruction = aiMessage.trim();
    if (!instruction || aiLoading) return;

    setAiMessage('');
    setAiLoading(true);
    setAiHistory(prev => [...prev, { role: 'user', content: instruction }]);

    try {
      const res = await fetch('/api/edit-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailGenerationId: emailId, instruction, currentContent: editedEmail }),
      });
      const data = await res.json();

      if (!res.ok) {
        if (res.status === 402) {
          setAiHistory(prev => [...prev, { role: 'ai', content: data.error || "You've used all your free AI actions this month.", isUpgradeError: true }]);
          setTrialStatus(prev => prev ? { ...prev, creditsRemaining: 0 } : prev);
          setUpgradeModalMessage(data.error || "You've used all your free AI actions this month. Upgrade to Professional for unlimited use.");
        } else {
          setAiHistory(prev => [...prev, { role: 'ai', content: `Sorry, something went wrong: ${data.error || 'Unknown error'}` }]);
        }
        return;
      }

      setEditedEmail(data.content_json);
      if (typeof data.html_code === 'string') {
        applyPreviewHtml(data.html_code);
        savedHtmlRef.current = data.html_code;
      }
      // The server already persisted this result (built from our current edits,
      // not stale DB content — see currentContent above), so there's nothing
      // left unsaved; showing "Save Changes" here would just be a no-op save.
      setIsDirty(false);
      // This request just consumed one unit from the pooled free-plan AI
      // actions allowance (shared with generation and block regeneration) —
      // reflect that immediately instead of waiting for a second attempt to 402.
      setTrialStatus(prev => prev ? { ...prev, creditsRemaining: Math.max(0, prev.creditsRemaining - 1) } : prev);
      const summary = typeof data.summary === 'string' && data.summary.trim()
        ? data.summary.trim()
        : "Done! I've updated the email.";
      setAiHistory(prev => [...prev, { role: 'ai', content: summary }]);
    } catch {
      setAiHistory(prev => [...prev, { role: 'ai', content: 'Network error. Please try again.' }]);
    } finally {
      setAiLoading(false);
      setTimeout(() => aiInputRef.current?.focus(), 50);
    }
  };

  useEffect(() => {
    if (/[?&]esp_(connected|error)=/.test(window.location.search)) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const handleSendTestEmail = async () => {
    if (!sendToEmail.trim() || !email) return;
    setSending(true);
    setSendResult(null);
    // Test sends always email out the last-saved html_code — with unsaved edits
    // sitting in editedEmail, the recipient would silently get a stale version
    // (and, for a free-plan user, that could burn one of their monthly test sends on it).
    if (isDirty) {
      const saved = await handleSave();
      if (!saved) {
        setSendResult({ success: false, message: 'Could not save your changes before sending — please try again.' });
        setSending(false);
        return;
      }
    }
    try {
      const res = await fetch('/api/send-test-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailId: email.id, toEmail: sendToEmail.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSendResult({ success: false, message: data.error || 'Failed to send', isUpgradeError: res.status === 402 });
        if (res.status === 402) {
          setTrialStatus(prev => prev ? { ...prev, testSendCreditsRemaining: 0 } : prev);
          setUpgradeModalMessage(data.error || "You've used all 3 of your free test sends this month. Upgrade to Professional for unlimited test sends.");
        }
      } else {
        setSendResult({ success: true, message: `Sent! Check your inbox at ${sendToEmail.trim()}` });
        // This request just consumed one unit from the separate test-send
        // allowance — reflect that immediately instead of waiting for a
        // second attempt to 402.
        setTrialStatus(prev => prev ? { ...prev, testSendCreditsRemaining: Math.max(0, prev.testSendCreditsRemaining - 1) } : prev);
      }
    } catch {
      setSendResult({ success: false, message: 'Network error. Please try again.' });
    } finally {
      setSending(false);
    }
  };

  // Listen for postMessages from the preview iframe (section-click + field-update)
  useEffect(() => {
    const EDITABLE_FIELDS = new Set(['heading','subheading','intro','text','eyebrow',
      'buttonText','secondaryButtonText','quote','author','authorTitle',
      'tagline','expiryText','code','imageAlt','address','copyright']);
    const handler = (e: MessageEvent) => {
      if (e.data?.type === 'section-click' && typeof e.data.index === 'number') {
        const idx = e.data.index;
        setSelectedSection(idx);
        setCollapsedSections(prev => {
          const next = new Set(prev);
          next.delete(idx);
          return next;
        });
        setTimeout(() => {
          sectionRefs.current.get(idx)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 50);
      }
      if (e.data?.type === 'element-click' && typeof e.data.sectionIndex === 'number') {
        if (typeof e.data.id === 'string') {
          setSelectedElement({
            sectionIndex: e.data.sectionIndex,
            id: e.data.id,
            kind: typeof e.data.kind === 'string' ? e.data.kind : '',
            computed: e.data.computed ?? null,
          });
        } else {
          setSelectedElement(null);
        }
      }
      if (
        e.data?.type === 'field-update' &&
        typeof e.data.sectionIndex === 'number' &&
        typeof e.data.field === 'string' &&
        typeof e.data.value === 'string' &&
        EDITABLE_FIELDS.has(e.data.field)
      ) {
        updateSection(e.data.sectionIndex, { [e.data.field as keyof EmailSection]: e.data.value });
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [updateSection]);

  // Escape closes the AI chat overlay, matching the X button / backdrop click —
  // and every other overlay/input in this file that treats Escape as cancel.
  useEffect(() => {
    if (!aiChatOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !aiLoading) setAiChatOpen(false);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [aiChatOpen, aiLoading]);

  // dnd-kit sensors
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = active.id as number;
      const newIndex = over.id as number;
      reorderSections(oldIndex, newIndex);
    }
  }, [reorderSections]);

  const emailContent = email?.content_json as GeneratedEmail | null;

  const verifyIssueCount = useMemo(() => {
    if (!editedEmail || !defaultColors) return 0;
    return runEmailChecklist(editedEmail, defaultColors, email?.html_code ?? null, htmlStats.bytes)
      .flatMap((c) => c.checks)
      .filter((c) => c.status === 'fail').length;
  }, [editedEmail, defaultColors, email?.html_code, htmlStats.bytes]);

  const isFreePlan = trialStatus !== null && trialStatus.planType !== 'pro';
  // AI edit and block regeneration draw from the same pooled monthly
  // allowance as email generation (see credits_remaining), not separate
  // one-time grants.
  const aiEditLocked = isFreePlan && trialStatus!.creditsRemaining < 1;
  const regenerateLocked = isFreePlan && trialStatus!.creditsRemaining < 1;
  const testSendLocked = isFreePlan && trialStatus!.testSendCreditsRemaining < 1;

  // Remembered canvas zoom.
  const zoomRef = useRef(zoom);
  const zoomLoadedRef = useRef(false);
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(ZOOM_KEY));
      if (ZOOM_STEPS.includes(saved)) setZoom(saved);
    } catch { /* storage unavailable: stay at 100% */ }
    zoomLoadedRef.current = true;
  }, []);
  useEffect(() => {
    zoomRef.current = zoom;
    if (!zoomLoadedRef.current) return;
    try { localStorage.setItem(ZOOM_KEY, String(zoom)); } catch { /* not critical */ }
  }, [zoom]);

  // Ctrl/Cmd+S saves from anywhere on the page, fields included, instead of the browser's "Save page".
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 's' || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      e.preventDefault();
      if (!e.repeat) void handleSaveRef.current();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Remembered panel widths, and the window width they're fitted to.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PANEL_WIDTHS_KEY) ?? 'null');
      if (saved && typeof saved.left === 'number' && typeof saved.right === 'number') {
        setPanelWidths({ left: clampPanel('left', saved.left), right: clampPanel('right', saved.right) });
      }
    } catch { /* storage unavailable: keep the defaults */ }
    panelWidthsLoadedRef.current = true;
    const onResize = () => setViewportWidth(window.innerWidth);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!panelWidthsLoadedRef.current || resizingPanel) return;
    try { localStorage.setItem(PANEL_WIDTHS_KEY, JSON.stringify(panelWidths)); } catch { /* not critical */ }
  }, [panelWidths, resizingPanel]);

  const shownPanelWidths = effectivePanelWidths(panelWidths, viewportWidth);

  /** Set one panel's width, keeping it within its limits and leaving the canvas room next to the other panel. */
  const setPanelWidth = (side: PanelSide, w: number) => {
    const other: PanelSide = side === 'left' ? 'right' : 'left';
    const room = viewportWidth - MIN_CANVAS_WIDTH - shownPanelWidths[other];
    const next = clampPanel(side, Math.min(w, Math.max(PANEL_LIMITS[side].min, room)));
    setPanelWidths(prev => (prev[side] === next && prev[other] === shownPanelWidths[other] ? prev : { ...prev, [other]: shownPanelWidths[other], [side]: next }));
  };

  const panelHandleProps = (side: PanelSide) => ({
    side,
    value: shownPanelWidths[side],
    active: resizingPanel === side,
    label: side === 'left' ? 'Resize the blocks panel' : 'Resize the settings panel',
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      panelDragRef.current = { side, startX: e.clientX, startWidth: shownPanelWidths[side] };
      setResizingPanel(side);
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = panelDragRef.current;
      if (!drag || drag.side !== side) return;
      const dx = e.clientX - drag.startX;
      setPanelWidth(side, side === 'left' ? drag.startWidth + dx : drag.startWidth - dx);
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!panelDragRef.current) return;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
      panelDragRef.current = null;
      setResizingPanel(null);
    },
    onKeyStep: (delta: number) => setPanelWidth(side, shownPanelWidths[side] + delta),
    onReset: () => setPanelWidth(side, PANEL_LIMITS[side].def),
  });

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col bg-black lg:h-dvh lg:overflow-hidden" aria-busy="true" aria-label="Loading the editor">
        <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-surface px-3">
          <div className="flex items-center gap-3">
            <Skeleton className="size-8" />
            <Skeleton className="h-5 w-48" />
          </div>
          <Skeleton className="hidden h-8 w-40 md:block" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-28" />
            <Skeleton className="h-8 w-24" />
          </div>
        </div>
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <div className="space-y-2 border-b border-white/10 bg-surface p-3 lg:w-[var(--em-left-w)] lg:border-b-0 lg:border-r" style={{ '--em-left-w': `${shownPanelWidths.left}px` } as React.CSSProperties}>
            <Skeleton className="mb-3 h-8 w-full" />
            {Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
          </div>
          <div className="flex-1 bg-surface-raised p-8">
            <Skeleton className="mx-auto h-[600px] w-full max-w-[720px] rounded-xl" />
          </div>
          <div className="hidden space-y-3 border-l border-white/10 bg-surface p-4 lg:block lg:w-[var(--em-right-w)]" style={{ '--em-right-w': `${shownPanelWidths.right}px` } as React.CSSProperties}>
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !email || !emailContent) {
    const isFailed = email?.status === 'failed';
    // Only reachable if a prior generate-email request crashed/timed out mid-flight —
    // generation completes synchronously within one request, so a lingering
    // 'generating' row means it never finished and never will on its own.
    const isStuckGenerating = email?.status === 'generating';

    const handleDeleteAndGoBack = async () => {
      if (!email) return;
      setDeletingThisEmail(true);
      try {
        await fetch(`/api/email-generations/${email.id}`, { method: 'DELETE' });
      } catch (err) {
        console.error('Error deleting email:', err);
      } finally {
        router.push('/dashboard');
      }
    };

    const title = isFailed ? 'Generation failed' : isStuckGenerating ? 'Generation interrupted' : 'Error';
    const message = isFailed
      ? (email?.error_message || 'This email failed to generate.')
      : isStuckGenerating
      ? "This email got interrupted while generating and never finished. Try generating a new one."
      : (error || 'Email not found');

    return (
      <div className="min-h-screen bg-black flex items-center justify-center p-4">
        <div className="max-w-md w-full p-8 rounded-xl border border-red-500/30 bg-red-500/10 text-center">
          <h2 className="text-xl font-bold text-red-400 mb-2">{title}</h2>
          <p className="text-red-300 mb-6">{message}</p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            {(isFailed || isStuckGenerating) && email && (
              <Button
                variant="outline"
                className="text-destructive hover:text-destructive"
                onClick={handleDeleteAndGoBack}
                disabled={deletingThisEmail}
              >
                {deletingThisEmail ? 'Deleting…' : 'Delete this email'}
              </Button>
            )}
            <Button
              variant="ink"
              onClick={() => router.push('/dashboard')}
            >
              Back to Dashboard
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <LayoutLockedContext.Provider value={locked}>
    <div
      className={`flex min-h-screen flex-col bg-black text-white lg:h-dvh lg:overflow-hidden ${resizingPanel ? 'cursor-col-resize select-none' : ''}`}
      style={{ '--em-left-w': `${shownPanelWidths.left}px`, '--em-right-w': `${shownPanelWidths.right}px` } as React.CSSProperties}
    >
      {/* Top bar: back, name and save state | desktop or mobile | undo, redo, AI, more and the one main action.
          Edits save themselves, so there is no Save button. */}
      <header className="relative z-40 flex h-14 shrink-0 items-center gap-2 border-b border-white/10 bg-surface px-2 sm:px-3">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <Button variant="ghost" size="icon-sm" onClick={() => { void leaveEditor(); }} title="Back to dashboard" aria-label="Back to dashboard" className="group shrink-0">
            <ArrowLeftIcon className="transition-transform group-hover:-translate-x-0.5" />
          </Button>
          <div className="h-5 w-px shrink-0 bg-white/10" aria-hidden />
          <button
            type="button"
            onClick={openEmailSettings}
            className="group/subject flex min-w-0 items-center gap-1.5 rounded-md px-2 py-1 text-left transition-colors hover:bg-white/5 cursor-pointer"
            title="Edit the subject line, preview text and fonts"
          >
            <span className="block max-w-[150px] truncate text-sm font-semibold text-white sm:max-w-[260px]">
              {editedEmail?.subject || emailContent?.subject || 'Untitled email'}
            </span>
            <PencilIcon className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/subject:opacity-100 group-focus-visible/subject:opacity-100" />
          </button>
          <span
            className="hidden shrink-0 items-center gap-1.5 text-xs text-muted-foreground sm:inline-flex"
            aria-live="polite"
            title={lastSavedAt ? `Last saved at ${lastSavedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : undefined}
          >
            <span
              className={`size-1.5 rounded-full transition-colors ${
                saveError ? 'bg-destructive' : saving || isDirty ? 'bg-primary-bright animate-pulse' : 'bg-brand-lime-bright'
              }`}
              aria-hidden
            />
            {saveError ? (
              <button type="button" onClick={() => { void handleSave(); }} className="text-destructive hover:underline cursor-pointer">
                Couldn&apos;t save. Retry
              </button>
            ) : saving ? 'Saving…' : isDirty ? 'Editing…' : 'Saved'}
          </span>
        </div>

        {/* Device toggle */}
        <Tabs
          value={previewMode}
          onValueChange={(v) => {
            // The other view mounts a fresh iframe: start it from the latest render.
            setFrameDoc(prev => latestHtmlRef.current ?? prev);
            setPreviewMode(v as 'desktop' | 'mobile');
          }}
          className="hidden md:flex"
        >
          <TabsList className="h-8">
            <TabsTrigger value="desktop" className="px-2.5 text-xs" title="Desktop preview">
              <MonitorIcon />
              Desktop
            </TabsTrigger>
            <TabsTrigger value="mobile" className="px-2.5 text-xs" title="Mobile preview">
              <SmartphoneIcon />
              Mobile
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex flex-1 items-center justify-end gap-1">
          {locked && (
            <Button
              variant="outline"
              size="sm"
              onClick={toggleLayoutLock}
              title="The layout is locked: text, links, photos and colours can still change. Click to unlock it."
              className="border-primary/40 text-primary hover:text-primary"
            >
              <LockIcon />
              <span className="hidden sm:inline">Layout locked</span>
            </Button>
          )}
          <div className="flex items-center gap-px rounded-lg border border-white/10 bg-white/[0.03] p-0.5" role="group" aria-label="History">
            <Button variant="ghost" size="icon-xs" onClick={undo} disabled={historyState.index <= 0} title="Undo (Ctrl+Z)" aria-label="Undo" className="text-muted-foreground hover:text-foreground">
              <Undo2Icon />
            </Button>
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={redo}
              disabled={historyState.index >= historyState.stack.length - 1}
              title="Redo (Ctrl+Shift+Z)"
              aria-label="Redo"
              className="text-muted-foreground hover:text-foreground"
            >
              <Redo2Icon />
            </Button>
          </div>
          <div className="mx-1 hidden h-5 w-px bg-white/10 sm:block" aria-hidden />
          <Button
            variant="outline"
            size="sm"
            onClick={() => { setShowVerifyModal(false); setShowSendModal(false); setShowPublishModal(false); setSendResult(null); setAiChatOpen(true); }}
            title="Edit the whole email with AI"
          >
            <SparklesIcon className="text-primary" />
            <span className="hidden sm:inline">Edit with AI</span>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="More actions" title="More actions" className="relative">
                <EllipsisIcon />
                {verifyIssueCount > 0 && (
                  <span className="absolute top-1 right-1 size-2 rounded-full bg-destructive" aria-hidden />
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-56">
              <DropdownMenuItem
                disabled={!editedEmail}
                onSelect={() => { if (aiLoading) return; setAiChatOpen(false); setShowSendModal(false); setShowPublishModal(false); setSendResult(null); setShowVerifyModal(true); }}
              >
                <CircleCheckIcon />
                Check before sending
                {verifyIssueCount > 0 && (
                  <span className="ml-auto text-xs font-medium text-destructive">{verifyIssueCount} to fix</span>
                )}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!email.html_code}
                title={testSendLocked ? "You've used all 3 of your free test sends this month. Upgrade to Professional for unlimited use." : undefined}
                onSelect={() => {
                  if (aiLoading) return;
                  setAiChatOpen(false);
                  setShowVerifyModal(false);
                  setShowPublishModal(false);
                  setSendResult(null);
                  setSendToEmail('');
                  setShowSendModal(true);
                }}
              >
                <SendIcon />
                Send a test email
              </DropdownMenuItem>
              {esp.available && (
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger disabled={!email.html_code}>
                    <DownloadIcon />
                    Export HTML
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Unsubscribe link set up for</DropdownMenuLabel>
                    {(Object.keys(ESP_META) as EspSlug[]).map(slug => (
                      <DropdownMenuItem key={slug} onSelect={() => { void exportHtml(slug); }}>{ESP_META[slug].name}</DropdownMenuItem>
                    ))}
                    <DropdownMenuItem onSelect={() => { void exportHtml(); }}>
                      Another tool
                      <span className="ml-auto pl-3 text-xs text-muted-foreground">{'{{unsubscribe_url}}'}</span>
                    </DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              )}
              <DropdownMenuItem disabled={!editedEmail} onSelect={toggleLayoutLock}>
                {locked ? <LockOpenIcon /> : <LockIcon />}
                {locked ? 'Unlock layout' : 'Lock layout'}
                {!locked && <span className="ml-auto text-xs text-muted-foreground">text, photos, colours only</span>}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setShortcutsOpen(true)}>
                <KeyboardIcon />
                Keyboard shortcuts
                <span className="ml-auto text-xs text-muted-foreground">?</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {esp.available ? (
            <Button
              size="sm"
              onClick={() => {
                if (aiLoading) return;
                setAiChatOpen(false);
                setShowVerifyModal(false);
                setShowSendModal(false);
                setSendResult(null);
                setShowPublishModal(true);
              }}
              disabled={!email.html_code}
              title="Push this email into Mailchimp, Klaviyo, Brevo or MailerLite"
            >
              <UploadIcon />
              Publish
            </Button>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" disabled={!email.html_code}>
                  <DownloadIcon />
                  <span className="hidden sm:inline">Export HTML</span>
                  <span className="sm:hidden">Export</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Unsubscribe link set up for</DropdownMenuLabel>
                    {(Object.keys(ESP_META) as EspSlug[]).map(slug => (
                      <DropdownMenuItem key={slug} onSelect={() => { void exportHtml(slug); }}>{ESP_META[slug].name}</DropdownMenuItem>
                    ))}
                    <DropdownMenuItem onSelect={() => { void exportHtml(); }}>
                      Another tool
                      <span className="ml-auto pl-3 text-xs text-muted-foreground">{'{{unsubscribe_url}}'}</span>
                    </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* LEFT: layers (the email's blocks, in order) and the block palette */}
        <aside className={`relative flex shrink-0 flex-col border-b border-white/10 bg-surface max-lg:max-h-[45vh] lg:w-[var(--em-left-w)] lg:border-b-0 lg:border-r ${resizingPanel ? '' : 'lg:transition-[width] lg:duration-200'}`}>
          <PanelResizeHandle {...panelHandleProps('left')} />
          <div className="border-b border-white/10 p-2">
            <Tabs value={leftTab} onValueChange={(v) => setLeftTab(v as 'layers' | 'add')}>
              <TabsList className="grid h-8 w-full grid-cols-2">
                <TabsTrigger value="layers" className="text-xs">
                  <LayersIcon />
                  Layers
                  {editedEmail && <span className="text-[10px] font-normal text-muted-foreground">{editedEmail.sections.length}</span>}
                </TabsTrigger>
                <TabsTrigger value="add" className="text-xs" disabled={locked} title={locked ? 'The layout is locked. Unlock it to add blocks.' : undefined}>
                  <PlusIcon />
                  Add block
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {editedEmail && (leftTab === 'layers' || locked) && (
              editedEmail.sections.length === 0 ? (
                <div className="mx-1 mt-2 rounded-lg border border-dashed border-white/15 px-4 py-8 text-center animate-in fade-in-0 duration-200">
                  <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-full bg-primary-bright/10 text-primary">
                    <LayersIcon className="size-5" />
                  </div>
                  <p className="text-sm font-medium text-white">No blocks yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">Add a hero, some text or a button to start your email.</p>
                  <Button size="sm" className="mt-4" onClick={() => setLeftTab('add')}>
                    <PlusIcon />
                    Add a block
                  </Button>
                </div>
              ) : (
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                  <SortableContext items={editedEmail.sections.map((_, i) => i)} strategy={verticalListSortingStrategy}>
                    <div className="space-y-0.5" aria-label="Blocks in this email">
                      {editedEmail.sections.map((section, index) => {
                        const isSelected = selectedSection === index;
                        const blockMeta = BLOCK_TYPES.find(b => b.type === section.type);
                        const preview = section.heading || section.quote || section.text || '';
                        return (
                          <SortableSectionItem key={index} id={index}>
                            {(dragHandleProps) => (
                              <div
                                ref={el => { if (el) sectionRefs.current.set(index, el); else sectionRefs.current.delete(index); }}
                                role="button"
                                tabIndex={0}
                                aria-pressed={isSelected}
                                onClick={() => selectBlock(index)}
                                onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); selectBlock(index); } }}
                                className={`group relative flex items-center gap-1.5 rounded-md py-1.5 pl-0.5 pr-1 text-left transition-colors cursor-pointer select-none outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                                  isSelected ? 'bg-primary-bright/10' : 'hover:bg-white/5'
                                }`}
                              >
                                {isSelected && <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-primary" aria-hidden />}
                                {locked ? <span className="w-4 shrink-0" aria-hidden /> : <span
                                  {...dragHandleProps}
                                  onClick={e => e.stopPropagation()}
                                  title="Drag to reorder"
                                  aria-label={`Drag ${blockMeta?.label ?? section.type} block`}
                                  className="flex h-7 w-4 shrink-0 cursor-grab touch-none items-center justify-center rounded text-white/30 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 active:cursor-grabbing"
                                >
                                  <GripVerticalIcon className="size-3.5" />
                                </span>}
                                <span className={`flex size-6 shrink-0 items-center justify-center rounded transition-colors ${isSelected ? 'bg-primary-bright/15 text-primary' : 'bg-white/[0.06] text-white/55'}`}>
                                  <svg className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d={blockMeta?.icon ?? 'M4 6h16M4 12h16M4 18h16'} />
                                  </svg>
                                </span>
                                <span className="min-w-0 flex-1 pl-0.5">
                                  <span className={`block truncate text-[13px] font-medium leading-tight ${isSelected ? 'text-primary' : 'text-white/85'}`}>
                                    {blockMeta?.label ?? section.type}
                                  </span>
                                  {preview && <span className="block truncate text-[11px] leading-tight text-muted-foreground">{preview}</span>}
                                </span>
                                {section.sectionPrompt && !isSelected && (
                                  <SparklesIcon className="size-3 shrink-0 text-primary group-hover:hidden" aria-label="Has AI instructions" />
                                )}
                                {!locked && <span className="hidden shrink-0 items-center group-hover:flex group-focus-within:flex" onClick={e => e.stopPropagation()}>
                                  <button
                                    type="button"
                                    onClick={() => duplicateSection(index)}
                                    className="flex size-6 items-center justify-center rounded text-white/45 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
                                    title="Duplicate (Ctrl+D)"
                                    aria-label="Duplicate block"
                                  >
                                    <CopyIcon className="size-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => deleteSectionWithUndo(index)}
                                    className="flex size-6 items-center justify-center rounded text-white/45 transition-colors hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                                    title="Delete (Del)"
                                    aria-label="Delete block"
                                  >
                                    <Trash2Icon className="size-3.5" />
                                  </button>
                                </span>}
                              </div>
                            )}
                          </SortableSectionItem>
                        );
                      })}
                    </div>
                  </SortableContext>
                </DndContext>
              )
            )}

            {leftTab === 'add' && !locked && (
              <div className="animate-in fade-in-0 duration-200">
                <p className="px-1 pb-2 text-[11px] text-muted-foreground">
                  {selectedSection !== null && editedEmail?.sections[selectedSection]
                    ? `Click to add below block ${selectedSection + 1}, or drag onto the email`
                    : 'Click to add at the end, or drag onto the email'}
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {BLOCK_TYPES.filter(b => b.type !== 'poll' || POLL_BLOCK_ENABLED).map(({ type, label, description, icon }) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => addSection(type)}
                      draggable={!!editedEmail}
                      onDragStart={e => startCanvasDrag(e, { kind: 'new', type }, label)}
                      onDragEnd={endCanvasDrag}
                      disabled={!editedEmail}
                      title={`${description}. Click to add, or drag it onto the email.`}
                      className="group flex flex-col items-center gap-1.5 rounded-lg border border-white/10 bg-surface px-2 py-3 text-center transition-all hover:-translate-y-px hover:border-primary-bright/50 hover:shadow-sm active:translate-y-0 cursor-grab active:cursor-grabbing disabled:pointer-events-none disabled:opacity-50"
                    >
                      <span className="flex size-8 items-center justify-center rounded-md bg-white/[0.05] text-white/55 transition-colors group-hover:bg-primary-bright/10 group-hover:text-primary">
                        <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={icon} />
                        </svg>
                      </span>
                      <span className="text-xs font-medium leading-tight text-white/85">{label}</span>
                    </button>
                  ))}
                </div>

                {/* Saved blocks: the user's own reusable blocks */}
                <div className="mt-4 border-t border-white/10 pt-3">
                  <p className="px-1 pb-2 text-xs font-medium text-white/65">Saved blocks</p>
                  {savedBlocks.length > 0 ? (
                    <div className="space-y-1">
                      {savedBlocks.map(saved => {
                        const sm = BLOCK_TYPES.find(b => b.type === saved.block?.type);
                        return (
                          <div key={saved.id} className="group/saved relative">
                            <button
                              type="button"
                              onClick={() => insertSavedBlock(saved)}
                              draggable={!!editedEmail}
                              onDragStart={e => startCanvasDrag(e, { kind: 'saved', saved }, saved.name)}
                              onDragEnd={endCanvasDrag}
                              disabled={!editedEmail}
                              title={`Add \u201c${saved.name}\u201d`}
                              className="flex w-full items-center gap-2.5 rounded-md border border-transparent px-2 py-1.5 pr-8 text-left transition-colors hover:border-white/10 hover:bg-white/[0.04] cursor-pointer disabled:opacity-50"
                            >
                              <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary-bright/10 text-primary">
                                <svg className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d={sm?.icon ?? 'M4 6h16M4 12h16M4 18h16'} />
                                </svg>
                              </span>
                              <span className="min-w-0">
                                <span className="block truncate text-[13px] font-medium text-white/90">{saved.name}</span>
                                <span className="block truncate text-[11px] text-muted-foreground">{sm?.label ?? 'Block'}</span>
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setBlockToForget(saved)}
                              aria-label={`Delete saved block ${saved.name}`}
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-white/40 opacity-0 transition-opacity hover:text-destructive group-hover/saved:opacity-100 focus-visible:opacity-100 cursor-pointer"
                            >
                              <XIcon className="size-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="px-1 text-[11px] leading-relaxed text-muted-foreground">
                      {savedBlocksAvailable === false
                        ? 'Saved blocks need a one-time database update before they can be used.'
                        : 'Select a block and press the bookmark button to save it here, like a footer or product row you reuse.'}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-white/10 p-2">
            <button
              type="button"
              onClick={openEmailSettings}
              disabled={!editedEmail}
              className={`flex w-full items-center gap-2 rounded-md px-2 py-2 text-[13px] font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                selectedSection === null ? 'bg-primary-bright/10 text-primary' : 'text-white/70 hover:bg-white/5 hover:text-white'
              }`}
            >
              <SlidersHorizontalIcon className="size-4" />
              Email settings
            </button>
          </div>

            {/* Send Test Email Modal */}
            <Dialog
              open={showSendModal}
              onOpenChange={(open) => { if (!open && !sending) { setShowSendModal(false); setSendResult(null); } }}
            >
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Send Test Email</DialogTitle>
                  <DialogDescription>Send a preview of this email to any inbox to see how it looks.</DialogDescription>
                </DialogHeader>

            {/* Result Banner */}
            {sendResult && (
              <div className={`mb-4 px-4 py-3 rounded-lg text-sm font-medium ${sendResult.success ? 'bg-brand-mint-bright/10 border border-brand-mint-bright/30 text-brand-mint' : 'bg-red-500/10 border border-red-500/30 text-red-400'}`}>
                {sendResult.message}
                {sendResult.isUpgradeError && (
                  <>
                    {' '}
                    <Link href="/#pricing" className="underline font-semibold text-red-300 hover:text-white transition-colors">
                      Upgrade to Professional →
                    </Link>
                  </>
                )}
              </div>
            )}

                <div className="grid gap-2">
                  <Label htmlFor="send-test-email">Recipient email address</Label>
                  <Input
                    id="send-test-email"
                    type="email"
                    value={sendToEmail}
                    onChange={(e) => setSendToEmail(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !sending) handleSendTestEmail(); }}
                    placeholder="you@example.com"
                    disabled={sending}
                  />
                </div>

                <DialogFooter>
                  <Button
                    variant="outline"
                    onClick={() => { setShowSendModal(false); setSendResult(null); }}
                    disabled={sending}
                  >
                    Cancel
                  </Button>
                  <Button onClick={handleSendTestEmail} disabled={sending || !sendToEmail.trim()}>
                    {sending ? (
                      <>
                        <svg className="animate-spin" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                        Sending...
                      </>
                    ) : (
                      'Send Email'
                    )}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            {/* Publish to email tool (ESP) Modal */}
            {showPublishModal && esp.available && (
              <div className="fixed inset-0 z-50">
              <PublishToEspModal
                emailId={email.id}
                connections={esp.connections}
                mailchimpEnabled={esp.mailchimpEnabled}
                refreshConnections={esp.refresh}
                ensureSaved={async () => (isDirty ? handleSave() : true)}
                onClose={() => setShowPublishModal(false)}
              />
              </div>
            )}

            {/* Verify Email Modal */}
            {showVerifyModal && editedEmail && defaultColors && (
              <EmailVerifyModal
                email={editedEmail}
                colors={defaultColors}
                htmlCode={email?.html_code ?? null}
                liveBytes={htmlStats.bytes}
                onClose={() => setShowVerifyModal(false)}
              />
            )}

            {upgradeModalMessage && (
              <UpgradeModal message={upgradeModalMessage} onClose={() => setUpgradeModalMessage(null)} />
            )}

        </aside>

        {/* CENTRE: the canvas. Click empty space to deselect. */}
        <section
          ref={canvasRef}
          data-canvas-bg
          onClick={e => { if ((e.target as HTMLElement).closest('[data-canvas-bg]') === e.target) clearSelection(); }}
          className={`relative min-h-[70vh] min-w-0 flex-1 overflow-y-auto bg-surface-raised px-4 py-6 sm:px-8 sm:py-8 lg:min-h-0 ${resizingPanel ? 'pointer-events-none' : ''}`}
          style={{ backgroundImage: 'radial-gradient(circle, color-mix(in oklab, var(--color-white) 13%, transparent) 1px, transparent 1px)', backgroundSize: '18px 18px' }}
        >
          {/* Device toggle for small screens (the top bar has it from md up) */}
          <div data-canvas-bg className="mb-4 flex justify-center md:hidden">
            <Tabs
              value={previewMode}
              onValueChange={(v) => { setFrameDoc(prev => latestHtmlRef.current ?? prev); setPreviewMode(v as 'desktop' | 'mobile'); }}
            >
              <TabsList className="h-8">
                <TabsTrigger value="desktop" className="px-2.5 text-xs"><MonitorIcon />Desktop</TabsTrigger>
                <TabsTrigger value="mobile" className="px-2.5 text-xs"><SmartphoneIcon />Mobile</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          {/* Inbox preview switch: Design shows the email as built; the others approximate how inboxes change it. */}
          <div data-canvas-bg className="mx-auto mb-4 flex max-w-[720px] flex-col gap-2">
            <div data-canvas-bg className="flex flex-wrap items-center justify-center gap-2 sm:justify-between">
              <Tabs value={inboxSim} onValueChange={(v) => changeInboxSim(v as InboxSim)}>
                <TabsList className="h-8" aria-label="Preview as">
                  {INBOX_SIMS.map(sim => (
                    <TabsTrigger key={sim.value} value={sim.value} className="px-2.5 text-xs">{sim.label}</TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
              <div className="flex items-center gap-2">
                {previewMode === 'desktop' && (
                  <div className="flex h-8 items-center gap-px rounded-lg border border-white/10 bg-surface p-0.5 text-xs text-white/70 shadow-xs" role="group" aria-label="Zoom">
                    <Button variant="ghost" size="icon-xs" onClick={() => setZoom(z => stepZoom(z, -1))} disabled={zoom <= ZOOM_STEPS[0]}
                      className="text-muted-foreground hover:text-foreground" aria-label="Zoom out" title="Zoom out (Ctrl/⌘ −)"><MinusIcon /></Button>
                    <button type="button" onClick={() => setZoom(1)}
                      className="h-7 min-w-[3.25rem] rounded-md px-1.5 tabular-nums transition-colors hover:bg-accent hover:text-foreground cursor-pointer" title="Zoom to 100% (Ctrl/⌘ 0)">
                      {Math.round(zoom * 100)}%
                    </button>
                    <Button variant="ghost" size="icon-xs" onClick={() => setZoom(z => stepZoom(z, 1))} disabled={zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
                      className="text-muted-foreground hover:text-foreground" aria-label="Zoom in" title="Zoom in (Ctrl/⌘ +)"><PlusIcon /></Button>
                  </div>
                )}
                <GmailSizeMeter bytes={htmlStats.bytes} onShowClip={() => changeInboxSim('gmail')} />
              </div>
            </div>
            {inboxSim !== 'design' && (
              <p data-canvas-bg className="rounded-lg border border-white/10 bg-surface/90 px-3 py-2 text-xs leading-relaxed text-white/65 animate-in fade-in-0 slide-in-from-top-1 duration-200">
                <span className="font-medium text-white">Simulated preview.</span>{' '}
                {INBOX_SIMS.find(sim => sim.value === inboxSim)?.note}
              </p>
            )}
          </div>

          {editedEmail && editedEmail.sections.length === 0 && (
            <div
              data-canvas-bg
              onDragOver={e => { if (!dragPayloadRef.current) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
              onDrop={e => { e.preventDefault(); dropBlockAt(0); }}
              className={`mx-auto mb-6 max-w-[720px] rounded-xl border border-dashed px-6 py-10 text-center transition-colors animate-in fade-in-0 duration-300 ${canvasDrag ? 'border-primary bg-primary/[0.06]' : 'border-white/20 bg-surface/80'}`}
            >
              <p className="text-sm font-semibold text-white">{canvasDrag ? 'Drop it here to start your email' : 'This email is empty'}</p>
              <p className="mt-1 text-xs text-muted-foreground">Pick a block on the left, or drag one here, or ask AI to write the email for you.</p>
              <div className="mt-4 flex justify-center gap-2">
                <Button size="sm" onClick={() => setLeftTab('add')}><PlusIcon />Add a block</Button>
                <Button size="sm" variant="outline" onClick={() => setAiChatOpen(true)}><SparklesIcon className="text-primary" />Edit with AI</Button>
              </div>
            </div>
          )}

              <div data-canvas-bg className={`mx-auto transition-all duration-300 ${
                previewMode === 'mobile' ? 'max-w-[375px]' : 'max-w-full'
              }`}>
                {email.html_code ? (
                  previewMode === 'desktop' ? (
                    // Desktop: the email at its real width on a plain canvas, under an inbox header.
                    <div data-canvas-bg className="relative">
                      {previewing && (
                        <div className="absolute inset-x-0 top-0 h-0.5 bg-primary/70 animate-pulse" role="progressbar" aria-label="Updating preview" />
                      )}
                      <div className="mx-auto max-w-[720px] overflow-hidden rounded-xl border border-white/10 bg-surface shadow-lg" style={zoom !== 1 ? { zoom } : undefined}>
                        <button
                          type="button"
                          onClick={openEmailSettings}
                          className="flex w-full items-start gap-3 border-b border-white/10 px-5 py-4 text-left transition-colors hover:bg-white/[0.03] cursor-pointer"
                          title="Edit the subject line and preview text"
                        >
                          <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-semibold text-white/80">
                            {(senderName || 'Y').trim().charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-3">
                              <span className="truncate text-sm font-semibold text-white">{senderName || 'Your brand'}</span>
                              <span className="shrink-0 text-xs text-muted-foreground">Now</span>
                            </div>
                            <p className="truncate text-sm text-white">{editedEmail?.subject || 'No subject line yet'}</p>
                            <p className="truncate text-xs text-muted-foreground">{editedEmail?.previewText || 'No preview text yet'}</p>
                          </div>
                        </button>
                        <div className="relative">
                          <iframe
                            ref={iframeRef}
                            srcDoc={frameDoc ?? email.html_code}
                            title="Email Preview"
                            className="w-full border-0 block"
                            style={{ height: '700px' }}
                            sandbox="allow-same-origin allow-scripts"
                            onLoad={handleIframeLoad}
                          />
                          {renderDropLayer()}
                          {selRect && editedEmail?.sections[selRect.index] && (() => {
                            const i = selRect.index;
                            const section = editedEmail.sections[i];
                            const label = BLOCK_TYPES.find(b => b.type === section.type)?.label ?? section.type;
                            const canRewrite = !NO_AI_REWRITE.includes(section.type);
                            // Beside the block when there's room, otherwise just inside its right edge.
                            const barWidth = 28;
                            const right = selRect.left + selRect.width;
                            const barLeft = right + 6 + barWidth <= selRect.frameWidth ? right + 6 : Math.max(0, right - barWidth - 6);
                            return (
                              <>
                                <div
                                  className="pointer-events-none absolute z-10 rounded-[5px] bg-primary px-1.5 py-px text-[10px] font-medium leading-4 tracking-tight text-on-primary shadow-sm transition-[top,left] duration-150 ease-out"
                                  style={{ top: Math.max(0, selRect.top - 20), left: Math.max(0, selRect.left) }}
                                >
                                  {label}
                                </div>
                                {(!locked || canRewrite) && <div
                                  className="absolute z-10 flex flex-col gap-px rounded-md border border-border bg-popover/95 p-0.5 shadow-md shadow-black/[0.06] backdrop-blur-sm transition-[top,left] duration-150 ease-out animate-in fade-in-0 zoom-in-95 [&_button:not(.text-destructive)]:text-muted-foreground [&_button:not(.text-destructive):hover]:text-foreground"
                                  style={{ top: Math.max(0, selRect.top), left: barLeft }}
                                  role="toolbar"
                                  aria-label={`${label} block`}
                                >
                                  {!locked && editedEmail.sections.length > 1 && (
                                    <Button
                                      variant="ghost"
                                      size="icon-2xs"
                                      title="Drag to move"
                                      aria-label="Drag to move block (or use Move up and Move down)"
                                      draggable
                                      onDragStart={e => startCanvasDrag(e, { kind: 'move', from: i }, label)}
                                      onDragEnd={endCanvasDrag}
                                      className="cursor-grab active:cursor-grabbing"
                                    >
                                      <GripVerticalIcon />
                                    </Button>
                                  )}
                                  {!locked && <>
                                  <Button variant="ghost" size="icon-2xs" title="Move up" aria-label="Move block up" disabled={i === 0} onClick={() => reorderSections(i, i - 1)}>
                                    <ArrowUpIcon />
                                  </Button>
                                  <Button variant="ghost" size="icon-2xs" title="Move down" aria-label="Move block down" disabled={i >= editedEmail.sections.length - 1} onClick={() => reorderSections(i, i + 1)}>
                                    <ArrowDownIcon />
                                  </Button>
                                  <Button variant="ghost" size="icon-2xs" title="Duplicate (Ctrl+D)" aria-label="Duplicate block" onClick={() => duplicateSection(i)}>
                                    <CopyIcon />
                                  </Button>
                                  </>}
                                  {canRewrite && (
                                    <Button
                                      variant="ghost"
                                      size="icon-2xs"
                                      title="Rewrite with AI"
                                      aria-label="Rewrite block with AI"
                                      onClick={() => {
                                        setSelectedSection(i);
                                        setAiOpenSection(i);
                                      }}
                                    >
                                      <SparklesIcon />
                                    </Button>
                                  )}
                                  {!locked && <>
                                  <div className="mx-1 h-px bg-border" aria-hidden />
                                  <Button
                                    variant="ghost"
                                    size="icon-2xs"
                                    title="Delete"
                                    aria-label="Delete block"
                                    className="text-destructive hover:text-destructive"
                                    onClick={() => { setSelectedSection(null); deleteSectionWithUndo(i); }}
                                  >
                                    <Trash2Icon />
                                  </Button>
                                  </>}
                                </div>}
                              </>
                            );
                          })()}
                        </div>
                      </div>
                    </div>
                  ) : (
                    // Mobile: iPhone 15 Pro frame
                    <div data-theme="dark" className="mx-auto select-none" style={{ width: '390px' }}>
                      {/* Outer shell */}
                      <div className="relative rounded-[3rem] bg-gradient-to-b from-[#2a2a2a] to-[#1a1a1a] shadow-[0_0_0_1px_rgba(255,255,255,0.08),0_30px_80px_rgba(0,0,0,0.8),inset_0_0_0_1px_rgba(255,255,255,0.05)]" style={{ padding: '14px' }}>

                        {/* Side buttons — volume up */}
                        <div className="absolute rounded-l-sm bg-[#2e2e2e]" style={{ left: '-3px', top: '108px', width: '3px', height: '32px' }} />
                        {/* Side buttons — volume down */}
                        <div className="absolute rounded-l-sm bg-[#2e2e2e]" style={{ left: '-3px', top: '152px', width: '3px', height: '32px' }} />
                        {/* Side buttons — action button */}
                        <div className="absolute rounded-l-sm bg-[#2e2e2e]" style={{ left: '-3px', top: '72px', width: '3px', height: '24px' }} />
                        {/* Side buttons — power/lock */}
                        <div className="absolute rounded-r-sm bg-[#2e2e2e]" style={{ right: '-3px', top: '120px', width: '3px', height: '56px' }} />

                        {/* Inner screen bezel */}
                        <div className="rounded-[2.4rem] overflow-hidden bg-black relative" style={{ height: '814px' }}>

                          {/* Status bar */}
                          <div className="flex items-center justify-between bg-black px-6 pt-3 pb-1" style={{ height: '50px' }}>
                            <span className="text-white text-xs font-semibold" style={{ fontSize: '13px' }}>9:41</span>
                            {/* Dynamic Island */}
                            <div className="absolute left-1/2 -translate-x-1/2 top-3 bg-black rounded-full z-10 flex items-center justify-center gap-2" style={{ width: '120px', height: '34px', boxShadow: '0 0 0 1px rgba(255,255,255,0.08)' }}>
                              {/* Camera dot */}
                              <div className="rounded-full bg-[#1c1c1e]" style={{ width: '11px', height: '11px' }} />
                              {/* FaceID sensors */}
                              <div className="rounded-full bg-[#2a2a2c]" style={{ width: '8px', height: '8px' }} />
                            </div>
                            {/* Status icons */}
                            <div className="flex items-center gap-1.5">
                              {/* Signal */}
                              <svg width="17" height="12" viewBox="0 0 17 12" fill="white">
                                <rect x="0" y="7" width="3" height="5" rx="0.5" opacity="0.4"/>
                                <rect x="4.5" y="5" width="3" height="7" rx="0.5" opacity="0.6"/>
                                <rect x="9" y="2.5" width="3" height="9.5" rx="0.5" opacity="0.8"/>
                                <rect x="13.5" y="0" width="3" height="12" rx="0.5"/>
                              </svg>
                              {/* WiFi */}
                              <svg width="16" height="12" viewBox="0 0 16 12" fill="white">
                                <path d="M8 9.5a1.5 1.5 0 110 3 1.5 1.5 0 010-3z"/>
                                <path d="M3.5 6.5a6.5 6.5 0 019 0" stroke="white" strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.6"/>
                                <path d="M1 4A9.8 9.8 0 0115 4" stroke="white" strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.3"/>
                              </svg>
                              {/* Battery */}
                              <div className="flex items-center gap-0.5">
                                <div className="rounded-sm border border-white/70 relative flex items-center" style={{ width: '24px', height: '12px', padding: '2px' }}>
                                  <div className="bg-white rounded-sm h-full" style={{ width: '70%' }} />
                                </div>
                                <div className="rounded-r-sm bg-white/50" style={{ width: '2px', height: '5px' }} />
                              </div>
                            </div>
                          </div>

                          {/* Scrollable email content */}
                          <div className="relative overflow-hidden" style={{ height: '764px' }}>
                            <iframe
                              ref={iframeRef}
                              srcDoc={frameDoc ?? email.html_code}
                              title="Email Preview"
                              className="w-full border-0 block"
                              style={{ height: '764px' }}
                              sandbox="allow-same-origin allow-scripts"
                              onLoad={handleIframeLoad}
                            />
                            {renderDropLayer()}
                          </div>

                          {/* Home indicator */}
                          <div className="absolute bottom-2 left-0 right-0 flex justify-center">
                            <div className="rounded-full bg-white/40" style={{ width: '120px', height: '4px' }} />
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                ) : (
                  // Fallback: manual render from JSON
                  <div className="bg-white rounded-lg overflow-hidden shadow-2xl border-4 border-black">
                    <div className="p-8 space-y-6">
                      <div className="text-xs text-gray-500 border-b border-gray-200 pb-4">
                        <div className="font-bold text-gray-900 mb-1">{emailContent.subject}</div>
                        <div>{emailContent.previewText}</div>
                      </div>
                      {emailContent.sections.map((section, index) => (
                        <div key={index} className="space-y-3">
                          {section.type === 'hero' && (
                            <div className="text-center">
                              {section.imageUrl && <img src={section.imageUrl} alt={section.imageAlt} className="w-full mb-4 rounded" />}
                              {section.heading && <h1 className="text-3xl font-black text-gray-900 mb-2">{section.heading}</h1>}
                              {section.subheading && <p className="text-lg text-gray-600">{section.subheading}</p>}
                            </div>
                          )}
                          {section.type === 'content' && (
                            <div>
                              {section.heading && <h2 className="text-2xl font-black text-gray-900 mb-2">{section.heading}</h2>}
                              {section.text && <p className="text-gray-700 leading-relaxed">{section.text}</p>}
                            </div>
                          )}
                          {section.type === 'cta' && (
                            <div className="text-center py-6">
                              {section.heading && <h3 className="text-xl font-black text-gray-900 mb-2">{section.heading}</h3>}
                              {section.text && <p className="text-gray-600 mb-4">{section.text}</p>}
                              {section.buttonText && (
                                <a href={section.buttonUrl || '#'} className="inline-block px-8 py-4 bg-black text-white font-bold text-lg rounded">
                                  {section.buttonText}
                                </a>
                              )}
                            </div>
                          )}
                          {section.type === 'footer' && (
                            <div className="text-center text-sm text-gray-500 border-t border-gray-200 pt-4">
                              {section.text && <p>{section.text}</p>}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

          <p data-canvas-bg className="mt-6 text-center text-[11px] text-muted-foreground">
            Click a block to select it, click text to edit it.{' '}
            <button type="button" onClick={() => setShortcutsOpen(true)} className="underline-offset-2 hover:text-white hover:underline cursor-pointer">
              Press ? for shortcuts
            </button>
          </p>
        </section>

        {/* RIGHT: properties for whatever is selected; the email's own settings when nothing is */}
        <aside className={`relative flex shrink-0 flex-col border-t border-white/10 bg-surface lg:w-[var(--em-right-w)] lg:border-l lg:border-t-0 ${resizingPanel ? '' : 'lg:transition-[width] lg:duration-200'}`}>
          <PanelResizeHandle {...panelHandleProps('right')} />
          <div className="min-h-0 flex-1 overflow-y-auto">
            {editedEmail && selectedSection !== null && editedEmail.sections[selectedSection] ? (() => {
              const i = selectedSection;
              const section = editedEmail.sections[i];
              const meta = BLOCK_TYPES.find(b => b.type === section.type);
              const canRewrite = !NO_AI_REWRITE.includes(section.type);
              return (
                <div key={`block-${i}`} className="animate-in fade-in-0 slide-in-from-right-1 duration-200">
                  <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-white/10 bg-surface/95 px-3 py-2.5 backdrop-blur">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary-bright/10 text-primary">
                      <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d={meta?.icon ?? 'M4 6h16M4 12h16M4 18h16'} />
                      </svg>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-white">{meta?.label ?? section.type}</p>
                      <p className="text-[11px] text-muted-foreground">Block {i + 1} of {editedEmail.sections.length}</p>
                    </div>
                    {canRewrite && (
                      <Button
                        variant={aiOpenSection === i ? 'secondary' : 'ghost'}
                        size="icon"
                        title={section.sectionPrompt ? 'Edit AI instructions' : 'Rewrite with AI'}
                        aria-label="Rewrite block with AI"
                        onClick={() => setAiOpenSection(prev => prev === i ? null : i)}
                        className={aiOpenSection === i || section.sectionPrompt ? 'text-primary' : undefined}
                      >
                        {regeneratingSection === i
                          ? <span className="size-3.5 rounded-full border-2 border-primary-bright/30 border-t-primary-bright animate-spin" />
                          : <SparklesIcon />}
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Save block to reuse"
                      aria-label="Save block to reuse in other emails"
                      onClick={() => { setSaveBlockError(null); setSaveBlockDraft({ index: i, name: (section.heading?.trim() || meta?.label || 'Block').slice(0, 80) }); }}
                    >
                      <BookmarkPlusIcon />
                    </Button>
                    <Button variant="ghost" size="icon" title="Duplicate (Ctrl+D)" aria-label="Duplicate block" onClick={() => duplicateSection(i)}>
                      <CopyIcon />
                    </Button>
                    <Button variant="ghost" size="icon" title="Delete (Del)" aria-label="Delete block" className="hover:text-destructive" onClick={() => deleteSectionWithUndo(i)}>
                      <Trash2Icon />
                    </Button>
                    <Button variant="ghost" size="icon" title="Close (Esc)" aria-label="Close block settings" onClick={clearSelection}>
                      <XIcon />
                    </Button>
                  </div>

                  {selectedElement && selectedElement.sectionIndex === i && (
                    <div className="px-3 pt-3">
              {selectedElement && editedEmail?.sections[selectedElement.sectionIndex] && (() => {
                const { sectionIndex, id, kind, computed } = selectedElement;
                const section = editedEmail.sections[sectionIndex];
                const wild = wildcardOf(id);
                const exact = section.styles?.[id];
                const wildStyle = wild ? section.styles?.[wild] : undefined;
                const appliesToAll = !!wildStyle && !exact;
                const blockLabel = BLOCK_TYPES.find(b => b.type === section.type)?.label ?? section.type;
                return (
                  <ElementToolbar
                    locked={locked}
                    label={`${describeElement(appliesToAll && wild ? wild : id)} · ${blockLabel}`}
                    kind={kind}
                    style={appliesToAll ? wildStyle : exact}
                    computed={computed}
                    appliesToAll={appliesToAll}
                    canApplyToAll={!!wild}
                    onChange={patch => setElementStyle(sectionIndex, id, patch)}
                    onToggleAll={on => toggleElementApplyAll(sectionIndex, id, on)}
                    onReset={() => resetElementStyle(sectionIndex, id)}
                    onClose={() => setSelectedElement(null)}
                  />
                );
              })()}
                    </div>
                  )}

                  {editedEmail.sections.map((section, index) => index !== i ? null : (
                    <div key={index}>
                          {/* AI rewrite panel */}
                          {aiOpenSection === index && !NO_AI_REWRITE.includes(section.type) && (
                            <div className="px-3 py-2.5 border-t border-primary-bright/20 bg-primary-bright/[0.04]">
                              <div className="flex gap-2 items-start">
                                <textarea
                                  autoFocus
                                  value={section.sectionPrompt || ''}
                                  onChange={e => updateSection(index, { sectionPrompt: e.target.value || undefined })}
                                  onKeyDown={e => {
                                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                                      e.preventDefault();
                                      e.currentTarget.closest('div')?.parentElement?.querySelector<HTMLButtonElement>('[data-ai-run]')?.click();
                                    }
                                    if (e.key === 'Escape') setAiOpenSection(null);
                                  }}
                                  rows={2}
                                  placeholder="Instructions… e.g. make it more urgent, write for startup founders, use bullet points"
                                  className="flex-1 px-2.5 py-1.5 bg-black/30 border border-primary-bright/20 rounded-lg text-white text-xs focus:outline-none focus:border-primary-bright/60 transition-colors resize-none placeholder-white/20 leading-relaxed"
                                />
                                <div className="flex flex-col gap-1.5">
                                  <button
                                    data-ai-run
                                    disabled={regeneratingSection !== null || regenerateLocked}
                                    title={regenerateLocked ? "You've used all your free AI actions this month — upgrade to Professional for unlimited use." : undefined}
                                    onClick={async () => {
                                      if (!email || regeneratingSection !== null || regenerateLocked) return;
                                      setBlockError(null);
                                      setRegeneratingSection(index);
                                      try {
                                        const res = await fetch('/api/regenerate-block', {
                                          method: 'POST',
                                          headers: { 'Content-Type': 'application/json' },
                                          body: JSON.stringify({
                                            emailGenerationId: email.id,
                                            sectionIndex: index,
                                            designStyle: email.design_style,
                                            currentContent: editedEmail,
                                          }),
                                        });
                                        const data = await res.json();
                                        if (!res.ok) {
                                          setBlockError({ index, message: data.error || 'Failed to regenerate', isUpgradeError: res.status === 402 });
                                          if (res.status === 402) {
                                            setTrialStatus(prev => prev ? { ...prev, creditsRemaining: 0 } : prev);
                                            setUpgradeModalMessage(data.error || "You've used all your free AI actions this month. Upgrade to Professional for unlimited use.");
                                          }
                                          return;
                                        }
                                        updateSection(index, data.section);
                                        // updateSection marks the email dirty (correct for manual
                                        // edits), but the server already persisted this exact merged
                                        // result (see currentContent above) — override back to clean.
                                        setIsDirty(false);
                                        // This request just consumed one unit from the pooled free-plan
                                        // AI actions allowance (shared with generation and AI edit) —
                                        // reflect that immediately instead of waiting for a second
                                        // attempt to 402.
                                        setTrialStatus(prev => prev ? { ...prev, creditsRemaining: Math.max(0, prev.creditsRemaining - 1) } : prev);
                                        if (typeof data.html_code === 'string') {
                                          applyPreviewHtml(data.html_code);
                                          savedHtmlRef.current = data.html_code;
                                        }
                                        setAiOpenSection(null);
                                      } catch (err) {
                                        setBlockError({ index, message: err instanceof Error ? err.message : 'Regeneration failed' });
                                      } finally {
                                        setRegeneratingSection(null);
                                      }
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-primary-bright/15 border border-primary-bright/30 text-primary hover:bg-primary-bright/25 transition-all disabled:opacity-30 disabled:cursor-not-allowed flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap"
                                  >
                                    {regeneratingSection === index ? (
                                      <div className="w-3 h-3 border-2 border-primary-bright/30 border-t-primary-bright rounded-full animate-spin" />
                                    ) : (
                                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
                                      </svg>
                                    )}
                                    Run
                                  </button>
                                </div>
                              </div>
                              {blockError?.index === index && (
                                <p className="mt-1.5 text-[11px] text-red-400 leading-relaxed">
                                  {blockError.message}
                                  {blockError.isUpgradeError && (
                                    <>
                                      {' '}
                                      <Link href="/#pricing" className="underline font-semibold text-red-300 hover:text-white transition-colors">
                                        Upgrade to Professional →
                                      </Link>
                                    </>
                                  )}
                                </p>
                              )}
                              {!blockError && regenerateLocked && (
                                <p className="mt-1.5 text-[11px] text-white/30">
                                  Free plan: out of AI actions this month —{' '}
                                  <Link href="/#pricing" className="underline hover:text-white/60 transition-colors">upgrade</Link> for unlimited.
                                </p>
                              )}
                            </div>
                          )}

                          {/* Section fields */}
                          {(
                            <div className="px-4 pb-4 space-y-3 border-t border-white/10 pt-3">

                              {/* ── Common fields ── */}
                              {['hero','content','cta','announcement','feature-list','testimonial','quote'].includes(section.type) && (
                                <div>
                                  <label className="block text-xs font-medium text-white/65 mb-1.5">Eyebrow <span className="normal-case text-white/20 font-normal">(small label above heading)</span></label>
                                  <input type="text" value={section.eyebrow || ''} onChange={e => updateSection(index, { eyebrow: e.target.value })}
                                    className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="e.g. New Feature, Announcement…" />
                                </div>
                              )}
                              {(section.heading !== undefined || supportsField(section.type, 'heading')) && (
                                <div>
                                  <div className="mb-1.5 flex items-center justify-between">
                                    <label htmlFor={`field-heading-${index}`} className="block text-xs font-medium text-white/65">Heading</label>
                                    <FirstNameButton targetId={`field-heading-${index}`} value={section.heading || ''} onInsert={v => updateSection(index, { heading: v })} />
                                  </div>
                                  <input id={`field-heading-${index}`} type="text" value={section.heading || ''} onChange={e => updateSection(index, { heading: e.target.value })}
                                    className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white font-bold focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Enter heading…" />
                                </div>
                              )}
                              {(section.subheading !== undefined || supportsField(section.type, 'subheading')) && (
                                <div>
                                  <label className="block text-xs font-medium text-white/65 mb-1.5">Subheading</label>
                                  <input type="text" value={section.subheading || ''} onChange={e => updateSection(index, { subheading: e.target.value })}
                                    className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Enter subheading…" />
                                </div>
                              )}
                              {['hero','content','cta','announcement'].includes(section.type) && (
                                <div>
                                  <label className="block text-xs font-medium text-white/65 mb-1.5">Intro <span className="normal-case text-white/20 font-normal">(large lead paragraph)</span></label>
                                  <textarea value={section.intro || ''} onChange={e => updateSection(index, { intro: e.target.value })} rows={2}
                                    className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors resize-none placeholder-white/20" placeholder="Opening statement or key summary…" />
                                </div>
                              )}
                              {section.text !== undefined && !['footer', 'divider', 'social-links', 'hero', 'testimonial', 'testimonials', 'feature-list', 'pricing-table', 'stats', 'gallery', 'image-block', 'header', 'columns', 'spacer', 'table', 'html', 'button'].includes(section.type) && (
                                <div>
                                  <div className="mb-1.5 flex items-center justify-between">
                                    <label htmlFor={`field-text-${index}`} className="block text-xs font-medium text-white/65">Content</label>
                                    <FirstNameButton targetId={`field-text-${index}`} value={section.text || ''} onInsert={v => updateSection(index, { text: v })} />
                                  </div>
                                  <textarea id={`field-text-${index}`} value={section.text || ''} onChange={e => updateSection(index, { text: e.target.value })} rows={3}
                                    className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors resize-none placeholder-white/20" placeholder="Enter content…" />
                                </div>
                              )}
                              {(section.buttonText !== undefined || supportsField(section.type, 'button')) && (
                                <div className="grid grid-cols-2 gap-3">
                                  <div>
                                    <label className="block text-xs font-medium text-white/65 mb-1.5">Button Text</label>
                                    <input type="text" value={section.buttonText || ''} onChange={e => updateSection(index, { buttonText: e.target.value })}
                                      className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Click here" />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-white/65 mb-1.5">Button URL</label>
                                    <input type="text" value={section.buttonUrl || ''} onChange={e => updateSection(index, { buttonUrl: e.target.value })}
                                      className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="https://…" />
                                    <UrlWarning url={section.buttonUrl} />
                                  </div>
                                </div>
                              )}
                              {supportsField(section.type, 'secondaryButton') && (
                                <div className="grid grid-cols-2 gap-3">
                                  <div>
                                    <label className="block text-xs font-medium text-white/65 mb-1.5">Secondary Button</label>
                                    <input type="text" value={section.secondaryButtonText || ''} onChange={e => updateSection(index, { secondaryButtonText: e.target.value })}
                                      className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Learn more" />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-white/65 mb-1.5">Secondary URL</label>
                                    <input type="text" value={section.secondaryButtonUrl || ''} onChange={e => updateSection(index, { secondaryButtonUrl: e.target.value })}
                                      className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="https://…" />
                                    <UrlWarning url={section.secondaryButtonUrl} />
                                  </div>
                                </div>
                              )}
                              {(section.imageUrl !== undefined || supportsField(section.type, 'image')) && (
                                <ImageUploadInput
                                  label="Image URL"
                                  value={section.imageUrl || ''}
                                  onChange={url => updateSection(index, { imageUrl: url })}
                                  onRemove={section.imageUrl ? () => updateSection(index, { imageUrl: '' }) : undefined}
                                />
                              )}
                              {(section.imageUrl !== undefined || supportsField(section.type, 'image')) && (
                                <div className="grid grid-cols-2 gap-3">
                                  <div>
                                    <label className="block text-xs font-medium text-white/65 mb-1.5">Image Alt Text</label>
                                    <input type="text" value={section.imageAlt || ''} onChange={e => updateSection(index, { imageAlt: e.target.value })}
                                      className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Describe the image…" />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-white/65 mb-1.5">Pexels Keyword <span className="normal-case text-white/20 font-normal">(auto-fetch)</span></label>
                                    <input type="text" value={section.imageKeyword || ''} onChange={e => updateSection(index, { imageKeyword: e.target.value })}
                                      className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="e.g. coffee shop, team meeting…" />
                                  </div>
                                </div>
                              )}

                              {/* ── Background image (hero & cta sections) ── */}
                              {['hero', 'cta'].includes(section.type) && (
                                <div className="pt-2 border-t border-white/10">
                                  <ImageUploadInput
                                    label="Background Image"
                                    value={section.backgroundImageUrl || ''}
                                    onChange={url => updateSection(index, { backgroundImageUrl: url || undefined })}
                                    onRemove={section.backgroundImageUrl ? () => updateSection(index, { backgroundImageUrl: undefined }) : undefined}
                                  />
                                  {section.backgroundImageUrl && (
                                    <div className="mt-2">
                                      <label className="block text-xs font-medium text-white/65 mb-1.5">Background Keyword <span className="normal-case text-white/20 font-normal">(auto-fetch)</span></label>
                                      <input type="text" value={section.backgroundImageKeyword || ''} onChange={e => updateSection(index, { backgroundImageKeyword: e.target.value || undefined })}
                                        className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="e.g. mountain sunrise horizon…" />
                                      <p className="text-[11px] text-white/25 mt-1">Regenerate to fetch a new photo, or paste a URL above.</p>
                                    </div>
                                  )}
                                  {section.backgroundImageUrl && (
                                    <div className="mt-2">
                                      <label className="block text-xs font-medium text-white/65 mb-1.5">Overlay <span className="normal-case text-white/20 font-normal">(CSS color/rgba over the photo)</span></label>
                                      <input type="text" value={section.backgroundImageOverlay || ''} onChange={e => updateSection(index, { backgroundImageOverlay: e.target.value || undefined })}
                                        className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white font-mono text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="default dark gradient — e.g. rgba(0,0,0,0.55)" />
                                    </div>
                                  )}
                                  {!section.backgroundImageUrl && (
                                    <div className="mt-2">
                                      <label className="block text-xs font-medium text-white/65 mb-1.5">Background Keyword <span className="normal-case text-white/20 font-normal">(auto-fetch)</span></label>
                                      <input type="text" value={section.backgroundImageKeyword || ''} onChange={e => updateSection(index, { backgroundImageKeyword: e.target.value || undefined })}
                                        className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="e.g. city lights panorama…" />
                                      <p className="text-[11px] text-white/25 mt-1">A Pexels photo will be used as the full-width background with a dark gradient overlay for readability.</p>
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* ── footer: postal address (required by anti-spam law in most countries) ── */}
                              {section.type === 'footer' && (
                                <div>
                                  <label className="block text-xs font-medium text-white/65 mb-1.5">Postal address</label>
                                  <textarea value={section.address || ''} onChange={e => updateSection(index, { address: e.target.value })} rows={2}
                                    className={`${fieldInputCls} resize-none`} placeholder={'Your business name\nStreet, city, postcode'} />
                                  {!section.address?.trim() && (
                                    <p className="mt-1.5 text-[11px] leading-relaxed text-amber-400">
                                      Add your business address. Marketing emails need one by law in the US, UK, EU and Canada, and some email tools won't send without it.
                                    </p>
                                  )}
                                </div>
                              )}

                              {/* ── product cards ── */}
                              {section.type === 'product' && (
                                <div className="space-y-3">
                                  {(section.products || []).map((product, pi) => {
                                    const setProduct = (patch: Partial<NonNullable<EmailSection['products']>[number]>) =>
                                      updateSection(index, { products: (section.products || []).map((p, j) => j === pi ? { ...p, ...patch } : p) });
                                    return (
                                      <div key={pi} className="rounded-lg border border-white/10 bg-surface-raised/60 p-3 space-y-2">
                                        <div className="flex items-center justify-between">
                                          <span className="text-[11px] font-semibold uppercase tracking-wide text-white/55">Product {pi + 1}</span>
                                          <button hidden={locked} type="button" onClick={() => updateSection(index, { products: (section.products || []).filter((_, j) => j !== pi) })}
                                            className="text-[11px] text-white/55 hover:text-red-400 transition-colors cursor-pointer">Remove</button>
                                        </div>
                                        <ImageUploadInput label="Photo" value={product.imageUrl || ''} onChange={url => setProduct({ imageUrl: url })}
                                          onRemove={product.imageUrl ? () => setProduct({ imageUrl: '' }) : undefined} />
                                        <input type="text" value={product.name || ''} onChange={e => setProduct({ name: e.target.value })} className={fieldInputCls} placeholder="Product name" />
                                        <div className="grid grid-cols-2 gap-2">
                                          <input type="text" value={product.price || ''} onChange={e => setProduct({ price: e.target.value })} className={fieldInputCls} placeholder="Price, e.g. $49" />
                                          <input type="text" value={product.oldPrice || ''} onChange={e => setProduct({ oldPrice: e.target.value })} className={fieldInputCls} placeholder="Old price (crossed out)" />
                                        </div>
                                        <input type="text" value={product.description || ''} onChange={e => setProduct({ description: e.target.value })} className={fieldInputCls} placeholder="Short description (optional)" />
                                        <div className={section.productButtons === false ? '' : 'grid grid-cols-2 gap-2'}>
                                          {section.productButtons !== false && (
                                            <input type="text" value={product.buttonText || ''} onChange={e => setProduct({ buttonText: e.target.value })} className={fieldInputCls} placeholder="Shop now" />
                                          )}
                                          <input type="url" value={product.url || ''} onChange={e => setProduct({ url: e.target.value })} className={fieldInputCls} placeholder="https://yourshop.com/product" />
                                        </div>
                                      </div>
                                    );
                                  })}
                                  {(section.products || []).length < 6 && (
                                    <button hidden={locked} type="button" onClick={() => updateSection(index, { products: [...(section.products || []), { name: 'Product name', price: '', url: 'https://', buttonText: 'Shop now' }] })}
                                      className="w-full rounded-md border border-dashed border-white/20 py-1.5 text-xs font-medium text-white/65 hover:border-primary hover:text-primary transition-colors cursor-pointer">
                                      + Add product
                                    </button>
                                  )}
                                  <label hidden={locked} className="flex items-center gap-2 text-xs text-white/70 cursor-pointer">
                                    <input type="checkbox" checked={section.productButtons !== false} onChange={e => updateSection(index, { productButtons: e.target.checked })} className="accent-[var(--primary)]" />
                                    A button on each product
                                  </label>
                                  {section.productButtons === false && (
                                    <p className="text-[11px] leading-relaxed text-white/55">Each photo links to its product, so your main button stays the one call to action.</p>
                                  )}
                                  <p className="text-[11px] text-white/55">1 shows large, 2 or 4 sit two to a row, 3, 5 or 6 sit three to a row.</p>
                                </div>
                              )}

                              {/* ── button: full width ── */}
                              {section.type === 'button' && !locked && (
                                <label className="flex items-center gap-2 text-xs text-white/70 cursor-pointer">
                                  <input type="checkbox" checked={!!section.buttonFullWidth} onChange={e => updateSection(index, { buttonFullWidth: e.target.checked })} className="accent-[var(--primary)]" />
                                  Stretch the button to full width
                                </label>
                              )}

                              {/* ── spacer: height ── */}
                              {section.type === 'spacer' && !locked && (
                                <div>
                                  <label className="block text-xs font-medium text-white/65 mb-1.5">Height <span className="font-normal text-white/55">{section.spacerHeight ?? 32}px</span></label>
                                  <input type="range" min={4} max={160} step={4} value={section.spacerHeight ?? 32}
                                    onChange={e => updateSection(index, { spacerHeight: Number(e.target.value) })} className="w-full accent-[var(--primary)]" />
                                </div>
                              )}

                              {/* ── video: link (the thumbnail is the image field above) ── */}
                              {section.type === 'video' && (
                                <div>
                                  <label className="block text-xs font-medium text-white/65 mb-1.5">Video link</label>
                                  <input type="url" value={section.videoUrl || ''} onChange={e => updateSection(index, { videoUrl: e.target.value })} className={fieldInputCls} placeholder="https://youtube.com/watch?v=…" />
                                  <p className="mt-1.5 text-[11px] leading-relaxed text-white/55">
                                    Emails can't play video, so people see a picture and tap through. For a YouTube link the picture is filled in for you; for others, add one above.
                                  </p>
                                </div>
                              )}

                              {/* ── table: grid editor ── */}
                              {section.type === 'table' && (() => {
                                const rows = section.tableRows?.length ? section.tableRows : [['']];
                                const cols = rows.reduce((n, r) => Math.max(n, r.length), 1);
                                const setRows = (next: string[][]) => updateSection(index, { tableRows: next });
                                const bold = new Set(section.tableBoldRows ?? []);
                                const isHeadRow = (ri: number) => ri === 0 && section.tableHeader !== false && rows.length > 1;
                                const colAlign = (ci: number) => section.tableAlign?.[ci] ?? 'left';
                                const setColAlign = (ci: number, a: 'left' | 'center' | 'right') =>
                                  updateSection(index, { tableAlign: Array.from({ length: cols }, (_, j) => (j === ci ? a : colAlign(j))) });
                                const toggleBold = (ri: number) => {
                                  const next = new Set(bold);
                                  if (next.has(ri)) next.delete(ri); else next.add(ri);
                                  updateSection(index, { tableBoldRows: [...next].sort((a, b) => a - b) });
                                };
                                // Removing a row moves the bold marks of the rows below it up with them.
                                const removeRow = (ri: number) => updateSection(index, {
                                  tableRows: rows.filter((_, i) => i !== ri),
                                  tableBoldRows: [...bold].filter(i => i !== ri).map(i => (i > ri ? i - 1 : i)),
                                });
                                const alignIcons = { left: TextAlignLeftIcon, center: TextAlignCenterIcon, right: TextAlignRightIcon } as const;
                                return (
                                  <div className="space-y-2">
                                    <div className="overflow-x-auto">
                                      <table className="w-full border-separate border-spacing-1">
                                        <tbody>
                                          {!locked && (
                                            <tr>
                                              {Array.from({ length: cols }, (_, ci) => (
                                                <td key={ci}>
                                                  <div className="flex gap-0.5" role="group" aria-label={`Column ${ci + 1} alignment`}>
                                                    {(['left', 'center', 'right'] as const).map(a => {
                                                      const Icon = alignIcons[a];
                                                      return (
                                                        <button key={a} type="button" aria-pressed={colAlign(ci) === a} aria-label={`Align column ${ci + 1} ${a}`} title={`Align ${a}`}
                                                          onClick={() => setColAlign(ci, a)}
                                                          className={`rounded p-1 cursor-pointer transition-colors ${colAlign(ci) === a ? 'bg-white/10 text-white' : 'text-white/45 hover:text-white'}`}>
                                                          <Icon className="size-3.5" />
                                                        </button>
                                                      );
                                                    })}
                                                  </div>
                                                </td>
                                              ))}
                                              <td />
                                              <td />
                                            </tr>
                                          )}
                                          {rows.map((r, ri) => (
                                            <tr key={ri}>
                                              {Array.from({ length: cols }, (_, ci) => (
                                                <td key={ci}>
                                                  <input type="text" value={r[ci] ?? ''} aria-label={`Row ${ri + 1}, column ${ci + 1}`}
                                                    onChange={e => setRows(rows.map((row, i) => i === ri ? Array.from({ length: cols }, (_, j) => j === ci ? e.target.value : row[j] ?? '') : row))}
                                                    className={`${fieldInputCls} min-w-[80px] ${isHeadRow(ri) || bold.has(ri) ? 'font-semibold' : ''} ${colAlign(ci) === 'right' ? 'text-right' : colAlign(ci) === 'center' ? 'text-center' : ''}`} />
                                                </td>
                                              ))}
                                              <td className="w-6">
                                                {!isHeadRow(ri) && (
                                                  <button hidden={locked} type="button" aria-pressed={bold.has(ri)} aria-label={`Bold row ${ri + 1}`} title="Bold this row"
                                                    onClick={() => toggleBold(ri)}
                                                    className={`rounded px-1 text-xs font-bold cursor-pointer transition-colors ${bold.has(ri) ? 'bg-white/10 text-white' : 'text-white/45 hover:text-white'}`}>B</button>
                                                )}
                                              </td>
                                              <td className="w-6">
                                                {rows.length > 1 && (
                                                  <button hidden={locked} type="button" aria-label={`Remove row ${ri + 1}`} onClick={() => removeRow(ri)}
                                                    className="text-white/55 hover:text-red-400 cursor-pointer">×</button>
                                                )}
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                      {rows.length < 20 && (
                                        <button hidden={locked} type="button" onClick={() => setRows([...rows, Array(cols).fill('')])} className="rounded-md border border-white/15 px-2.5 py-1 text-xs text-white/70 hover:border-primary hover:text-primary cursor-pointer">+ Row</button>
                                      )}
                                      {cols < 5 && (
                                        <button hidden={locked} type="button" onClick={() => setRows(rows.map(r => [...Array.from({ length: cols }, (_, j) => r[j] ?? ''), '']))} className="rounded-md border border-white/15 px-2.5 py-1 text-xs text-white/70 hover:border-primary hover:text-primary cursor-pointer">+ Column</button>
                                      )}
                                      {cols > 1 && (
                                        <button hidden={locked} type="button" onClick={() => updateSection(index, { tableRows: rows.map(r => r.slice(0, cols - 1)), tableAlign: section.tableAlign?.slice(0, cols - 1) })} className="rounded-md border border-white/15 px-2.5 py-1 text-xs text-white/70 hover:border-red-400 hover:text-red-400 cursor-pointer">− Column</button>
                                      )}
                                    </div>
                                    <label hidden={locked} className="flex items-center gap-2 text-xs text-white/70 cursor-pointer">
                                      <input type="checkbox" checked={section.tableHeader !== false} onChange={e => updateSection(index, { tableHeader: e.target.checked })} className="accent-[var(--primary)]" />
                                      First row is a header
                                    </label>
                                  </div>
                                );
                              })()}

                              {/* ── poll: answers, and the results so far ── */}
                              {section.type === 'poll' && (
                                <div className="space-y-2">
                                  <label className="block text-xs font-medium text-white/65">Answers</label>
                                  {(section.pollOptions || []).map((opt, oi) => (
                                    <div key={oi} className="flex items-center gap-2">
                                      <input type="text" value={opt} onChange={e => updateSection(index, { pollOptions: (section.pollOptions || []).map((o, j) => j === oi ? e.target.value : o) })}
                                        className={fieldInputCls} placeholder={`Answer ${oi + 1}`} />
                                      {(section.pollOptions || []).length > 2 && (
                                        <button hidden={locked} type="button" aria-label={`Remove answer ${oi + 1}`} onClick={() => updateSection(index, { pollOptions: (section.pollOptions || []).filter((_, j) => j !== oi) })}
                                          className="text-white/55 hover:text-red-400 cursor-pointer">×</button>
                                      )}
                                    </div>
                                  ))}
                                  {(section.pollOptions || []).length < 5 && (
                                    <button hidden={locked} type="button" onClick={() => updateSection(index, { pollOptions: [...(section.pollOptions || []), ''] })}
                                      className="w-full rounded-md border border-dashed border-white/20 py-1.5 text-xs font-medium text-white/65 hover:border-primary hover:text-primary transition-colors cursor-pointer">
                                      + Add answer
                                    </button>
                                  )}
                                  <PollResults emailId={emailId} pollId={section.pollId} options={section.pollOptions || []} />
                                </div>
                              )}

                              {/* ── custom HTML: kept exactly as written ── */}
                              {section.type === 'html' && locked && (
                                <p className="text-[11px] leading-relaxed text-white/55">This block is your own HTML, which stays as it is while the layout is locked.</p>
                              )}
                              {section.type === 'html' && !locked && (
                                <div>
                                  <label className="block text-xs font-medium text-white/65 mb-1.5">HTML</label>
                                  <textarea value={section.html || ''} onChange={e => updateSection(index, { html: e.target.value })} rows={10} spellCheck={false}
                                    className={`${fieldInputCls} resize-y font-mono text-xs`} placeholder={'<table role="presentation" width="100%">…</table>'} />
                                  <p className="mt-1.5 text-[11px] leading-relaxed text-white/55">
                                    Emlet sends this exactly as you write it and never rearranges it. Scripts and click handlers are removed, because inboxes block them. Use tables and inline styles so it holds up in Outlook.
                                  </p>
                                </div>
                              )}

                              {/* ── image-text: position toggle ── */}
                              {section.type === 'image-text' && (
                                <>
                                  <div hidden={locked}>
                                    <label className="block text-xs font-medium text-white/65 mb-1.5">Image Position</label>
                                    <div className="flex gap-2">
                                      {(['left', 'right'] as const).map(pos => (
                                        <button key={pos} onClick={() => updateSection(index, { imagePosition: pos })}
                                          className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors ${section.imagePosition === pos ? 'border-primary text-primary bg-primary-bright/10' : 'border-white/10 text-white/40 hover:text-white'}`}>
                                          {pos.charAt(0).toUpperCase() + pos.slice(1)}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                  <div className="grid grid-cols-2 gap-3">
                                    <div>
                                      <label className="block text-xs font-medium text-white/65 mb-1.5">Byline <span className="normal-case text-white/20 font-normal">(optional)</span></label>
                                      <input type="text" value={section.author || ''} onChange={e => updateSection(index, { author: e.target.value })}
                                        className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Name" />
                                    </div>
                                    <div>
                                      <label className="block text-xs font-medium text-white/65 mb-1.5">Byline Title</label>
                                      <input type="text" value={section.authorTitle || ''} onChange={e => updateSection(index, { authorTitle: e.target.value })}
                                        className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Title, Company" />
                                    </div>
                                  </div>
                                </>
                              )}

                              {/* ── code-block ── */}
                              {section.type === 'code-block' && !locked && (
                                <div>
                                  <label className="block text-xs font-medium text-white/65 mb-1.5">Language</label>
                                  <select value={section.language || 'javascript'} onChange={e => updateSection(index, { language: e.target.value })}
                                    className="w-full px-2 py-1.5 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors">
                                    {['javascript','typescript','python','bash','json','html','css','sql','yaml','rust','go'].map(lang => (
                                      <option key={lang} value={lang} className="bg-surface">{lang}</option>
                                    ))}
                                  </select>
                                </div>
                              )}

                              {/* ── header: logo + tagline ── */}
                              {section.type === 'header' && (
                                <>
                                  <ImageUploadInput
                                    label="Logo URL"
                                    value={section.logoUrl || ''}
                                    onChange={url => updateSection(index, { logoUrl: url })}
                                    onRemove={section.logoUrl ? () => updateSection(index, { logoUrl: '' }) : undefined}
                                  />
                                  <div>
                                    <label className="block text-xs font-medium text-white/65 mb-1.5">Logo Alt Text</label>
                                    <input type="text" value={section.logoAlt || ''} onChange={e => updateSection(index, { logoAlt: e.target.value })}
                                      className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Brand name" />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-white/65 mb-1.5">Tagline</label>
                                    <input type="text" value={section.tagline || ''} onChange={e => updateSection(index, { tagline: e.target.value })}
                                      className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Optional tagline…" />
                                    <p className="text-[11px] text-white/25 mt-1">Hidden if nav links are added below.</p>
                                  </div>
                                </>
                              )}

                              {(section.type === 'header' || section.type === 'footer') && (
                                <div>
                                  <div className="flex items-center justify-between mb-1.5">
                                    <label className="block text-xs font-medium text-white/65">{section.type === 'footer' ? 'Quick links' : 'Nav Links'}</label>
                                    <button hidden={locked}
                                      onClick={() => updateSection(index, { columns: [...(section.columns || []), { heading: 'Link', buttonUrl: 'https://' }] })}
                                      className="text-[11px] text-primary/70 hover:text-primary transition-colors"
                                    >
                                      + Add link
                                    </button>
                                  </div>
                                  <div className="space-y-2">
                                    {(section.columns || []).map((nav, ni) => (
                                      <div key={ni} className="flex items-center gap-2">
                                        <input type="text" value={nav.heading || ''} onChange={e => {
                                          const next = [...(section.columns || [])];
                                          next[ni] = { ...next[ni], heading: e.target.value };
                                          updateSection(index, { columns: next });
                                        }} className="w-24 flex-shrink-0 px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Label" />
                                        <div className="flex-1 min-w-0">
                                          <input type="text" value={nav.buttonUrl || ''} onChange={e => {
                                            const next = [...(section.columns || [])];
                                            next[ni] = { ...next[ni], buttonUrl: e.target.value };
                                            updateSection(index, { columns: next });
                                          }} className="w-full px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="https://…" />
                                          <UrlWarning url={nav.buttonUrl} />
                                        </div>
                                        <ReorderButtons hidden={locked} index={ni} count={(section.columns || []).length} onMove={d => updateSection(index, { columns: moveArrayItem(section.columns || [], ni, d) })} />
                                        <button hidden={locked} onClick={() => updateSection(index, { columns: (section.columns || []).filter((_, i) => i !== ni) })} className="text-white/30 hover:text-red-400 transition-colors flex-shrink-0">
                                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* ── testimonial ── */}
                              {section.type === 'testimonial' && (
                                <>
                                  <div>
                                    <label className="block text-xs font-medium text-white/65 mb-1.5">Quote</label>
                                    <textarea value={section.quote || ''} onChange={e => updateSection(index, { quote: e.target.value })} rows={3}
                                      className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors resize-none placeholder-white/20" placeholder="Customer quote…" />
                                  </div>
                                  <div className="grid grid-cols-2 gap-3">
                                    <div>
                                      <label className="block text-xs font-medium text-white/65 mb-1.5">Author Name</label>
                                      <input type="text" value={section.author || ''} onChange={e => updateSection(index, { author: e.target.value })}
                                        className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Jane Doe" />
                                    </div>
                                    <div>
                                      <label className="block text-xs font-medium text-white/65 mb-1.5">Author Title</label>
                                      <input type="text" value={section.authorTitle || ''} onChange={e => updateSection(index, { authorTitle: e.target.value })}
                                        className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="CEO, Acme" />
                                    </div>
                                  </div>
                                  <ImageUploadInput
                                    label="Author Image URL"
                                    value={section.authorImage || ''}
                                    onChange={url => updateSection(index, { authorImage: url })}
                                    onRemove={section.authorImage ? () => updateSection(index, { authorImage: '' }) : undefined}
                                  />
                                </>
                              )}

                              {/* ── testimonials (plural, 2-per-row grid) ── */}
                              {section.type === 'testimonials' && (
                                <div className="space-y-2">
                                  <div>
                                    <label className="block text-xs font-medium text-white/65 mb-1.5">Subheading</label>
                                    <input type="text" value={section.subheading || ''} onChange={e => updateSection(index, { subheading: e.target.value })}
                                      className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Optional subheading…" />
                                  </div>
                                  <div className="flex items-center justify-between">
                                    <label className="text-xs text-white/40 uppercase tracking-wider">Quotes</label>
                                    <button hidden={locked} onClick={() => updateSection(index, { testimonials: [...(section.testimonials || []), { quote: '', author: '', rating: 5 }] })}
                                      className="text-xs text-primary hover:text-primary/70 transition-colors flex items-center gap-1">
                                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
                                      Add quote
                                    </button>
                                  </div>
                                  {(section.testimonials || []).map((t, ti) => (
                                    <div key={ti} className="p-2 rounded-lg bg-white/5 border border-white/10 space-y-1.5">
                                      <div className="flex items-center justify-between">
                                        <span className="text-[10px] text-white/30 uppercase tracking-wider">{ti + 1}</span>
                                        <div className="flex items-center gap-1">
                                          <ReorderButtons hidden={locked} index={ti} count={(section.testimonials || []).length} onMove={d => updateSection(index, { testimonials: moveArrayItem(section.testimonials || [], ti, d) })} />
                                          <button hidden={locked} onClick={() => updateSection(index, { testimonials: (section.testimonials || []).filter((_, i) => i !== ti) })}
                                            className="text-white/30 hover:text-red-400 transition-colors">
                                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                          </button>
                                        </div>
                                      </div>
                                      <textarea value={t.quote} onChange={e => { const arr = (section.testimonials || []).map((x, i) => i === ti ? { ...x, quote: e.target.value } : x); updateSection(index, { testimonials: arr }); }} rows={2}
                                        className="w-full px-2 py-1 bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white text-xs focus:outline-none focus:border-primary transition-colors resize-none placeholder-white/20" placeholder="Quote…" />
                                      <div className="grid grid-cols-2 gap-1.5">
                                        <input type="text" value={t.author} onChange={e => { const arr = (section.testimonials || []).map((x, i) => i === ti ? { ...x, author: e.target.value } : x); updateSection(index, { testimonials: arr }); }}
                                          className="px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Author name" />
                                        <input type="text" value={t.authorTitle || ''} onChange={e => { const arr = (section.testimonials || []).map((x, i) => i === ti ? { ...x, authorTitle: e.target.value } : x); updateSection(index, { testimonials: arr }); }}
                                          className="px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Title, Company" />
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <label className="text-[10px] text-white/30 uppercase tracking-wider flex-shrink-0">Rating</label>
                                        <input type="number" min={1} max={5} value={t.rating ?? 5} onChange={e => { const r = Math.min(5, Math.max(1, parseInt(e.target.value, 10) || 5)); const arr = (section.testimonials || []).map((x, i) => i === ti ? { ...x, rating: r } : x); updateSection(index, { testimonials: arr }); }}
                                          className="w-14 px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors" />
                                      </div>
                                      <ImageUploadInput
                                        label="Author Image URL"
                                        value={t.authorImage || ''}
                                        onChange={url => { const arr = (section.testimonials || []).map((x, i) => i === ti ? { ...x, authorImage: url } : x); updateSection(index, { testimonials: arr }); }}
                                        onRemove={t.authorImage ? () => { const arr = (section.testimonials || []).map((x, i) => i === ti ? { ...x, authorImage: '' } : x); updateSection(index, { testimonials: arr }); } : undefined}
                                      />
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* ── quote: author attribution ── */}
                              {section.type === 'quote' && (
                                <div className="grid grid-cols-2 gap-3">
                                  <div>
                                    <label className="block text-xs font-medium text-white/65 mb-1.5">Author Name</label>
                                    <input type="text" value={section.author || ''} onChange={e => updateSection(index, { author: e.target.value })}
                                      className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Jane Doe" />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-white/65 mb-1.5">Author Title</label>
                                    <input type="text" value={section.authorTitle || ''} onChange={e => updateSection(index, { authorTitle: e.target.value })}
                                      className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="CEO, Acme" />
                                  </div>
                                </div>
                              )}

                              {/* ── coupon ── */}
                              {section.type === 'coupon' && (
                                <div className="grid grid-cols-2 gap-3">
                                  <div>
                                    <label className="block text-xs font-medium text-white/65 mb-1.5">Promo Code</label>
                                    <input type="text" value={section.code || ''} onChange={e => updateSection(index, { code: e.target.value })}
                                      className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white font-mono focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="SAVE20" />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-white/65 mb-1.5">Expiry Text</label>
                                    <input type="text" value={section.expiryText || ''} onChange={e => updateSection(index, { expiryText: e.target.value })}
                                      className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Expires soon" />
                                  </div>
                                </div>
                              )}

                              {/* ── stats ── */}
                              {section.type === 'stats' && (
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between">
                                    <label className="text-xs text-white/40 uppercase tracking-wider">Stats</label>
                                    <button hidden={locked} onClick={() => updateSection(index, { stats: [...(section.stats || []), { value: '', label: '' }] })}
                                      className="text-xs text-primary hover:text-primary/70 transition-colors flex items-center gap-1">
                                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
                                      Add stat
                                    </button>
                                  </div>
                                  {(section.stats || []).map((stat, si) => (
                                    <div key={si} className="flex gap-2 items-center">
                                      <IconPicker
                                        iconName={stat.iconName}
                                        icon={stat.icon}
                                        onChange={upd => { const s = (section.stats || []).map((x, i) => i === si ? { ...x, ...upd } : x); updateSection(index, { stats: s }); }}
                                      />
                                      <input type="text" value={stat.value} onChange={e => { const s = (section.stats || []).map((x, i) => i === si ? { ...x, value: e.target.value } : x); updateSection(index, { stats: s }); }}
                                        className="w-1/4 px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="99%" />
                                      <input type="text" value={stat.label} onChange={e => { const s = (section.stats || []).map((x, i) => i === si ? { ...x, label: e.target.value } : x); updateSection(index, { stats: s }); }}
                                        className="flex-1 px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Label" />
                                      <ReorderButtons hidden={locked} index={si} count={(section.stats || []).length} onMove={d => updateSection(index, { stats: moveArrayItem(section.stats || [], si, d) })} />
                                      <button hidden={locked} onClick={() => updateSection(index, { stats: (section.stats || []).filter((_, i) => i !== si) })}
                                        className="text-white/30 hover:text-red-400 transition-colors flex-shrink-0">
                                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* ── feature-list ── */}
                              {section.type === 'feature-list' && (
                                <div className="space-y-2">
                                  <div hidden={locked} className="flex items-center gap-4 pb-1">
                                    <div>
                                      <label className="block text-xs font-medium text-white/65 mb-1.5">Layout</label>
                                      <div className="flex gap-1.5">
                                        {(['list', 'grid'] as const).map(opt => (
                                          <button key={opt} onClick={() => updateSection(index, { layout: opt })}
                                            className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors ${(section.layout ?? 'list') === opt ? 'border-primary text-primary bg-primary-bright/10' : 'border-white/10 text-white/40 hover:text-white'}`}>
                                            {opt.charAt(0).toUpperCase() + opt.slice(1)}
                                          </button>
                                        ))}
                                      </div>
                                    </div>
                                    <div>
                                      <label className="block text-xs font-medium text-white/65 mb-1.5">Style</label>
                                      <div className="flex gap-1.5">
                                        <button onClick={() => updateSection(index, { numbered: false })}
                                          className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors ${!section.numbered ? 'border-primary text-primary bg-primary-bright/10' : 'border-white/10 text-white/40 hover:text-white'}`}>
                                          Icons
                                        </button>
                                        <button onClick={() => updateSection(index, { numbered: true })}
                                          className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors ${section.numbered ? 'border-primary text-primary bg-primary-bright/10' : 'border-white/10 text-white/40 hover:text-white'}`}>
                                          Numbered
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex items-center justify-between">
                                    <label className="text-xs text-white/40 uppercase tracking-wider">Features</label>
                                    <button hidden={locked} onClick={() => updateSection(index, { features: [...(section.features || []), { title: '', description: '' }] })}
                                      className="text-xs text-primary hover:text-primary/70 transition-colors flex items-center gap-1">
                                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
                                      Add feature
                                    </button>
                                  </div>
                                  {(section.features || []).map((feat, fi) => (
                                    <div key={fi} className="p-2 rounded-lg bg-white/5 border border-white/10 space-y-1.5">
                                      <div className="flex items-center gap-2">
                                        <IconPicker
                                          iconName={feat.iconName}
                                          icon={feat.icon}
                                          onChange={upd => { const f = (section.features || []).map((x, i) => i === fi ? { ...x, ...upd } : x); updateSection(index, { features: f }); }}
                                        />
                                        <input type="text" value={feat.title} onChange={e => { const f = (section.features || []).map((x, i) => i === fi ? { ...x, title: e.target.value } : x); updateSection(index, { features: f }); }}
                                          className="flex-1 px-0 py-1 bg-transparent border-0 border-b border-white/10 text-white text-xs font-bold focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Feature title" />
                                        <ReorderButtons hidden={locked} index={fi} count={(section.features || []).length} onMove={d => updateSection(index, { features: moveArrayItem(section.features || [], fi, d) })} />
                                        <button hidden={locked} onClick={() => updateSection(index, { features: (section.features || []).filter((_, i) => i !== fi) })}
                                          className="text-white/30 hover:text-red-400 transition-colors flex-shrink-0">
                                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                        </button>
                                      </div>
                                      <input type="text" value={feat.description} onChange={e => { const f = (section.features || []).map((x, i) => i === fi ? { ...x, description: e.target.value } : x); updateSection(index, { features: f }); }}
                                        className="w-full px-2 py-1 bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white/70 text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Description…" />
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* ── gallery ── */}
                              {section.type === 'gallery' && (
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between">
                                    <label className="text-xs text-white/40 uppercase tracking-wider">Images</label>
                                    <button hidden={locked} onClick={() => updateSection(index, { images: [...(section.images || []), { url: '', alt: '' }] })}
                                      className="text-xs text-primary hover:text-primary/70 transition-colors flex items-center gap-1">
                                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
                                      Add image
                                    </button>
                                  </div>
                                  {(section.images || []).map((img, ii) => (
                                    <div key={ii} className="p-2 rounded-lg bg-white/5 border border-white/10 space-y-1.5">
                                      <div className="flex gap-2 items-center">
                                        <span className="text-[10px] text-white/30 uppercase tracking-wider w-5 flex-shrink-0">{ii + 1}</span>
                                        <ReorderButtons hidden={locked} index={ii} count={(section.images || []).length} onMove={d => updateSection(index, { images: moveArrayItem(section.images || [], ii, d) })} />
                                        <button hidden={locked} onClick={() => updateSection(index, { images: (section.images || []).filter((_, i) => i !== ii) })}
                                          className="ml-auto text-white/30 hover:text-red-400 transition-colors flex-shrink-0">
                                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                        </button>
                                      </div>
                                      <ImageUploadInput
                                        label=""
                                        value={img.url}
                                        onChange={url => { const imgs = (section.images || []).map((x, i) => i === ii ? { ...x, url } : x); updateSection(index, { images: imgs }); }}
                                        compact
                                        placeholder="Image URL"
                                      />
                                      <div className="grid grid-cols-2 gap-1.5">
                                        <input type="text" value={img.alt} onChange={e => { const imgs = (section.images || []).map((x, i) => i === ii ? { ...x, alt: e.target.value } : x); updateSection(index, { images: imgs }); }}
                                          className="px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Alt text" />
                                        <input type="text" value={img.keyword || ''} onChange={e => { const imgs = (section.images || []).map((x, i) => i === ii ? { ...x, keyword: e.target.value } : x); updateSection(index, { images: imgs }); }}
                                          className="px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Pexels keyword" />
                                      </div>
                                      <input type="text" value={img.linkUrl || ''} onChange={e => { const imgs = (section.images || []).map((x, i) => i === ii ? { ...x, linkUrl: e.target.value || undefined } : x); updateSection(index, { images: imgs }); }}
                                        className="w-full px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Links to (optional) https://…" />
                                      <input type="text" value={img.caption || ''} onChange={e => { const imgs = (section.images || []).map((x, i) => i === ii ? { ...x, caption: e.target.value } : x); updateSection(index, { images: imgs }); }}
                                        className="w-full px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Caption (optional)" />
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* ── image-block ── */}
                              {section.type === 'image-block' && (
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between">
                                    <label className="text-xs text-white/40 uppercase tracking-wider">Images</label>
                                    {(section.images || []).length < 4 && (
                                      <button hidden={locked} onClick={() => updateSection(index, { images: [...(section.images || []), { url: '', alt: '' }] })}
                                        className="text-xs text-primary hover:text-primary/70 transition-colors flex items-center gap-1">
                                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
                                        Add image
                                      </button>
                                    )}
                                  </div>
                                  <p className="text-[10px] text-white/30">1 image = full width &middot; 2 = side by side &middot; 4 = 2&times;2 grid. No padding between images.</p>
                                  {(section.images || []).map((img, ii) => (
                                    <div key={ii} className="p-2 rounded-lg bg-white/5 border border-white/10 space-y-1.5">
                                      <div className="flex gap-2 items-center">
                                        <span className="text-[10px] text-white/30 uppercase tracking-wider w-5 flex-shrink-0">{ii + 1}</span>
                                        <ReorderButtons hidden={locked} index={ii} count={(section.images || []).length} onMove={d => updateSection(index, { images: moveArrayItem(section.images || [], ii, d) })} />
                                        <button hidden={locked} onClick={() => updateSection(index, { images: (section.images || []).filter((_, i) => i !== ii) })}
                                          className="ml-auto text-white/30 hover:text-red-400 transition-colors flex-shrink-0">
                                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                        </button>
                                      </div>
                                      <ImageUploadInput
                                        label=""
                                        value={img.url}
                                        onChange={url => { const imgs = (section.images || []).map((x, i) => i === ii ? { ...x, url } : x); updateSection(index, { images: imgs }); }}
                                        compact
                                        placeholder="Image URL"
                                      />
                                      <div className="grid grid-cols-2 gap-1.5">
                                        <input type="text" value={img.alt} onChange={e => { const imgs = (section.images || []).map((x, i) => i === ii ? { ...x, alt: e.target.value } : x); updateSection(index, { images: imgs }); }}
                                          className="px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Alt text" />
                                        <input type="text" value={img.keyword || ''} onChange={e => { const imgs = (section.images || []).map((x, i) => i === ii ? { ...x, keyword: e.target.value } : x); updateSection(index, { images: imgs }); }}
                                          className="px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Pexels keyword" />
                                      </div>
                                      <input type="text" value={img.linkUrl || ''} onChange={e => { const imgs = (section.images || []).map((x, i) => i === ii ? { ...x, linkUrl: e.target.value || undefined } : x); updateSection(index, { images: imgs }); }}
                                        className="w-full px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Links to (optional) https://…" />
                                    </div>
                                  ))}
                                  <input type="text" value={section.subheading || ''} onChange={e => updateSection(index, { subheading: e.target.value })}
                                    className="w-full px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Caption below the block (optional)" />
                                </div>
                              )}

                              {/* ── pricing-table ── */}
                              {section.type === 'pricing-table' && (
                                <div className="space-y-3">
                                  <div className="flex items-center justify-between">
                                    <label className="text-xs text-white/40 uppercase tracking-wider">Plans</label>
                                    <button hidden={locked} onClick={() => updateSection(index, { plans: [...(section.plans || []), { name: 'New Plan', price: '$0', features: [], buttonText: 'Get Started' }] })}
                                      className="text-xs text-primary hover:text-primary/70 transition-colors flex items-center gap-1">
                                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
                                      Add plan
                                    </button>
                                  </div>
                                  {(section.plans || []).map((plan, pi) => (
                                    <div key={pi} className="p-3 rounded-lg bg-white/5 border border-white/10 space-y-2">
                                      <div className="flex items-center justify-between">
                                        <span className="text-xs font-bold text-white/60">Plan {pi + 1}</span>
                                        <div className="flex items-center gap-2">
                                          <label hidden={locked} className="flex items-center gap-1 text-xs text-white/40 cursor-pointer">
                                            <input type="checkbox" checked={plan.highlighted || false} onChange={e => { const p = (section.plans || []).map((x, i) => i === pi ? { ...x, highlighted: e.target.checked } : x); updateSection(index, { plans: p }); }} className="accent-primary" />
                                            Highlighted
                                          </label>
                                          <ReorderButtons hidden={locked} index={pi} count={(section.plans || []).length} onMove={d => updateSection(index, { plans: moveArrayItem(section.plans || [], pi, d) })} />
                                          <button hidden={locked} onClick={() => updateSection(index, { plans: (section.plans || []).filter((_, i) => i !== pi) })}
                                            className="text-white/30 hover:text-red-400 transition-colors">
                                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                          </button>
                                        </div>
                                      </div>
                                      <div className="grid grid-cols-3 gap-2">
                                        <input type="text" value={plan.name} onChange={e => { const p = (section.plans || []).map((x, i) => i === pi ? { ...x, name: e.target.value } : x); updateSection(index, { plans: p }); }}
                                          className="px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Name" />
                                        <input type="text" value={plan.price} onChange={e => { const p = (section.plans || []).map((x, i) => i === pi ? { ...x, price: e.target.value } : x); updateSection(index, { plans: p }); }}
                                          className="px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="$29" />
                                        <input type="text" value={plan.period || ''} onChange={e => { const p = (section.plans || []).map((x, i) => i === pi ? { ...x, period: e.target.value } : x); updateSection(index, { plans: p }); }}
                                          className="px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="/mo" />
                                      </div>
                                      <div className="grid grid-cols-2 gap-2">
                                        <input type="text" value={plan.buttonText || ''} onChange={e => { const p = (section.plans || []).map((x, i) => i === pi ? { ...x, buttonText: e.target.value } : x); updateSection(index, { plans: p }); }}
                                          className="px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Button text" />
                                        <div>
                                          <input type="text" value={plan.buttonUrl || ''} onChange={e => { const p = (section.plans || []).map((x, i) => i === pi ? { ...x, buttonUrl: e.target.value } : x); updateSection(index, { plans: p }); }}
                                            className="w-full px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Button URL" />
                                          <UrlWarning url={plan.buttonUrl} />
                                        </div>
                                      </div>
                                      <div className="space-y-1">
                                        <div className="flex items-center justify-between">
                                          <span className="text-[11px] text-white/30">Features</span>
                                          <button hidden={locked} onClick={() => { const p = (section.plans || []).map((x, i) => i === pi ? { ...x, features: [...x.features, ''] } : x); updateSection(index, { plans: p }); }}
                                            className="text-[11px] text-primary/60 hover:text-primary transition-colors">+ feature</button>
                                        </div>
                                        {plan.features.map((feat, fii) => (
                                          <div key={fii} className="flex gap-1 items-center">
                                            <input type="text" value={feat} onChange={e => { const p = (section.plans || []).map((x, i) => i === pi ? { ...x, features: x.features.map((f, fi) => fi === fii ? e.target.value : f) } : x); updateSection(index, { plans: p }); }}
                                              className="flex-1 px-2 py-0.5 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Feature…" />
                                            <button hidden={locked} onClick={() => { const p = (section.plans || []).map((x, i) => i === pi ? { ...x, features: x.features.filter((_, fi) => fi !== fii) } : x); updateSection(index, { plans: p }); }}
                                              className="text-white/20 hover:text-red-400 transition-colors flex-shrink-0">
                                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                            </button>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* ── columns ── */}
                              {section.type === 'columns' && (
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between">
                                    <label className="text-xs text-white/40 uppercase tracking-wider">Columns</label>
                                    <button hidden={locked} onClick={() => updateSection(index, { columns: [...(section.columns || []), { heading: '', text: '' }] })}
                                      className="text-xs text-primary hover:text-primary/70 transition-colors flex items-center gap-1">
                                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
                                      Add column
                                    </button>
                                  </div>
                                  {(section.columns || []).map((col, ci) => (
                                    <div key={ci} className="p-2 rounded-lg bg-white/5 border border-white/10 space-y-1.5">
                                      <div className="flex items-center justify-between">
                                        <span className="text-[11px] text-white/30">Col {ci + 1}</span>
                                        <div className="flex items-center gap-1">
                                          <ReorderButtons hidden={locked} index={ci} count={(section.columns || []).length} onMove={d => updateSection(index, { columns: moveArrayItem(section.columns || [], ci, d) })} />
                                          <button hidden={locked} onClick={() => updateSection(index, { columns: (section.columns || []).filter((_, i) => i !== ci) })}
                                          className="text-white/30 hover:text-red-400 transition-colors">
                                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                          </button>
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <IconPicker
                                          iconName={col.iconName}
                                          icon={col.icon}
                                          onChange={upd => { const c = (section.columns || []).map((x, i) => i === ci ? { ...x, ...upd } : x); updateSection(index, { columns: c }); }}
                                        />
                                        <input type="text" value={col.heading || ''} onChange={e => { const c = (section.columns || []).map((x, i) => i === ci ? { ...x, heading: e.target.value } : x); updateSection(index, { columns: c }); }}
                                          className="flex-1 px-0 py-1 bg-transparent border-0 border-b border-white/10 text-white text-xs font-bold focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Column heading" />
                                      </div>
                                      <textarea value={col.text || ''} onChange={e => { const c = (section.columns || []).map((x, i) => i === ci ? { ...x, text: e.target.value } : x); updateSection(index, { columns: c }); }} rows={2}
                                        className="w-full px-2 py-1 bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white/70 text-xs focus:outline-none focus:border-primary transition-colors resize-none placeholder-white/20" placeholder="Column text…" />
                                      <ImageUploadInput
                                        label=""
                                        value={col.imageUrl || ''}
                                        onChange={url => { const c = (section.columns || []).map((x, i) => i === ci ? { ...x, imageUrl: url } : x); updateSection(index, { columns: c }); }}
                                        compact
                                        placeholder="Column image URL (optional)"
                                      />
                                      {col.imageUrl && (
                                        <input type="text" value={col.imageLinkUrl || ''} onChange={e => { const c = (section.columns || []).map((x, i) => i === ci ? { ...x, imageLinkUrl: e.target.value || undefined } : x); updateSection(index, { columns: c }); }}
                                          className="w-full px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Image links to (optional) https://…" />
                                      )}
                                      <div className="grid grid-cols-2 gap-2">
                                        <input type="text" value={col.buttonText || ''} onChange={e => { const c = (section.columns || []).map((x, i) => i === ci ? { ...x, buttonText: e.target.value } : x); updateSection(index, { columns: c }); }}
                                          className="px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Button text" />
                                        <div>
                                          <input type="text" value={col.buttonUrl || ''} onChange={e => { const c = (section.columns || []).map((x, i) => i === ci ? { ...x, buttonUrl: e.target.value } : x); updateSection(index, { columns: c }); }}
                                            className="w-full px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="https://…" />
                                          <UrlWarning url={col.buttonUrl} />
                                        </div>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* ── social-links (also the footer's icon row) ── */}
                              {(section.type === 'social-links' || section.type === 'footer') && (
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between">
                                    <label className="text-xs text-white/40 uppercase tracking-wider">Social Links</label>
                                    <datalist id="emlet-social-platforms">
                                      {['Instagram', 'X', 'LinkedIn', 'Facebook', 'TikTok', 'YouTube', 'Pinterest', 'Threads', 'Bluesky', 'Spotify', 'WhatsApp', 'Discord', 'GitHub', 'Dribbble', 'Behance', 'Medium', 'Website', 'Email'].map(p => <option key={p} value={p} />)}
                                    </datalist>
                                    <button hidden={locked} onClick={() => updateSection(index, { socialLinks: [...(section.socialLinks || []), { platform: '', url: '' }] })}
                                      className="text-xs text-primary hover:text-primary/70 transition-colors flex items-center gap-1">
                                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
                                      Add link
                                    </button>
                                  </div>
                                  {(section.socialLinks || []).map((link, li) => (
                                    <div key={li} className="space-y-1.5 p-2 rounded-lg bg-white/5 border border-white/10">
                                      <div className="flex gap-2 items-center">
                                        <input type="text" value={link.platform} onChange={e => { const sl = (section.socialLinks || []).map((x, i) => i === li ? { ...x, platform: e.target.value } : x); updateSection(index, { socialLinks: sl }); }}
                                          className="w-1/3 px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Instagram" list="emlet-social-platforms" />
                                        <div className="flex-1">
                                          <input type="text" value={link.url} onChange={e => { const sl = (section.socialLinks || []).map((x, i) => i === li ? { ...x, url: e.target.value } : x); updateSection(index, { socialLinks: sl }); }}
                                            className="w-full px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-xs focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="https://…" />
                                          <UrlWarning url={link.url} />
                                        </div>
                                        <ReorderButtons hidden={locked} index={li} count={(section.socialLinks || []).length} onMove={d => updateSection(index, { socialLinks: moveArrayItem(section.socialLinks || [], li, d) })} />
                                        <button hidden={locked} onClick={() => updateSection(index, { socialLinks: (section.socialLinks || []).filter((_, i) => i !== li) })}
                                          className="text-white/30 hover:text-red-400 transition-colors flex-shrink-0">
                                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                        </button>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <span className="text-[10px] text-white/30 uppercase tracking-wider w-10 flex-shrink-0">Icon</span>
                                        <ImageUploadInput
                                          label=""
                                          value={link.iconUrl || ''}
                                          onChange={url => { const sl = (section.socialLinks || []).map((x, i) => i === li ? { ...x, iconUrl: url } : x); updateSection(index, { socialLinks: sl }); }}
                                          compact
                                          placeholder="Upload or paste icon URL"
                                        />
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* ── divider: optional centered label ── */}
                              {section.type === 'divider' && (
                                <div>
                                  <label className="block text-xs font-medium text-white/65 mb-1.5">Label <span className="normal-case text-white/20 font-normal">(optional, shown centered under the rule)</span></label>
                                  <input type="text" value={section.text || ''} onChange={e => updateSection(index, { text: e.target.value })}
                                    className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="e.g. OR, AND MORE…" />
                                </div>
                              )}

                              {/* ── footer ── */}
                              {section.type === 'footer' && (
                                <>
                                  <ImageUploadInput
                                    label="Logo URL (optional)"
                                    value={section.logoUrl || ''}
                                    onChange={url => updateSection(index, { logoUrl: url })}
                                    onRemove={section.logoUrl ? () => updateSection(index, { logoUrl: '' }) : undefined}
                                  />
                                  <div>
                                    <label className="block text-xs font-medium text-white/65 mb-1.5">Footer Text</label>
                                    <textarea value={section.text || ''} onChange={e => updateSection(index, { text: e.target.value })} rows={2}
                                      className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors resize-none placeholder-white/20" placeholder="Company Name · 123 Street, City" />
                                  </div>
                                  {/* Extra link Button Text/URL fields are rendered by the common block below */}
                                  <div>
                                    <label className="block text-xs font-medium text-white/65 mb-1.5">Unsubscribe URL</label>
                                    <input type="text" value={section.unsubscribeUrl || ''} onChange={e => updateSection(index, { unsubscribeUrl: e.target.value })}
                                      className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="https://yourapp.com/unsubscribe" />
                                    <UrlWarning url={section.unsubscribeUrl} />
                                    <p className="text-[11px] text-white/25 mt-1">Leave blank to use your ESP's merge tag</p>
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-white/65 mb-1.5">Manage preferences link <span className="normal-case text-white/20 font-normal">(optional)</span></label>
                                    <input type="text" value={section.preferencesUrl || ''} onChange={e => updateSection(index, { preferencesUrl: e.target.value || undefined })}
                                      className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder="Your email tool's preferences link" />
                                    <UrlWarning url={section.preferencesUrl} />
                                    <p className="text-[11px] text-white/25 mt-1">Shown before Unsubscribe, so readers can get fewer emails instead of none.</p>
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-white/65 mb-1.5">Copyright line</label>
                                    <input type="text" value={section.copyright || ''} onChange={e => updateSection(index, { copyright: e.target.value || undefined })}
                                      className="w-full px-2.5 py-1.5 text-sm bg-surface rounded-md border border-white/15 focus:ring-2 focus:ring-primary/15 text-white focus:outline-none focus:border-primary transition-colors placeholder-white/20" placeholder={`© ${new Date().getFullYear()} Your company. All rights reserved.`} />
                                  </div>
                                </>
                              )}



                              {/* ── Layout, spacing & wording ── */}
                              <details className="pt-3 mt-1 border-t border-white/10 group">
                                <summary className="cursor-pointer select-none text-xs text-white/40 uppercase tracking-wider list-none flex items-center gap-1.5">
                                  <ChevronRightIcon className="size-3.5 transition-transform group-open:rotate-90" />
                                  {locked ? 'Links & wording' : 'Layout, spacing & wording'}
                                </summary>
                                <div className="mt-3 grid grid-cols-2 gap-3">
                                  <LayoutNumber label="Space above (px)" value={section.spacing?.top} placeholder="default" max={200}
                                    onChange={v => updateSection(index, { spacing: nextSpacing(section.spacing, 'top', v) })} />
                                  <LayoutNumber label="Space below (px)" value={section.spacing?.bottom} placeholder="default" max={200}
                                    onChange={v => updateSection(index, { spacing: nextSpacing(section.spacing, 'bottom', v) })} />

                                  {['hero', 'content', 'cta', 'announcement', 'quote'].includes(section.type) && (
                                    <LayoutSelect label="Text alignment" value={section.align}
                                      options={[{ value: '', label: 'Style default' }, { value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }, { value: 'right', label: 'Right' }]}
                                      onChange={align => updateSection(index, { align })} />
                                  )}

                                  {section.type === 'hero' && (section.imageUrl || supportsField('hero', 'image')) && (
                                    <>
                                      <LayoutNumber label="Image max width (px)" value={section.imageMaxWidth} placeholder="520" min={40} max={600} onChange={v => updateSection(index, { imageMaxWidth: v })} />
                                      <LayoutText label="Image links to" value={section.imageLinkUrl} placeholder="https://…" wide onChange={v => updateSection(index, { imageLinkUrl: v })} />
                                    </>
                                  )}

                                  {section.type === 'image-text' && (
                                    <>
                                      <LayoutNumber label="Image width (% of row)" value={section.imageWidthPercent} placeholder="45" min={15} max={75} onChange={v => updateSection(index, { imageWidthPercent: v })} />
                                      <LayoutText label="Image links to" value={section.imageLinkUrl} placeholder="https://…" wide onChange={v => updateSection(index, { imageLinkUrl: v })} />
                                    </>
                                  )}

                                  {(section.type === 'header' || section.type === 'footer') && (
                                    <>
                                      <LayoutNumber label="Logo height (px)" value={section.logoHeight} placeholder={section.type === 'header' ? '40' : '28'} min={12} max={160} onChange={v => updateSection(index, { logoHeight: v })} />
                                      <LayoutText label="Logo links to" value={section.logoLinkUrl} placeholder="https://yoursite.com" wide onChange={v => updateSection(index, { logoLinkUrl: v })} />
                                    </>
                                  )}

                                  {section.type === 'footer' && (
                                    <>
                                      <LayoutText label="Unsubscribe line" value={section.unsubscribeText} placeholder="Don't want these emails?" hint="Leave empty for the default. Your ESP's unsubscribe link is added after it." onChange={v => updateSection(index, { unsubscribeText: v })} />
                                      <LayoutText label="Unsubscribe link text" value={section.unsubscribeLinkText} placeholder="Unsubscribe" onChange={v => updateSection(index, { unsubscribeLinkText: v })} />
                                    </>
                                  )}

                                  {(section.type === 'gallery' || section.type === 'image-block') && (
                                    <LayoutNumber label="Gap between images (px)" value={section.imageGap} placeholder={section.type === 'gallery' ? '8' : '0'} max={60} onChange={v => updateSection(index, { imageGap: v })} />
                                  )}
                                  {section.type === 'gallery' && (
                                    <LayoutToggle label="Show each image's alt text under it" value={section.showImageAlt} onChange={v => updateSection(index, { showImageAlt: v })} />
                                  )}

                                  {section.type === 'columns' && (
                                    <LayoutNumber label="Column image size (px)" value={section.columnImageSize} placeholder="80" min={24} max={300} onChange={v => updateSection(index, { columnImageSize: v })} />
                                  )}

                                  {(section.type === 'social-links' || (section.type === 'footer' && !!section.socialLinks?.length)) && (
                                    <>
                                      <LayoutSelect label="Social icons" value={section.socialIconStyle}
                                        options={[{ value: '', label: 'Line, in the text colour' }, { value: 'color', label: 'Full-colour app icons' }]}
                                        onChange={socialIconStyle => updateSection(index, { socialIconStyle })} />
                                      <LayoutNumber label="Icon size (px)" value={section.socialIconSize} placeholder={section.type === 'footer' ? '18' : section.socialIconStyle === 'color' ? '28' : '22'} min={16} max={80} onChange={v => updateSection(index, { socialIconSize: v })} />
                                    </>
                                  )}

                                  {(section.type === 'testimonial' || section.type === 'testimonials') && (
                                    <>
                                      <LayoutNumber label="Photo size (px)" value={section.avatarSize} placeholder={section.type === 'testimonial' ? '56' : '36'} min={24} max={120} onChange={v => updateSection(index, { avatarSize: v })} />
                                      <LayoutSelect label="Photo shape" value={section.avatarShape}
                                        options={[{ value: '', label: 'Circle' }, { value: 'square', label: 'Square' }]}
                                        onChange={avatarShape => updateSection(index, { avatarShape })} />
                                    </>
                                  )}
                                  {section.type === 'testimonials' && (
                                    <LayoutToggle label="Show star ratings" value={section.showRatings} onChange={v => updateSection(index, { showRatings: v })} />
                                  )}
                                  {(section.type === 'testimonial' || section.type === 'testimonials' || section.type === 'quote') && (
                                    <LayoutToggle label="Add quote marks around the quote automatically" value={section.quoteMarks} onChange={v => updateSection(index, { quoteMarks: v })} />
                                  )}
                                  {section.type === 'quote' && (
                                    <LayoutToggle label="Dash before the author's name" value={section.authorDash} onChange={v => updateSection(index, { authorDash: v })} />
                                  )}

                                  {section.type === 'pricing-table' && (
                                    <>
                                      <LayoutText label="Highlighted plan label" value={section.recommendedLabel} placeholder="Recommended" onChange={v => updateSection(index, { recommendedLabel: v })} />
                                      <div>
                                        <label className={layoutLabelCls}>Marker before each feature</label>
                                        <input type="text" value={section.featureMarker ?? ''} placeholder="✓" onChange={e => updateSection(index, { featureMarker: e.target.value })} className={layoutInputCls} />
                                        <button type="button" onClick={() => updateSection(index, { featureMarker: undefined })} className="text-[10px] text-white/30 hover:text-white/60 mt-1">use default</button>
                                        <button type="button" onClick={() => updateSection(index, { featureMarker: '' })} className="text-[10px] text-white/30 hover:text-white/60 mt-1 ml-3">none</button>
                                      </div>
                                    </>
                                  )}

                                  {section.type === 'code-block' && (
                                    <LayoutSelect label="Code theme" value={section.codeTheme}
                                      options={[{ value: '', label: 'Auto (from style)' }, { value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }, { value: 'dracula', label: 'Dracula' }]}
                                      onChange={codeTheme => updateSection(index, { codeTheme })} />
                                  )}
                                </div>
                              </details>

                              {/* ── Color overrides ── */}
                              {section.type !== 'divider' && (
                                <details className="pt-3 mt-1 border-t border-white/10 group">
                                  <summary className="cursor-pointer select-none text-xs text-white/40 uppercase tracking-wider list-none flex items-center gap-1.5">
                                    <ChevronRightIcon className="size-3.5 transition-transform group-open:rotate-90" />
                                    Block defaults <span className="normal-case text-white/20 font-normal">(background, text, accent)</span>
                                  </summary>
                                  <p className="text-[11px] text-white/30 mt-2 mb-3">
                                    Starting colors for the whole block. To style one heading, button, card or icon on its own, click it in the preview.
                                  </p>
                                  <div className="grid grid-cols-3 gap-2">
                                    <div>
                                      <label className="block text-[10px] text-white/30 mb-1 uppercase tracking-wider">Background</label>
                                      <div className="flex items-center gap-1.5">
                                        <input
                                          type="color"
                                          value={section.backgroundColor || '#ffffff'}
                                          onChange={e => updateSection(index, { backgroundColor: e.target.value, backgroundGradient: undefined })}
                                          className="w-7 h-7 rounded cursor-pointer border border-white/20 bg-transparent p-0.5 flex-shrink-0"
                                        />
                                        <input
                                          type="text"
                                          value={section.backgroundColor || ''}
                                          onChange={e => updateSection(index, { backgroundColor: e.target.value || undefined, backgroundGradient: undefined })}
                                          className="flex-1 min-w-0 px-1.5 py-1 bg-white/5 border border-white/10 rounded text-white text-[11px] font-mono focus:outline-none focus:border-primary transition-colors placeholder-white/20"
                                          placeholder="default"
                                        />
                                      </div>
                                      {/* Gradients are no longer offered (Outlook drops them). An older block that still has one can clear it here. */}
                                      {section.backgroundGradient && (
                                        <button
                                          type="button"
                                          onClick={() => updateSection(index, { backgroundGradient: undefined })}
                                          className="mt-1.5 text-[11px] text-white/30 hover:text-red-400 transition-colors"
                                        >
                                          Remove gradient
                                        </button>
                                      )}
                                    </div>
                                    <div>
                                      <label className="block text-[10px] text-white/30 mb-1 uppercase tracking-wider">Text</label>
                                      <div className="flex items-center gap-1.5">
                                        <input
                                          type="color"
                                          value={section.textColor || '#000000'}
                                          onChange={e => updateSection(index, { textColor: e.target.value })}
                                          className="w-7 h-7 rounded cursor-pointer border border-white/20 bg-transparent p-0.5 flex-shrink-0"
                                        />
                                        <input
                                          type="text"
                                          value={section.textColor || ''}
                                          onChange={e => updateSection(index, { textColor: e.target.value || undefined })}
                                          className="flex-1 min-w-0 px-1.5 py-1 bg-white/5 border border-white/10 rounded text-white text-[11px] font-mono focus:outline-none focus:border-primary transition-colors placeholder-white/20"
                                          placeholder="default"
                                        />
                                      </div>
                                    </div>
                                    {!['gallery', 'image-block', 'code-block'].includes(section.type) ? (
                                      <div>
                                        <label className="block text-[10px] text-white/30 mb-1 uppercase tracking-wider">Accent <span className="normal-case text-white/20">(buttons, labels)</span></label>
                                        <div className="flex items-center gap-1.5">
                                          <input
                                            type="color"
                                            value={section.buttonColor || DEFAULT_PRIMARY_COLOR}
                                            onChange={e => updateSection(index, { buttonColor: e.target.value })}
                                            className="w-7 h-7 rounded cursor-pointer border border-white/20 bg-transparent p-0.5 flex-shrink-0"
                                          />
                                          <input
                                            type="text"
                                            value={section.buttonColor || ''}
                                            onChange={e => updateSection(index, { buttonColor: e.target.value || undefined })}
                                            className="flex-1 min-w-0 px-1.5 py-1 bg-white/5 border border-white/10 rounded text-white text-[11px] font-mono focus:outline-none focus:border-primary transition-colors placeholder-white/20"
                                            placeholder="default"
                                          />
                                        </div>
                                      </div>
                                    ) : (
                                      <div />
                                    )}
                                  </div>
                                  {(section.backgroundColor || section.textColor || section.buttonColor || section.backgroundGradient) && (
                                    <button
                                      onClick={() => updateSection(index, { backgroundColor: undefined, textColor: undefined, buttonColor: undefined, backgroundGradient: undefined })}
                                      className="mt-2 text-[11px] text-white/30 hover:text-red-400 transition-colors"
                                    >
                                      Reset to defaults
                                    </button>
                                  )}
                                </details>
                              )}

                              {/* ── Borders & effects ── */}
                              <details hidden={locked} className="pt-3 mt-1 border-t border-white/10 group" open={!!section.border}>
                                <summary className="cursor-pointer select-none text-xs text-white/40 uppercase tracking-wider list-none flex items-center gap-1.5">
                                  <ChevronRightIcon className="size-3.5 transition-transform group-open:rotate-90" />
                                  Borders &amp; effects
                                  {section.border && <span className="normal-case text-primary/60 font-normal">· customised</span>}
                                </summary>
                                <div className="mt-3">
                                  <BorderControls
                                    value={section.border}
                                    onChange={border => updateSection(index, { border })}
                                    allowOutline
                                    onApplyToAll={() => applyBorderToAllSections(section.border)}
                                  />
                                </div>
                              </details>

                            </div>
                          )}
                    </div>
                  ))}
                </div>
              );
            })() : editedEmail ? (
              <div key="settings" className="animate-in fade-in-0 duration-200">
                <div className="sticky top-0 z-10 border-b border-white/10 bg-surface/95 px-4 py-3 backdrop-blur">
                  <p className="text-sm font-semibold text-white">Email settings</p>
                  <p className="text-[11px] text-muted-foreground">Select a block on the canvas or in Layers to edit it.</p>
                </div>
                <div className="space-y-4 p-4">
                  {/* Brand kit: the logo, colours and fonts saved on this email's brand */}
                  {brandKit ? (() => {
                    const kitHeading = resolveFontName(brandKit.headingFont);
                    const kitBody = resolveFontName(brandKit.bodyFont);
                    const kitPairing = kitHeading || kitBody ? { heading: kitHeading ?? kitBody!, body: kitBody ?? kitHeading! } : null;
                    const usingKitFonts = !!kitPairing && resolveFontName(editedEmail.fontPairing?.heading) === kitPairing.heading && resolveFontName(editedEmail.fontPairing?.body) === kitPairing.body;
                    return (
                      <div className="rounded-lg border border-white/10 bg-white/5 p-4">
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <p className="text-xs font-medium text-white/65">Brand kit</p>
                          <a href="/dashboard?tab=brand" className="text-xs font-medium text-primary hover:underline">Edit</a>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md border border-white/10 bg-white">
                            {brandKit.logoUrl
                              ? <img src={brandKit.logoUrl} alt="" className="max-h-9 max-w-9 object-contain" />
                              : <span className="text-sm font-semibold text-neutral-500">{brandKit.name.charAt(0).toUpperCase()}</span>}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-white">{brandKit.name}</p>
                            <div className="mt-1 flex items-center gap-1.5">
                              {[brandKit.primaryColor, brandKit.secondaryColor, brandKit.backgroundColor].filter(Boolean).map((c, i) => (
                                <span key={i} className="size-4 rounded-full border border-white/20" style={{ backgroundColor: c! }} title={c!} />
                              ))}
                            </div>
                          </div>
                        </div>
                        <p className="mt-3 text-xs text-white/60">
                          {kitPairing
                            ? <>Fonts: <span className="font-medium text-white" style={{ fontFamily: fontFamilyCSS(kitPairing.heading) }}>{kitPairing.heading}</span> and <span className="font-medium text-white" style={{ fontFamily: fontFamilyCSS(kitPairing.body) }}>{kitPairing.body}</span></>
                            : 'No brand fonts saved yet. Add them in Edit to start every email in them.'}
                        </p>
                        {kitPairing && !usingKitFonts && !locked && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="mt-3 w-full"
                            onClick={() => {
                              setEditedEmail(prev => prev ? { ...prev, fontPairing: kitPairing, fontVariant: undefined } : prev);
                              setIsDirty(true);
                            }}
                          >
                            Use brand fonts in this email
                          </Button>
                        )}
                      </div>
                    );
                  })() : (
                    <div className="rounded-lg border border-dashed border-white/15 p-4 text-xs text-white/60">
                      This email has no brand. <a href="/dashboard?tab=brand" className="font-medium text-primary hover:underline">Set up a brand kit</a> with your logo, colours and fonts, and new emails start in them.
                    </div>
                  )}

                  {/* Subject Line */}
                  <div className="p-4 rounded-lg border border-white/10 bg-white/5 hover:border-white/20 transition-colors">
                    <label className="block text-xs font-medium text-white/65 mb-1.5">Subject Line</label>
                    <input
                      type="text"
                      value={editedEmail.subject || ''}
                      onChange={e => updateEmailField('subject', e.target.value)}
                      className="w-full px-0 py-1 bg-transparent border-0 text-white text-base font-semibold focus:outline-none focus:ring-0 placeholder-white/30"
                      placeholder="Enter subject line…"
                    />
                  </div>

                  {/* Preview Text */}
                  <div className="p-4 rounded-lg border border-white/10 bg-white/5 hover:border-white/20 transition-colors">
                    <label className="block text-xs font-medium text-white/65 mb-1.5">Preview Text</label>
                    <input
                      type="text"
                      value={editedEmail.previewText || ''}
                      onChange={e => updateEmailField('previewText', e.target.value)}
                      className="w-full px-0 py-1 bg-transparent border-0 text-white focus:outline-none focus:ring-0 placeholder-white/30"
                      placeholder="Enter preview text…"
                    />
                  </div>

                  {/* Font Picker: fonts stay as they are while the layout is locked */}
                  {!locked && (() => {
                    // Every font here is installed on Windows, Mac and iPhone, so it shows the same in Outlook, Gmail and Apple Mail.
                    const fontGroups: { category: FontCategory; label: string }[] = [
                      { category: 'sans-serif', label: 'Sans serif' },
                      { category: 'serif', label: 'Serif' },
                      { category: 'monospace', label: 'Monospace' },
                    ];
                    // Older emails may name a font that's no longer offered: show the safe font it now renders in.
                    const currentHeading = resolveFontName(editedEmail.fontPairing?.heading) ?? '';
                    const currentBody    = resolveFontName(editedEmail.fontPairing?.body)    ?? '';
                    const setPairing = (heading: string, body: string) => {
                      setEditedEmail(prev => prev ? { ...prev, fontPairing: { heading, body }, fontVariant: undefined } : prev);
                      setIsDirty(true);
                    };

                    // The style's own email-safe pair, which new emails start in.
                    const styleStart = styleStartFonts(email.design_style, editedEmail.fontVariant);
                    const styleStartName = styleStart.heading === styleStart.body ? styleStart.heading : `${styleStart.heading} + ${styleStart.body}`;
                    const defaultLabel = `Style default (${styleStartName})`;
                    const onStyleStart = currentHeading === styleStart.heading && currentBody === styleStart.body;
                    // Emails made before this change have no pairing and still use the style's web font: say so, and what Outlook and Gmail show.
                    const styleFonts = fontVariants[email.design_style] || fontVariants.minimalist;
                    const legacyFont = styleFonts?.[editedEmail.fontVariant ?? 0] ?? styleFonts?.[0];
                    const standIn = (stack: string | undefined) => outlookFontStack(stack, /serif/i.test((stack ?? '').replace(/sans-serif/gi, '')) ? 'serif' : 'sans-serif').split(',')[0].replace(/['"]/g, '').trim();
                    const legacyLabel = legacyFont ? `${legacyFont.label} (web font)` : 'Web font';
                    const legacyNote = legacyFont
                      ? (() => {
                          const h = standIn(legacyFont.headingFontFamily);
                          const b = standIn(legacyFont.fontFamily);
                          return `Outlook and Gmail show ${h === b ? h : `${h} and ${b}`} instead. Pick a font to fix it.`;
                        })()
                      : 'Outlook and Gmail show a standard font instead. Pick a font to fix it.';

                    const FontDropdown = ({
                      label, value, onSelect, isOpen, setIsOpen,
                    }: {
                      label: string;
                      value: string;
                      onSelect: (name: string) => void;
                      isOpen: boolean;
                      setIsOpen: (open: boolean) => void;
                    }) => (
                      <div>
                        <span className="block text-[11px] text-white/40 mb-1">{label}</span>
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setIsOpen(!isOpen)}
                            className="w-full flex items-center justify-between bg-black/30 border border-white/10 rounded px-2 py-1.5 text-xs text-white hover:border-white/30 focus:outline-none focus:border-white/30"
                          >
                            <span className="truncate" style={{ fontFamily: value ? fontFamilyCSS(value) : undefined }}>
                              {value || legacyLabel}
                            </span>
                            <svg className={`w-3.5 h-3.5 text-white/40 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                            </svg>
                          </button>
                          {isOpen && (
                            <>
                              <div className="fixed inset-0 z-10" onClick={() => setIsOpen(false)} />
                              <div className="absolute left-0 top-full mt-1 w-full max-h-[260px] bg-surface border border-white/20 rounded-lg shadow-2xl shadow-pure-black/50 overflow-y-auto z-20 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-white/20 hover:scrollbar-thumb-white/40 backdrop-blur-xl">
                                <button
                                  type="button"
                                  onClick={() => { onSelect(''); setIsOpen(false); }}
                                  className={`w-full px-3 py-2 text-left text-xs hover:bg-white/10 transition-colors border-b border-white/5 ${onStyleStart ? 'text-primary bg-primary-bright/10' : 'text-white/50'}`}
                                >
                                  {defaultLabel}
                                </button>
                                {fontGroups.map(group => (
                                  <div key={group.category}>
                                    <p className="px-3 pt-2.5 pb-1 text-[10px] font-medium uppercase tracking-wider text-white/40">{group.label}</p>
                                    {Object.entries(FONT_REGISTRY).filter(([, def]) => def.category === group.category).map(([name, def]) => (
                                      <button
                                        key={name}
                                        type="button"
                                        onClick={() => { onSelect(name); setIsOpen(false); }}
                                        className={`w-full px-3 py-2 text-left hover:bg-white/10 transition-colors ${value === name ? 'text-primary bg-primary-bright/10' : 'text-white'}`}
                                      >
                                        <span className="block text-sm" style={{ fontFamily: fontFamilyCSS(name) }}>{name}</span>
                                        {def.note && <span className="block text-[10px] text-white/40">{def.note}</span>}
                                      </button>
                                    ))}
                                  </div>
                                ))}
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    );

                    return (
                      <div className="p-4 rounded-lg border border-white/10 bg-white/5 space-y-3">
                        <div>
                          <label className="block text-xs font-medium text-white/65">Fonts</label>
                          <p className="mt-1 flex items-start gap-1.5 text-[11px] leading-snug text-white/50">
                            <svg className="mt-px size-3 shrink-0 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                            </svg>
                            <span>Every font in this list works in Outlook, Gmail and Apple Mail. Android phones show their own similar font.</span>
                          </p>
                        </div>
                        <FontDropdown
                          label="Heading"
                          value={currentHeading}
                          onSelect={name => name ? setPairing(name, currentBody || name) : setPairing(styleStart.heading, styleStart.body)}
                          isOpen={headingFontDropdownOpen}
                          setIsOpen={setHeadingFontDropdownOpen}
                        />
                        <FontDropdown
                          label="Body"
                          value={currentBody}
                          onSelect={name => name ? setPairing(currentHeading || name, name) : setPairing(styleStart.heading, styleStart.body)}
                          isOpen={bodyFontDropdownOpen}
                          setIsOpen={setBodyFontDropdownOpen}
                        />
                        {!(currentHeading || currentBody) && (
                          <p className="text-[11px] leading-snug text-amber-300/80">{legacyNote}</p>
                        )}
                        {!onStyleStart && (
                          <button
                            onClick={() => setPairing(styleStart.heading, styleStart.body)}
                            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-white transition-colors cursor-pointer"
                          >
                            <RotateCcwIcon className="size-3" />
                            Reset to {defaultLabel.charAt(0).toLowerCase() + defaultLabel.slice(1)}
                          </button>
                        )}
                      </div>
                    );
                  })()}

                  {/* Email frame (outer border, corners, shadow, top bar) */}
                  <details className="rounded-lg border border-white/10 bg-white/5 group" open={!!editedEmail.frame}>
                    <summary className="cursor-pointer select-none px-4 py-3 text-xs font-medium text-white/40 uppercase tracking-wider list-none flex items-center gap-1.5">
                      <ChevronRightIcon className="size-3.5 transition-transform group-open:rotate-90" />
                      Email frame
                      {editedEmail.frame && <span className="normal-case text-primary/60 font-normal">· customised</span>}
                    </summary>
                    <div className="px-4 pb-4">
                      <div className="grid grid-cols-2 gap-3 mb-4">
                        <div>
                          <label className={layoutLabelCls}>Page background</label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={/^#[0-9a-f]{6}$/i.test(editedEmail.frame?.pageColor || '') ? editedEmail.frame!.pageColor : (defaultColors?.bodyBg ?? '#ffffff')}
                              onChange={e => updateFrame(mergeFrame(editedEmail.frame, { pageColor: e.target.value }))}
                              className="w-7 h-7 rounded cursor-pointer border border-white/20 bg-transparent p-0.5 flex-shrink-0"
                            />
                            <input
                              type="text"
                              value={editedEmail.frame?.pageColor || ''}
                              placeholder="default"
                              onChange={e => updateFrame(mergeFrame(editedEmail.frame, { pageColor: e.target.value || undefined }))}
                              className={layoutInputCls}
                            />
                          </div>
                        </div>
                        <div>
                          <label className={layoutLabelCls}>Email background</label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={/^#[0-9a-f]{6}$/i.test(editedEmail.frame?.emailColor || '') ? editedEmail.frame!.emailColor : (defaultColors?.bodyBg ?? '#ffffff')}
                              onChange={e => updateFrame(mergeFrame(editedEmail.frame, { emailColor: e.target.value }))}
                              className="w-7 h-7 rounded cursor-pointer border border-white/20 bg-transparent p-0.5 flex-shrink-0"
                            />
                            <input
                              type="text"
                              value={editedEmail.frame?.emailColor || ''}
                              placeholder="default"
                              onChange={e => updateFrame(mergeFrame(editedEmail.frame, { emailColor: e.target.value || undefined }))}
                              className={layoutInputCls}
                            />
                          </div>
                        </div>
                        <LayoutNumber label="Email width (px)" value={editedEmail.frame?.width} placeholder="600" min={320} max={760}
                          onChange={v => updateFrame(mergeFrame(editedEmail.frame, { width: v }))} />
                      </div>
                      {!locked && <BorderControls value={editedEmail.frame} onChange={updateFrame} allowAccentBar />}
                    </div>
                  </details>
                </div>
              </div>
            ) : (
              <div className="space-y-3 p-4" aria-busy="true">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            )}
          </div>

            {/* AI Chat Panel - OVERLAY */}
            {aiChatOpen && (
              <>
                {/* Backdrop */}
                <div 
                  className="absolute inset-0 bg-pure-black/60 backdrop-blur-sm z-10 animate-in fade-in duration-300"
                  onClick={() => { if (!aiLoading) setAiChatOpen(false); }}
                />
                
                {/* AI Chat Overlay */}
                <div className="absolute inset-0 bg-black border-l border-white/10 z-20 animate-in slide-in-from-right duration-300">
                  <div className="h-full flex flex-col">
                    {/* Chat Header */}
                    <div className="p-4 border-b border-white/10">
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-lg font-bold text-white flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center">
                            <svg className="w-4 h-4 text-black" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8V4H8" />
                              <rect x="4" y="8" width="16" height="12" rx="2" strokeWidth={2} />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2 14h2" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 14h2" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13v2" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 13v2" />
                            </svg>
                          </div>
                          Leo
                        </h3>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Close"
                          onClick={() => { if (!aiLoading) setAiChatOpen(false); }}
                          disabled={aiLoading}
                        >
                          <svg className="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </Button>
                      </div>
                      <p className="text-xs text-white/60">
                        Want to change something? Just tell Leo, and he&apos;ll take care of it.
                      </p>
                    </div>

                    {/* Chat Messages */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-4">
                      {/* Welcome message (shown only before any messages) */}
                      {aiHistory.length === 0 && (
                        <>
                          <div className="flex gap-3">
                            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
                              <svg className="w-4 h-4 text-black" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8V4H8" />
                              <rect x="4" y="8" width="16" height="12" rx="2" strokeWidth={2} />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2 14h2" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 14h2" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13v2" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 13v2" />
                              </svg>
                            </div>
                            <div className="flex-1">
                              <div className="bg-white/5 rounded-lg p-3 border border-white/10">
                                <p className="text-sm text-white mb-2">
                                  Hi! Tell me how to improve your email. Try:
                                </p>
                                <ul className="space-y-1 text-xs text-white/70">
                                  <li>• Make the tone more casual</li>
                                  <li>• Shorten the content</li>
                                  <li>• Add urgency to the CTA</li>
                                  <li>• Rewrite for enterprise buyers</li>
                                </ul>
                              </div>
                            </div>
                          </div>

                          {/* Quick suggestions */}
                          <div className="space-y-2">
                            <p className="text-xs text-white/40 font-medium">Quick suggestions:</p>
                            {[
                              'Make it more professional',
                              'Make the CTA more urgent',
                              'Shorten all sections',
                              'Rewrite for a younger audience',
                            ].map((suggestion, i) => (
                              <button
                                key={i}
                                disabled={aiLoading}
                                onClick={() => {
                                  setAiMessage(suggestion);
                                  setTimeout(() => aiInputRef.current?.focus(), 50);
                                }}
                                className="w-full text-left px-3 py-2 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 hover:border-primary-bright/50 transition-all text-sm text-white/70 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                {suggestion}
                              </button>
                            ))}
                          </div>
                        </>
                      )}

                      {/* Chat history */}
                      {aiHistory.map((msg, i) => (
                        <div key={i} className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                          {msg.role === 'ai' && (
                            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
                              <svg className="w-4 h-4 text-black" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8V4H8" />
                              <rect x="4" y="8" width="16" height="12" rx="2" strokeWidth={2} />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2 14h2" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 14h2" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13v2" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 13v2" />
                              </svg>
                            </div>
                          )}
                          <div className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${
                            msg.role === 'user'
                              ? 'bg-primary-bright/10 border border-primary-bright/20 text-white ml-auto'
                              : msg.isUpgradeError
                              ? 'bg-red-500/10 border border-red-500/30 text-red-300'
                              : 'bg-white/5 border border-white/10 text-white/90'
                          }`}>
                            {msg.content}
                            {msg.isUpgradeError && (
                              <>
                                {' '}
                                <Link href="/#pricing" className="underline font-semibold text-red-200 hover:text-white transition-colors">
                                  Upgrade to Professional →
                                </Link>
                              </>
                            )}
                          </div>
                        </div>
                      ))}

                      {/* Loading indicator */}
                      {aiLoading && (
                        <div className="flex gap-3">
                          <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center flex-shrink-0 animate-pulse">
                            <svg className="w-4 h-4 text-black" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8V4H8" />
                              <rect x="4" y="8" width="16" height="12" rx="2" strokeWidth={2} />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2 14h2" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 14h2" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13v2" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 13v2" />
                            </svg>
                          </div>
                          <div className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:0ms]" />
                            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:150ms]" />
                            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:300ms]" />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Chat Input */}
                    <div className="p-4 border-t border-white/10">
                      {aiEditLocked ? (
                        <div className="px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-300">
                          You've used all your free AI actions this month —{' '}
                          <Link href="/#pricing" className="underline font-semibold text-red-200 hover:text-white transition-colors">
                            upgrade to Professional
                          </Link>{' '}
                          for unlimited use.
                        </div>
                      ) : (
                        <div className="flex gap-2">
                          <Input
                            ref={aiInputRef}
                            type="text"
                            value={aiMessage}
                            onChange={(e) => setAiMessage(e.target.value)}
                            placeholder="Describe what to change..."
                            disabled={aiLoading}
                            className="flex-1"
                            onKeyDown={async (e) => {
                              if (e.key === 'Enter' && aiMessage.trim() && !aiLoading) {
                                await handleAiEdit();
                              }
                            }}
                          />
                          <Button
                            size="icon"
                            aria-label="Send"
                            disabled={!aiMessage.trim() || aiLoading}
                            onClick={handleAiEdit}
                          >
                            {aiLoading ? (
                              <svg className="animate-spin" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                              </svg>
                            ) : (
                              <svg className="rotate-90" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                              </svg>
                            )}
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}
        </aside>
      </main>

      {/* Keyboard shortcuts */}
      <Dialog open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Keyboard shortcuts</DialogTitle>
            <DialogDescription>They work when you&apos;re not typing in a field.</DialogDescription>
          </DialogHeader>
          <dl className="divide-y divide-white/10 text-sm">
            {EDITOR_SHORTCUTS.map(([keys, what]) => (
              <div key={what} className="flex items-center justify-between gap-4 py-2">
                <dt className="text-white/80">{what}</dt>
                <dd className="flex shrink-0 gap-1">
                  {keys.map(k => (
                    <kbd key={k} className="min-w-6 rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-center font-sans text-[11px] text-white/70">{k}</kbd>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </DialogContent>
      </Dialog>


      <Dialog open={!!saveBlockDraft} onOpenChange={open => { if (!open) setSaveBlockDraft(null); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Save block</DialogTitle>
            <DialogDescription>Saved blocks show under Add block in every email, ready to reuse.</DialogDescription>
          </DialogHeader>
          <form onSubmit={e => { e.preventDefault(); saveBlock(); }} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="save-block-name">Name</Label>
              <Input
                id="save-block-name"
                autoFocus
                maxLength={80}
                value={saveBlockDraft?.name ?? ''}
                onChange={e => setSaveBlockDraft(prev => prev ? { ...prev, name: e.target.value } : prev)}
                placeholder="e.g. Shop footer"
              />
            </div>
            {saveBlockError && <p role="alert" className="text-sm text-destructive">{saveBlockError}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSaveBlockDraft(null)}>Cancel</Button>
              <Button type="submit" disabled={savingBlock || !saveBlockDraft?.name.trim()}>{savingBlock ? 'Saving…' : 'Save block'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!blockToForget}
        onClose={() => setBlockToForget(null)}
        title="Delete saved block?"
        description={<>&ldquo;{blockToForget?.name}&rdquo; will be removed from your saved blocks. Emails that already use it keep their copy.</>}
        confirmLabel="Delete"
        onConfirm={() => { if (blockToForget) forgetSavedBlock(blockToForget); setBlockToForget(null); }}
      />

      <ConfirmDialog
        open={leaveConfirmOpen}
        onClose={() => setLeaveConfirmOpen(false)}
        title="Leave without saving?"
        description="Your latest changes couldn't be saved. If you leave now, they'll be lost."
        confirmLabel="Leave anyway"
        cancelLabel="Stay"
        onConfirm={() => { setLeaveConfirmOpen(false); router.push('/dashboard'); }}
      />

      {toast && (
        <div
          key={toast.id}
          role="status"
          className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-md border border-border bg-popover px-4 py-2.5 text-sm text-popover-foreground shadow-lg animate-in fade-in-0 slide-in-from-bottom-2"
        >
          <span>{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => { const act = toast.onAction; setToast(null); act?.(); }}
            >
              {toast.actionLabel}
            </Button>
          )}
        </div>
      )}
    </div>
    </LayoutLockedContext.Provider>
  );
}
