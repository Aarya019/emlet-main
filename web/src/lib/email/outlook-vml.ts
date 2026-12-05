/**
 * VML for Outlook on Windows: rounded buttons and background photos.
 *
 * Outlook's desktop app draws email with Word, which ignores border-radius and CSS background images. So rounded
 * buttons came out square there, and hero and call-to-action blocks with a photo behind them showed a flat colour.
 * Word does draw VML shapes, so the sent email also carries one for Outlook, inside conditional comments that only
 * Outlook reads:
 *  - each rounded button gets a <v:roundrect> of the same colours, size and corner; Outlook shows that and skips
 *    the HTML button, every other app shows the HTML button and skips the VML;
 *  - each block with a background photo gets a <v:rect> filled with the photo, with the block's content on top.
 *
 * Runs on the finished HTML of sent and exported emails only (not the editor's preview). Nothing outside the
 * conditional comments changes, so other apps get exactly the HTML they got before.
 */

import { tagSlots, EMAIL_WIDTH } from './image-widths';
import { outlookFontStack } from './outlook';
import { cleanTint, tintablePhoto } from './bg-photo';

const decode = (s: string) => s
  .replace(/&#x27;|&#39;/g, "'")
  .replace(/&quot;|&#x22;/g, '"')
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&nbsp;/g, ' ')
  .replace(/&amp;/g, '&');
const attrEsc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The last value a style gives a property (later declarations win, as in CSS). */
function prop(style: string, name: string): string | null {
  const re = new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`, 'gi');
  let v: string | null = null;
  let m: RegExpExecArray | null;
  while ((m = re.exec(style))) v = m[1].trim();
  return v;
}
const pxOf = (v: string | null, fallback = 0): number => {
  const m = /^(-?[\d.]+)px$/i.exec((v ?? '').trim());
  return m ? Number(m[1]) : fallback;
};

/** Top, right, bottom and left padding from a style, in px. */
function padding(style: string): [number, number, number, number] {
  const parts = (prop(style, 'padding') ?? '0').split(/\s+/).map((p) => pxOf(p));
  const [t, r = t, b = t, l = r] = parts;
  return [
    pxOf(prop(style, 'padding-top'), t),
    pxOf(prop(style, 'padding-right'), r),
    pxOf(prop(style, 'padding-bottom'), b),
    pxOf(prop(style, 'padding-left'), l),
  ];
}

const isColor = (v: string | null): v is string => !!v && /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\))$/i.test(v.trim());
const visible = (v: string | null): v is string => isColor(v) && !/^rgba\([^)]*,\s*0(\.0+)?\s*\)$/i.test(v.trim());

/** Rough width of a line of text in Arial (the font Outlook falls back to), in px. */
function textWidth(text: string, fontSize: number, bold: boolean, letterSpacing: number): number {
  let em = 0;
  for (const ch of text) {
    if (ch === ' ') em += 0.28;
    else if (/[iljtfI.,:;!|'’]/.test(ch)) em += 0.3;
    else if (/[mwMW@]/.test(ch)) em += 0.86;
    else if (/[A-Z]/.test(ch)) em += 0.7;
    else if (/[0-9]/.test(ch)) em += 0.56;
    else em += 0.56;
  }
  return em * fontSize * (bold ? 1.08 : 1) + letterSpacing * [...text].length;
}

/** Outlook's copy of one rounded button, or null to leave the button as it is. */
function vmlButton(open: string, inner: string, slot: number): string | null {
  const style = decode(/\sstyle="([^"]*)"/i.exec(open)?.[1] ?? '');
  const href = /\shref="([^"]*)"/i.exec(open)?.[1];
  if (!href) return null;
  const radiusRaw = prop(style, 'border-radius') ?? '0';
  const radiusPct = /%$/.test(radiusRaw.trim()) ? parseFloat(radiusRaw) : null;
  const radius = radiusPct != null ? Infinity : pxOf(radiusRaw.split(/\s+/)[0]);
  if (!(radius > 0) || (radiusPct != null && !(radiusPct > 0))) return null; // square already looks right in Outlook

  const bg = prop(style, 'background-color') ?? prop(style, 'background');
  const border = prop(style, 'border');
  const borderWidth = border ? pxOf(border.split(/\s+/).find((p) => /px$/i.test(p)) ?? null) : pxOf(prop(style, 'border-width'));
  const borderColor = border ? (border.split(/\s+/).find((p) => isColor(p)) ?? null) : prop(style, 'border-color');
  const fill = visible(bg) ? bg : null;
  const stroke = borderWidth > 0 && visible(borderColor) ? borderColor : null;
  if (!fill && !stroke) return null;

  const fontSize = pxOf(prop(style, 'font-size'), 16) || 16;
  const weight = prop(style, 'font-weight') ?? '400';
  const bold = /bold/i.test(weight) || Number(weight) >= 600;
  const ls = prop(style, 'letter-spacing');
  const letterSpacing = ls && /em$/i.test(ls) ? parseFloat(ls) * fontSize : pxOf(ls);
  const upper = /uppercase/i.test(prop(style, 'text-transform') ?? '');
  const color = prop(style, 'color') ?? '#ffffff';
  const family = prop(style, 'font-family') ?? '';
  const serif = /serif/i.test(family.replace(/sans-serif/gi, ''));
  let font = outlookFontStack(family || undefined, serif ? 'serif' : 'sans-serif');
  // A bare generic name can come out as Times New Roman in Outlook.
  if (/^\s*(sans-serif|serif)\s*$/i.test(font)) font = serif ? 'Georgia, serif' : 'Arial, sans-serif';
  // How much wider the font Outlook will use is than Arial, which the measuring assumes.
  const first = font.split(',')[0].replace(/['"]/g, '').trim().toLowerCase();
  const wider = ({ verdana: 1.2, tahoma: 1.04, 'trebuchet ms': 1.08, georgia: 1.12, 'times new roman': 0.95 } as Record<string, number>)[first] ?? 1;

  // The label, as HTML (entities kept) and as plain text (for measuring).
  const labelHtml = inner.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '').trim();
  if (!labelHtml) return null;
  const labelText = decode(labelHtml);
  const [pt, pr, pb, pl] = padding(style);
  const lineHeight = Math.round(fontSize * 1.2);

  const full = /^100%$/.test(prop(style, 'width') ?? '') || /^block$/i.test(prop(style, 'display') ?? '');
  const room = Math.max(40, slot);
  // Measured a little wide on purpose: a label that doesn't fit wraps out of a fixed-height shape.
  const natural = Math.ceil(textWidth(upper ? labelText.toUpperCase() : labelText, fontSize, bold, letterSpacing) * wider * 1.1) + 4;
  const width = Math.min(room, full ? room : natural + pl + pr + borderWidth * 2);
  const lines = Math.max(1, Math.ceil(natural / Math.max(20, width - pl - pr - borderWidth * 2)));
  const height = lines * lineHeight + pt + pb + borderWidth * 2;
  const arc = Math.min(50, Math.round((Math.min(radius, height / 2) / height) * 100));

  const shape = [
    `href="${href}"`,
    `style="height:${height}px;v-text-anchor:middle;width:${width}px;"`,
    `arcsize="${arc}%"`,
    stroke ? `strokecolor="${attrEsc(stroke)}" strokeweight="${borderWidth}px"` : 'stroke="f"',
    fill ? `fillcolor="${attrEsc(fill)}"` : 'filled="f"',
  ].join(' ');
  const text = `font-family:${attrEsc(font)};font-size:${fontSize}px;font-weight:${bold ? 'bold' : 'normal'};color:${attrEsc(color)};` +
    (letterSpacing ? `letter-spacing:${letterSpacing}px;` : '') + (upper ? 'text-transform:uppercase;' : '');
  return `<v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" ${shape}>` +
    `<w:anchorlock/><center style="${text}">${labelHtml}</center></v:roundrect>`;
}

/** Wraps each rounded button in an Outlook-only VML copy. */
export function vmlButtons(html: string, emailWidth = EMAIL_WIDTH): string {
  const slots = tagSlots(html, emailWidth, (name, tag) => name === 'a' && /\sclass="[^"]*\bem-btn\b/i.test(tag));
  let out = '';
  let at = 0;
  for (const { tag, index, slot } of slots) {
    if (index < at) continue;
    const close = html.indexOf('</a>', index + tag.length);
    if (close < 0) continue;
    const inner = html.slice(index + tag.length, close);
    if (/<a\b/i.test(inner)) continue;
    const vml = vmlButton(tag, inner, slot);
    if (!vml) continue;
    // The HTML button's own Outlook-only spacers go: Outlook skips the whole HTML button now, and a nested
    // conditional comment would end the "not Outlook" one early.
    const button = tag + inner.replace(/<!--\[if mso\]>[\s\S]*?<!\[endif\]-->/g, '') + '</a>';
    out += html.slice(at, index) + `<!--[if mso]>${vml}<![endif]--><!--[if !mso]><!-->${button}<!--<![endif]-->`;
    at = close + 4;
  }
  return out + html.slice(at);
}

/** Address of the photo with its tint drawn in (see /api/email-bg). */
function tintedPhotoUrl(base: string, src: string, tint: string | null, width: number): string {
  const q = new URLSearchParams({ src, w: String(width) });
  if (tint) q.set('tint', tint);
  return `${base}/api/email-bg?${q.toString()}`;
}

/**
 * Gives each block marked with data-vml-src (hero and call-to-action blocks with a background photo) an
 * Outlook-only VML picture behind its content, and removes the marks.
 * `base` is the address /api/email-bg is served from.
 */
export function vmlBackgrounds(html: string, base: string, emailWidth = EMAIL_WIDTH): string {
  const tables = tagSlots(html, emailWidth, (name, tag) => name === 'table' && /\sdata-vml-src="/i.test(tag));
  let out = '';
  let at = 0;
  for (const { tag, index, slot } of tables) {
    if (index < at) continue;
    const attr = (n: string) => { const v = new RegExp(`\\s${n}="([^"]*)"`, 'i').exec(tag)?.[1]; return v == null ? null : decode(v); };
    const src = attr('data-vml-src') ?? '';
    const tint = cleanTint(attr('data-vml-tint'));
    const color = attr('data-vml-color');
    const cleanTag = tag.replace(/\sdata-vml-[a-z]+="[^"]*"/gi, '');
    out += html.slice(at, index) + cleanTag;
    at = index + tag.length;
    if (!tintablePhoto(src)) continue;

    // The block's cell: its first <td>, and the </td> that closes it.
    const tdOpen = /<t[dh]\b(?:[^>"']|"[^"]*"|'[^']*')*>/i.exec(html.slice(at));
    if (!tdOpen) continue;
    const contentStart = at + tdOpen.index + tdOpen[0].length;
    const re = /<!--[\s\S]*?-->|<(\/?)t[dh]\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
    re.lastIndex = contentStart;
    let depth = 1;
    let contentEnd = -1;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html))) {
      if (m[0].startsWith('<!--')) continue;
      depth += m[1] ? -1 : 1;
      if (depth === 0) { contentEnd = m.index; break; }
    }
    if (contentEnd < 0) continue;

    // Blocks now put their padding on a table cell, which Outlook keeps, so the text box needs no inset of its own.
    // An older inner <div> with padding (Outlook ignores that) still gets the same space as the text box's inset.
    const inner = html.slice(contentStart, contentEnd);
    const divStyle = decode(/^\s*<div\b[^>]*\sstyle="([^"]*)"/i.exec(inner)?.[1] ?? '');
    const [pt, pr, pb, pl] = padding(divStyle);
    const pts = (n: number) => `${Math.round(n * 0.75 * 100) / 100}pt`;
    const fillColor = isColor(color) ? color : '#333333';

    out += html.slice(at, contentStart) +
      `<!--[if gte mso 9]><v:rect xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false" style="width:${slot}px;">` +
      `<v:fill type="frame" aspect="atleast" src="${attrEsc(tintedPhotoUrl(base, src, tint, slot))}" color="${attrEsc(fillColor)}" />` +
      `<v:textbox style="mso-fit-shape-to-text:true" inset="${pts(pl)},${pts(pt)},${pts(pr)},${pts(pb)}"><![endif]-->` +
      inner +
      '<!--[if gte mso 9]></v:textbox></v:rect><![endif]-->';
    at = contentEnd;
  }
  return out + html.slice(at);
}
