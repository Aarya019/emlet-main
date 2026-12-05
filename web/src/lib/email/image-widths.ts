/**
 * Sizes each image's width and height attributes to the space it is shown in.
 *
 * Outlook for Windows sizes images by their width and height attributes and ignores CSS like width:100% or
 * max-width. Images asked for at 2× (a hero with width="1040", a 520px photo in a 250px column, a 24px icon
 * with width="48") came out twice as big as their space there, pushing the layout wider than the email.
 * This pass writes the width the image is actually shown at, and scales the height attribute with it. The
 * image files themselves, and every tag and style, stay as they are, so sharp screens still get the larger file.
 *
 * Logos only have a height: when the file's own shape is known, they get the matching width too.
 */

import { imageSize, type ImageSize } from './image-size';

/** Width of the email body when nothing else says (the Outlook shell uses the same). */
export const EMAIL_WIDTH = 600;

const px = (style: string, prop: string): number | null => {
  const m = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([\\d.]+)px`, 'i').exec(style);
  return m ? Number(m[1]) : null;
};

/**
 * Every <img> tag with the width of the table cell it sits in, worked out from the width, max-width and
 * padding of the tables and cells around it (what Outlook goes by; divs are not counted).
 */
export function imageSlots(html: string, emailWidth = EMAIL_WIDTH): Array<{ tag: string; index: number; slot: number }> {
  return tagSlots(html, emailWidth, (name) => name === 'img');
}

/**
 * The same walk for any tags: each opening <img>, <a>, <table> or <td> that `want` picks, with the width it has to
 * work in (for an img or a link, the cell it sits in; for a table or cell, its own inner width).
 */
export function tagSlots(
  html: string,
  emailWidth: number,
  want: (name: 'img' | 'a' | 'table' | 'td', tag: string) => boolean,
): Array<{ tag: string; index: number; slot: number }> {
  const out: Array<{ tag: string; index: number; slot: number }> = [];
  const stack: Array<{ name: string; inner: number }> = [];
  const re = /<!--[\s\S]*?-->|<\/?(table|td|th|img|a)\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
  const current = () => (stack.length ? stack[stack.length - 1].inner : emailWidth);
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const tag = m[0];
    if (!m[1]) continue; // comment
    const name = m[1].toLowerCase() === 'th' ? 'td' : m[1].toLowerCase();
    if (tag.startsWith('</')) {
      const i = stack.map((s) => s.name).lastIndexOf(name);
      if (i >= 0) stack.length = i;
      continue;
    }
    if (name === 'img' || name === 'a') {
      if (want(name, tag)) out.push({ tag, index: m.index, slot: current() });
      continue;
    }
    const outer = current();
    const style = /\sstyle="([^"]*)"/i.exec(tag)?.[1] ?? '';
    let w = outer;
    const attr = /\swidth="(\d+)(%?)"/i.exec(tag);
    if (attr) w = attr[2] ? Math.round((outer * Number(attr[1])) / 100) : Math.min(outer, Number(attr[1]));
    const cssW = /(?:^|;)\s*width:\s*([\d.]+)(px|%)/i.exec(style);
    if (cssW) w = cssW[2] === '%' ? Math.round((outer * Number(cssW[1])) / 100) : Math.min(outer, Number(cssW[1]));
    const maxW = px(style, 'max-width');
    if (maxW != null) w = Math.min(w, maxW);
    if (name === 'td') {
      let left = 0, right = 0;
      const pad = /(?:^|;)\s*padding:\s*([^;]+)/i.exec(style)?.[1];
      if (pad) {
        const parts = pad.trim().split(/\s+/).map((p) => parseFloat(p) || 0);
        right = parts.length === 1 ? parts[0] : parts[1];
        left = parts.length === 1 ? parts[0] : parts.length === 4 ? parts[3] : parts[1];
      }
      left = px(style, 'padding-left') ?? left;
      right = px(style, 'padding-right') ?? right;
      w = Math.max(0, w - left - right);
    }
    if (want(name as 'table' | 'td', tag)) out.push({ tag, index: m.index, slot: Math.floor(w) });
    stack.push({ name, inner: Math.floor(w) });
  }
  return out;
}

/** The width and height attributes an image should have, or null to leave it alone. */
function fitted(tag: string, slot: number, natural: ImageSize | null): { width: number; height: number | null } | null {
  const style = /\sstyle="([^"]*)"/i.exec(tag)?.[1] ?? '';
  const attrW = /\swidth="(\d+)"/i.exec(tag);
  const attrH = /\sheight="(\d+)"/i.exec(tag);
  const cssW = px(style, 'width');
  const cssH = px(style, 'height');
  const maxW = px(style, 'max-width');

  let width: number;
  let height: number | null = attrH ? Number(attrH[1]) : null;
  if (cssW != null) {
    // Shown at a fixed size (icons, avatars): the attributes say the same.
    width = cssW;
    if (height != null) height = cssH ?? Math.round((height * cssW) / (attrW ? Number(attrW[1]) : cssW));
  } else if (attrW) {
    width = Number(attrW[1]);
  } else if (height != null && natural) {
    // A logo: only its height is set. Its width follows from the file's shape.
    width = Math.round((height * natural.width) / natural.height);
  } else {
    return null;
  }
  const cap = Math.floor(Math.min(slot, maxW ?? Infinity));
  if (width > cap && cap > 0) {
    if (height != null) height = Math.max(1, Math.round((height * cap) / width));
    width = cap;
  }
  if (attrW && Number(attrW[1]) === width && (height == null || (attrH && Number(attrH[1]) === height))) return null;
  return { width, height };
}

function setAttr(tag: string, name: string, value: number): string {
  const re = new RegExp(`\\s${name}="[^"]*"`, 'i');
  return re.test(tag) ? tag.replace(re, ` ${name}="${value}"`) : tag.replace(/^<img\b/i, `<img ${name}="${value}"`);
}

/**
 * Rewrites the width (and height) attribute of each image to the space it's shown in.
 * Looks up the file's own size only for images that have a height but no width (logos).
 */
export async function fitImageWidths(html: string, emailWidth = EMAIL_WIDTH): Promise<string> {
  const slots = imageSlots(html, emailWidth);
  const needSize = [...new Set(slots
    .filter(({ tag }) => !/\swidth="/i.test(tag) && /\sheight="\d+"/i.test(tag))
    .map(({ tag }) => /\ssrc="([^"]+)"/i.exec(tag)?.[1]?.replace(/&amp;/g, '&'))
    .filter((s): s is string => !!s))].slice(0, 6);
  const sizes = new Map<string, ImageSize | null>();
  await Promise.all(needSize.map(async (src) => sizes.set(src, await imageSize(src))));

  let out = '';
  let at = 0;
  for (const { tag, index, slot } of slots) {
    const src = /\ssrc="([^"]+)"/i.exec(tag)?.[1]?.replace(/&amp;/g, '&') ?? '';
    const fit = fitted(tag, slot, sizes.get(src) ?? null);
    if (!fit) continue;
    let next = setAttr(tag, 'width', fit.width);
    if (fit.height != null) next = setAttr(next, 'height', fit.height);
    out += html.slice(at, index) + next;
    at = index + tag.length;
  }
  return out + html.slice(at);
}
