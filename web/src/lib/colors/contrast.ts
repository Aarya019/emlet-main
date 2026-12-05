/**
 * WCAG 2.x contrast math, shared between the email-quality checklist (which
 * grades existing colours) and the palette builder (which picks readable
 * text colours up front instead of hoping the AI gets it right).
 */

export function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function relativeLuminance([r, g, b]: [number, number, number]): number {
  const chan = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
}

export function contrastRatio(hexA: string, hexB: string): number | null {
  const rgbA = hexToRgb(hexA);
  const rgbB = hexToRgb(hexB);
  if (!rgbA || !rgbB) return null;
  const lA = relativeLuminance(rgbA);
  const lB = relativeLuminance(rgbB);
  const lighter = Math.max(lA, lB);
  const darker = Math.min(lA, lB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * A softer version of `fg` for secondary text (footers, captions) that still reads on `bg`: `fg` faded toward
 * `bg` as far as it can go while keeping at least `minRatio` contrast (4.5:1 is WCAG AA for normal text).
 * Returns a solid hex, so every email client shows the same colour. If `fg` itself can't reach the ratio, it
 * is returned unchanged.
 */
export function mutedTextOn(fg: string, bg: string, minRatio = 4.5, softest = 0.6): string {
  const f = hexToRgb(fg);
  const b = hexToRgb(bg);
  if (!f || !b) return fg;
  const toHex = (c: number[]) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  for (let alpha = softest; alpha < 1; alpha += 0.05) {
    const mixed = toHex(f.map((v, i) => v * alpha + b[i] * (1 - alpha)));
    if ((contrastRatio(mixed, bg) ?? 0) >= minRatio) return mixed;
  }
  return fg;
}
