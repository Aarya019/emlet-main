/**
 * Outlook for Windows (the "classic" desktop app) renders email with Word's
 * engine. It ignores max-width, CSS gradients and background images, and
 * falls back to Times New Roman when the first font in a stack is a web font
 * it doesn't have. These helpers add the small, well-known pieces that make
 * Emlet's exported HTML hold up there. Everything here is a plain string or
 * style transform, so it has no effect in browsers and other email apps:
 * the Outlook-only parts sit inside <!--[if mso]> comments that only Outlook reads.
 */

/** Fonts every Windows/Mac machine has, plus CSS generic families, in lower case. Anything else is treated as a web font. */
export const SYSTEM_FONT_NAMES = [
  'arial', 'helvetica', 'georgia', 'times new roman', 'times', 'courier new', 'courier',
  'verdana', 'geneva', 'trebuchet ms', 'tahoma', 'palatino linotype', 'palatino', 'book antiqua',
  'lucida console', 'segoe ui', 'serif', 'sans-serif', 'monospace',
];
const SYSTEM_FONTS = new Set(SYSTEM_FONT_NAMES);

/**
 * The part of a CSS font stack that Outlook can actually use: the web fonts are
 * dropped, leaving the system fallbacks. "'Inter', Arial, sans-serif" becomes
 * "Arial, sans-serif". When nothing usable is left it returns Arial.
 */
export function outlookFontStack(fontFamily: string | undefined, generic: 'sans-serif' | 'serif' = 'sans-serif'): string {
  const usable = (fontFamily ?? '')
    .split(',')
    .map(f => f.trim())
    .filter(f => f && SYSTEM_FONTS.has(f.replace(/^['"]|['"]$/g, '').toLowerCase()));
  if (usable.length === 0) return generic === 'serif' ? 'Georgia, serif' : 'Arial, sans-serif';
  return usable.join(', ');
}

/**
 * The first fully opaque colour in a CSS gradient (#rgb, #rrggbb or rgb()), so it
 * can be set as a solid background-color under the gradient. Returns null when the
 * gradient has no opaque colour to borrow (only transparent stops, or named colours).
 */
export function solidFromGradient(gradient: string | undefined): string | null {
  if (!gradient) return null;
  const re = /#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})\b|rgba?\(([^)]*)\)/gi;
  for (const m of gradient.matchAll(re)) {
    if (m[1]) {
      const hex = m[1];
      if (hex.length === 3 || hex.length === 6) return `#${hex}`;
      // #rrggbbaa / #rgba: only usable when fully opaque
      const alpha = hex.length === 8 ? hex.slice(6) : hex.slice(3);
      if (/^f+$/i.test(alpha)) return `#${hex.slice(0, hex.length === 8 ? 6 : 3)}`;
      continue;
    }
    const parts = (m[2] ?? '').split(/[\s,/]+/).filter(Boolean);
    if (parts.length >= 3 && (parts.length === 3 || Number(parts[3]) >= 1)) {
      return `rgb(${parts.slice(0, 3).join(', ')})`;
    }
  }
  return null;
}

/**
 * Background style for a gradient, with a solid colour underneath for Outlook,
 * which drops the gradient and would otherwise show no background at all
 * (white text on a white page). The solid colour is borrowed from the gradient
 * itself, or the given fallback when the gradient has none.
 * Key order matters: background-color must come after the background shorthand.
 */
export function gradientWithFallback(gradient: string, fallback: string): { background: string; backgroundColor: string } {
  return { background: gradient, backgroundColor: solidFromGradient(gradient) ?? fallback };
}

export interface OutlookShellOptions {
  /** Width of the email container in px (the frame width, 600 by default). */
  width: number;
  /** CSS font stack used for body text (web fonts are dropped for Outlook). */
  bodyFont?: string;
  /** CSS font stack used for headings. */
  headingFont?: string;
  /** Background of the email's content area: Outlook honours a bgcolor attribute more reliably than CSS. */
  contentColor?: string;
}

const SHELL_MARKER = 'o:OfficeDocumentSettings';

/** Finds the end (index after the closing tag) of the <table> that starts at `start`, counting nested tables. */
function matchingTableEnd(html: string, start: number): number {
  const re = /<table\b|<\/table\s*>/gi;
  re.lastIndex = start;
  let depth = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    if (m[0][1] === '/') {
      depth--;
      if (depth === 0) return m.index + m[0].length;
    } else {
      depth++;
    }
  }
  return -1;
}

/**
 * Adds the Outlook-only pieces to a rendered email:
 * - the Office XML namespaces on <html> (needed for VML),
 * - OfficeDocumentSettings so Outlook on high-DPI screens doesn't rescale images and widths,
 * - an Outlook-only <style> with system-font fallbacks and exact line heights,
 * - a fixed-width "ghost table" around the container (class em-wrap), because
 *   Outlook ignores max-width and would otherwise stretch the email to the full window.
 * Safe to call twice: a second call leaves the HTML as it is.
 */
export function addOutlookShell(html: string, opts: OutlookShellOptions): string {
  if (html.includes(SHELL_MARKER)) return html;
  const width = Math.round(opts.width) || 600;
  const body = outlookFontStack(opts.bodyFont, 'sans-serif');
  const heading = outlookFontStack(opts.headingFont, /serif/i.test(opts.headingFont ?? '') && !/sans-serif/i.test(opts.headingFont ?? '') ? 'serif' : 'sans-serif');

  let out = html.replace(/<html\b([^>]*)>/i, (tag, attrs: string) => {
    if (/xmlns:v=/i.test(attrs)) return tag;
    const xhtml = /\sxmlns=/i.test(attrs) ? '' : ' xmlns="http://www.w3.org/1999/xhtml"';
    return `<html${attrs}${xhtml} xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">`;
  });

  const head =
    '<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:AllowPNG/><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->' +
    '<!--[if mso]><style type="text/css">' +
    `body,table,td,p,a,span,li,div{font-family:${body}!important}` +
    `h1,h2,h3,h4,h1 *,h2 *,h3 *,h4 *{font-family:${heading}!important}` +
    "pre,pre *,code,code *{font-family:'Courier New',Courier,monospace!important}" +
    'td,p,h1,h2,h3,h4,a,span,li,div{mso-line-height-rule:exactly}' +
    'table{border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt}' +
    '</style><![endif]-->';
  out = out.includes('</head>') ? out.replace('</head>', `${head}</head>`) : out;

  const wrapMatch = /<table\b[^>]*\bclass="[^"]*\bem-wrap\b[^"]*"[^>]*>/i.exec(out);
  if (wrapMatch) {
    const start = wrapMatch.index;
    const end = matchingTableEnd(out, start);
    if (end > start) {
      const bg = opts.contentColor && /^#[0-9a-f]{6}$/i.test(opts.contentColor) ? opts.contentColor : null;
      const open = `<!--[if mso]><table role="presentation" align="center" width="${width}" cellpadding="0" cellspacing="0" border="0" style="width:${width}px${bg ? `;background-color:${bg}` : ''}"${bg ? ` bgcolor="${bg}"` : ''}><tr><td><![endif]-->`;
      const close = '<!--[if mso]></td></tr></table><![endif]-->';
      out = out.slice(0, start) + open + out.slice(start, end) + close + out.slice(end);
    }
  }
  return out;
}
