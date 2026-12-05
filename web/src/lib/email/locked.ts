/**
 * Locked layout ("locked templates").
 *
 * When an email is locked, anyone editing it can change its words, links, photos and colours, but not its
 * structure: which blocks there are and in what order, how many items a list has, spacing, alignment, layouts,
 * sizes, borders, fonts, the email's width and any custom HTML. The editor hides the controls for those, and
 * every change, including AI edits, goes through keepLockedLayout so nothing slips past.
 *
 * It's a guard against accidental changes, not a permission: anyone who can edit the email can unlock it.
 */

import type { ElementStyle, EmailSection, FrameOverride, GeneratedEmail } from '@/lib/ai/claude';

/** Block fields that are layout, not content. Everything else on a block (text, links, photos, colours) can change. */
const LAYOUT_KEYS = [
  'type', 'align', 'heroLayout', 'spacing', 'layout', 'numbered', 'imagePosition', 'logoHeight', 'imageMaxWidth',
  'imageWidthPercent', 'columnImageSize', 'socialIconSize', 'avatarSize', 'avatarShape', 'imageGap', 'buttonFullWidth',
  'spacerHeight', 'border', 'tableHeader', 'codeTheme', 'showImageAlt', 'quoteMarks', 'authorDash', 'showRatings',
  'html', 'language', 'pollId', 'pollEmailId',
] as const satisfies ReadonlyArray<keyof EmailSection>;

/** List fields whose number of items is fixed while locked. */
const LIST_KEYS = [
  'testimonials', 'features', 'plans', 'images', 'stats', 'products', 'socialLinks', 'columns', 'pollOptions', 'tableRows',
] as const satisfies ReadonlyArray<keyof EmailSection>;

/** Element style fields that can change while locked. */
const STYLE_KEYS_OPEN = ['color', 'backgroundColor', 'bold', 'italic', 'underline'] as const satisfies ReadonlyArray<keyof ElementStyle>;

/** Frame fields that can change while locked (colours only). */
const FRAME_KEYS_OPEN = ['pageColor', 'emailColor', 'accentBarColor', 'color'] as const satisfies ReadonlyArray<keyof FrameOverride>;

/** The same number of items as `before`, taking each item from `after` where it has one. */
function sameLength<T>(before: T[] | undefined, after: T[] | undefined, item?: (b: T, a: T) => T): T[] | undefined {
  if (!before) return before;
  return before.map((b, i) => {
    const a = after?.[i];
    if (a === undefined || a === null) return b;
    return item ? item(b, a) : a;
  });
}

function lockedStyles(before: EmailSection['styles'], after: EmailSection['styles']): EmailSection['styles'] {
  const out: Record<string, ElementStyle> = {};
  for (const id of new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])) {
    const b = before?.[id] ?? {};
    const a = after?.[id] ?? {};
    const merged: Record<string, unknown> = { ...b };
    for (const k of STYLE_KEYS_OPEN) {
      if (a[k] === undefined) delete merged[k];
      else merged[k] = a[k];
    }
    if (Object.keys(merged).length) out[id] = merged as ElementStyle;
  }
  return Object.keys(out).length ? out : undefined;
}

function lockedSection(before: EmailSection, after: EmailSection): EmailSection {
  const out: Record<string, unknown> = { ...after };
  for (const k of LAYOUT_KEYS) {
    if (before[k] === undefined) delete out[k];
    else out[k] = before[k];
  }
  out.testimonials = sameLength(before.testimonials, after.testimonials);
  out.features = sameLength(before.features, after.features);
  out.plans = sameLength(before.plans, after.plans, (b, a) => ({ ...a, highlighted: b.highlighted, features: sameLength(b.features, a.features) ?? [] }));
  out.images = sameLength(before.images, after.images);
  out.stats = sameLength(before.stats, after.stats);
  out.products = sameLength(before.products, after.products);
  out.socialLinks = sameLength(before.socialLinks, after.socialLinks);
  out.columns = sameLength(before.columns, after.columns);
  out.pollOptions = sameLength(before.pollOptions, after.pollOptions);
  out.tableRows = sameLength(before.tableRows, after.tableRows, (b, a) => sameLength(b, a) ?? b);
  for (const k of LIST_KEYS) if (out[k] === undefined) delete out[k];
  out.styles = lockedStyles(before.styles, after.styles);
  if (out.styles === undefined) delete out.styles;
  return out as unknown as EmailSection;
}

function lockedFrame(before: FrameOverride | undefined, after: FrameOverride | undefined): FrameOverride | undefined {
  const out: Record<string, unknown> = { ...(before ?? {}) };
  for (const k of FRAME_KEYS_OPEN) {
    if (after?.[k] === undefined) delete out[k];
    else out[k] = after[k];
  }
  return Object.keys(out).length ? (out as FrameOverride) : undefined;
}

/**
 * `after` with the layout of `before` kept, when `before` is locked and `after` still is. Blocks are matched in
 * order by type, so an AI edit that adds, drops or moves blocks only changes the content of the ones that match.
 * Unlocking (after.locked false) and locking pass through unchanged.
 */
export function keepLockedLayout(before: GeneratedEmail, after: GeneratedEmail): GeneratedEmail {
  if (!before.locked || !after.locked) return after;
  let j = 0;
  const sections = before.sections.map((b) => {
    let k = j;
    while (k < after.sections.length && after.sections[k]?.type !== b.type) k++;
    if (k >= after.sections.length) return b;
    j = k + 1;
    return lockedSection(b, after.sections[k]);
  });
  const out: GeneratedEmail = { ...after, sections };
  const frame = lockedFrame(before.frame, after.frame);
  if (frame) out.frame = frame;
  else delete out.frame;
  if (before.fontVariant === undefined) delete out.fontVariant;
  else out.fontVariant = before.fontVariant;
  if (before.fontPairing === undefined) delete out.fontPairing;
  else out.fontPairing = before.fontPairing;
  return out;
}
