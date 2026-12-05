/**
 * Turns see-through colours into solid ones.
 *
 * The renderer fades colours by giving them an alpha (`#1a1a1a99`, `rgba(0,0,0,0.35)`): muted text, soft
 * borders, light tints. Outlook for Windows (and some older clients) can't read either form, so the colour is
 * dropped or drawn at full strength, and muted text turns black or vanishes. This pass works out what the
 * faded colour actually looks like on the background behind it and writes that colour instead, so every
 * client shows the same thing.
 *
 * It walks the HTML once, tracking the background of each open element. Only colours change: no tag,
 * attribute or nesting is touched. A see-through layer over a photo (a gradient overlay next to a url()) is
 * left as it is, because there the photo is what shows through; Outlook ignores those and shows the solid
 * background colour that is set beside them.
 */

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

type Rgb = [number, number, number];

const HEX8 = /#([0-9a-f]{8})\b/gi;
const HEX4 = /#([0-9a-f]{4})\b(?![0-9a-f])/gi;
const RGBA = /rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*(?:[,/]\s*([\d.]+%?))?\s*\)/gi;
const SOLID_HEX = /#([0-9a-f]{6}|[0-9a-f]{3})\b(?![0-9a-f])/i;

function toHex([r, g, b]: Rgb): string {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

function parseSolid(value: string): Rgb | null {
  const m = SOLID_HEX.exec(value);
  if (m) {
    const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const rgb = /rgb\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*\)/i.exec(value);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  if (/\bwhite\b/i.test(value)) return [255, 255, 255];
  if (/\bblack\b/i.test(value)) return [0, 0, 0];
  return null;
}

const mix = (c: Rgb, alpha: number, bg: Rgb): Rgb => [0, 1, 2].map((i) => c[i] * alpha + bg[i] * (1 - alpha)) as Rgb;

/** Every see-through colour in `value`, written as the solid colour it shows on `bg`. */
function solidify(value: string, bg: Rgb): string {
  // rgba() first: the renderer sometimes appends a hex alpha to a colour that is already rgba(), and the
  // solid hex written for the rgba() must then be read again with that alpha.
  return value
    .replace(RGBA, (whole, r: string, g: string, b: string, a?: string) => {
      if (a === undefined) return toHex([Number(r), Number(g), Number(b)]);
      const alpha = a.endsWith('%') ? Number(a.slice(0, -1)) / 100 : Number(a);
      if (!Number.isFinite(alpha)) return whole;
      return toHex(mix([Number(r), Number(g), Number(b)], Math.max(0, Math.min(1, alpha)), bg));
    })
    .replace(HEX8, (_, h: string) => {
      const c: Rgb = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
      return toHex(mix(c, parseInt(h.slice(6, 8), 16) / 255, bg));
    })
    .replace(HEX4, (_, h: string) => {
      const [r, g, b, a] = h.split('').map((c) => parseInt(c + c, 16));
      return toHex(mix([r, g, b], a / 255, bg));
    });
}

const hasAlpha = (value: string) => /#[0-9a-f]{8}\b|#[0-9a-f]{4}\b(?![0-9a-f])|rgba\(|rgb\([^)]*\//i.test(value);

/** Splits a style attribute into declarations, keeping semicolons inside url(...) or other brackets. */
function declarations(style: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < style.length; i++) {
    const ch = style[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ';' && depth === 0) {
      out.push(style.slice(start, i));
      start = i + 1;
    }
  }
  out.push(style.slice(start));
  return out;
}

/** Rewrites one style attribute. Returns the new style and the solid background it sets (if any). */
function rewriteStyle(style: string, parentBg: Rgb, overPhoto: boolean): { style: string; bg: Rgb | null; photo: boolean } {
  const decls = declarations(style);
  let ownBg: Rgb | null = null;
  let photo = false;

  // Backgrounds first: they sit on the parent's background, and everything else on this one.
  const fixed = decls.map((d) => {
    const colon = d.indexOf(':');
    if (colon < 0) return d;
    const prop = d.slice(0, colon).trim().toLowerCase();
    let val = d.slice(colon + 1);
    if (prop !== 'background-color' && prop !== 'background' && prop !== 'background-image') return d;
    if (/url\(/i.test(val)) {
      // A photo, maybe under a see-through overlay: the photo shows through, so leave the layer alone.
      // Its solid fallback colour (if one is written after the url) is still this element's background.
      photo = true;
      const solid = parseSolid(val.replace(/linear-gradient\([^)]*(?:\([^)]*\)[^)]*)*\)/gi, '').replace(/url\([^)]*\)/gi, ''));
      if (solid) ownBg = solid;
      return d;
    }
    // A see-through gradient over a photo is an overlay meant to let the photo through: keep it.
    if (overPhoto && /gradient\(/i.test(val) && hasAlpha(val)) return d;
    if (/gradient\(/i.test(val)) {
      if (hasAlpha(val)) val = solidify(val, parentBg);
      return `${d.slice(0, colon)}:${val}`;
    }
    if (hasAlpha(val)) val = solidify(val, parentBg);
    const solid = parseSolid(val);
    if (solid) ownBg = solid;
    return `${d.slice(0, colon)}:${val}`;
  });

  const bg = ownBg ?? parentBg;
  const result = fixed.map((d) => {
    const colon = d.indexOf(':');
    if (colon < 0 || !hasAlpha(d)) return d;
    const prop = d.slice(0, colon).trim().toLowerCase();
    if (prop === 'background-color' || prop === 'background' || prop === 'background-image') {
      return /url\(/i.test(d) || (overPhoto && /gradient\(/i.test(d)) ? d : `${d.slice(0, colon)}:${solidify(d.slice(colon + 1), parentBg)}`;
    }
    return `${d.slice(0, colon)}:${solidify(d.slice(colon + 1), bg)}`;
  });
  // Over a photo, until something paints a solid background again.
  const stillPhoto = photo || (overPhoto && !ownBg);
  return { style: result.join(';'), bg: ownBg, photo: stillPhoto };
}

export function solidifyColors(html: string, pageBg = '#ffffff'): string {
  return walk(html, pageBg, true).html;
}

/**
 * The see-through colours left in `html` that are not a layer over a photo: what Outlook can't show.
 * Used by the email check script; an email from the renderer should have none.
 */
export function findSeeThroughColors(html: string): string[] {
  return walk(html, '#ffffff', false).found;
}

function walk(html: string, pageBg: string, fix: boolean): { html: string; found: string[] } {
  const found: string[] = [];
  const stack: Array<{ name: string; bg: Rgb; photo: boolean }> = [];
  const rootBg: Rgb = parseSolid(pageBg) ?? [255, 255, 255];
  const currentBg = () => (stack.length ? stack[stack.length - 1].bg : rootBg);
  const currentPhoto = () => (stack.length ? stack[stack.length - 1].photo : false);

  // Comments (including Outlook's conditional ones) and <style>/<script> bodies are copied as they are.
  const out = html.replace(/<!--[\s\S]*?-->|<(style|script)\b[^>]*>[\s\S]*?<\/\1>|<(\/?)([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g, (whole, _raw, close: string, rawName: string, attrs: string) => {
    if (!rawName) return whole;
    const name = rawName.toLowerCase();
    if (close) {
      const i = stack.map((s) => s.name).lastIndexOf(name);
      if (i >= 0) stack.length = i;
      return whole;
    }
    const parent = currentBg();
    const parentPhoto = currentPhoto();
    let bg: Rgb | null = null;
    let photo = parentPhoto;
    let newAttrs = attrs.replace(/(\sstyle\s*=\s*)(["'])([\s\S]*?)\2/i, (_m, pre: string, q: string, style: string) => {
      const r = rewriteStyle(style, parent, parentPhoto);
      bg = r.bg;
      photo = r.photo;
      if (!fix) {
        // Report what a fix would still leave: alpha that is not a layer over a photo.
        for (const d of declarations(style)) if (hasAlpha(d) && !(/^\s*background/i.test(d) && (/url\(/i.test(d) || (parentPhoto && /gradient\(/i.test(d))))) found.push(d.trim());
        return _m;
      }
      return `${pre}${q}${r.style}${q}`;
    });
    newAttrs = newAttrs.replace(/(\sbgcolor\s*=\s*)(["'])([^"']*)\2/i, (_m, pre: string, q: string, val: string) => {
      const solidVal = hasAlpha(val) ? solidify(val, parent) : val;
      if (!bg) bg = parseSolid(solidVal);
      return `${pre}${q}${solidVal}${q}`;
    });
    const selfClosing = /\/\s*$/.test(attrs);
    if (!VOID.has(name) && !selfClosing) stack.push({ name, bg: bg ?? parent, photo });
    return newAttrs === attrs ? whole : `<${rawName}${newAttrs}>`;
  });
  return { html: out, found };
}
