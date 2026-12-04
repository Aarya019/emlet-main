/**
 * Renders sample emails with the real renderer and checks the HTML for the things that break in Gmail and
 * Outlook. Nothing is sent or saved; it only prints a report.
 *
 *   npm run emails:check            # every template and the all-blocks sample, in every design style
 *   npm run emails:check -- --html  # also writes the HTML to .email-check/ to look at
 *
 * It fails (exit code 1) when any email has:
 *   - a see-through colour (rgba() or 8-digit hex): Outlook for Windows can't show them, so they turn solid or vanish
 *   - padding on a <table>: Outlook for Windows ignores it, so content touches the edges
 *   - an <img> whose width attribute is wider than the space it sits in: Outlook draws images at that width
 *   - footer text smaller than 13px
 *   - anything Emlet's own HTML checker marks as bad
 */
import fs from 'node:fs';
import path from 'node:path';
import type { GeneratedEmail, EmailSection } from '../src/lib/ai/claude';
import type { BrandProfile, DesignStyle } from '../src/lib/db/types';
import { generateEmailHtml, styleConfigs } from '../src/lib/email/renderer';
import { applyLayout } from '../src/lib/ai/email-layouts';
import { buildEmailPalette } from '../src/lib/colors/palette';
import { checkEmailHtml } from '../src/lib/tools/html-checker';
import { findSeeThroughColors } from '../src/lib/email/solid-colors';
import { getAllTemplatesMeta, loadTemplate } from '../src/lib/content/templates-registry';
import { previewBrand } from '../src/lib/content/template-render';

const STYLES: DesignStyle[] = ['simple', 'minimalist', 'editorial', 'retro', 'brutalist', 'cyberpunk', 'handwritten', 'bauhaus'];
const EMAIL_WIDTH = 600;
const IMG = 'https://images.pexels.com/photos/1000/pexels-photo-1000.jpeg';

const brand: BrandProfile = {
  id: 'check',
  user_id: '',
  brand_name: 'Corner Shop',
  industry: 'retail',
  brand_voice: 'friendly',
  primary_color: '#e4572e',
  secondary_color: '#2e86ab',
  background_color: null,
  brand_description: null,
  logo_url: 'https://example.com/logo.png',
  website_url: 'https://example.com',
  is_default: false,
  created_at: '',
  updated_at: '',
};

/** One of every block, with typical content. */
function allBlocks(): GeneratedEmail {
  const s = (x: EmailSection) => x;
  return {
    subject: 'All blocks',
    previewText: 'Every block once',
    emailType: 'promotional',
    sections: [
      s({ type: 'header', tagline: 'Fresh this week' }),
      s({ type: 'hero', heading: 'New arrivals are in', text: 'Hand-picked for spring.', buttonText: 'Shop now', buttonUrl: 'https://example.com', imageUrl: IMG }),
      s({ type: 'hero', heading: 'Photo hero', text: 'With a background photo.', backgroundImageUrl: IMG, textColor: '#ffffff', buttonText: 'Look', buttonUrl: 'https://example.com' }),
      s({ type: 'content', eyebrow: 'Note', heading: 'A short note', intro: 'Lead line.', text: 'Some body text for the content block.' }),
      s({ type: 'product', heading: 'Bestsellers', products: [1, 2, 3, 4].map((n) => ({ name: `Item ${n}`, price: '$24.00', oldPrice: '$30.00', imageUrl: IMG, url: 'https://example.com' })) }),
      s({ type: 'product', products: [{ name: 'Single', price: '$40.00', imageUrl: IMG, url: 'https://example.com', description: 'One product, large.' }] }),
      s({ type: 'image-text', heading: 'Made by hand', text: 'Each one is different.', imageUrl: IMG, buttonText: 'Read more', buttonUrl: 'https://example.com' }),
      s({ type: 'image-text', heading: 'Image on the right', text: 'Flipped.', imageUrl: IMG, imagePosition: 'right' }),
      s({ type: 'gallery', heading: 'Gallery', images: [1, 2, 3, 4].map((n) => ({ url: IMG, alt: `Photo ${n}` })) }),
      s({ type: 'image-block', imageUrl: IMG, imageAlt: 'Wide photo' }),
      s({ type: 'feature-list', heading: 'Why us', features: [{ title: 'Local', description: 'Made nearby.' }, { title: 'Fair', description: 'Fair prices.' }] }),
      s({ type: 'feature-list', heading: 'Grid', layout: 'grid', features: [1, 2, 3, 4].map((n) => ({ title: `Point ${n}`, description: 'Detail.' })) }),
      s({ type: 'columns', columns: [{ heading: 'One', text: 'Left', imageUrl: IMG }, { heading: 'Two', text: 'Right', imageUrl: IMG }] }),
      s({ type: 'columns', columns: [{ heading: 'A', text: 'a' }, { heading: 'B', text: 'b' }, { heading: 'C', text: 'c' }] }),
      s({ type: 'testimonial', quote: 'Lovely shop.', author: 'Sam' }),
      s({ type: 'testimonials', testimonials: [{ quote: 'Great.', author: 'A' }, { quote: 'Good.', author: 'B' }] }),
      s({ type: 'quote', quote: 'Buy less, choose well.', author: 'Someone' }),
      s({ type: 'stats', stats: [{ value: '12', label: 'Years open' }, { value: '300', label: 'Regulars' }, { value: '4', label: 'Shops' }] }),
      s({ type: 'pricing-table', plans: [{ name: 'Basic', price: '$5', features: ['One'] }, { name: 'Plus', price: '$9', features: ['Two'], highlighted: true }] }),
      s({ type: 'announcement', heading: 'Closed Monday', text: 'Back Tuesday.' }),
      s({ type: 'coupon', heading: '10% off', code: 'SPRING10', expiryText: 'Ends Sunday' }),
      s({ type: 'cta', heading: 'Come by', text: 'Open until 7.', buttonText: 'Get directions', buttonUrl: 'https://example.com' }),
      s({ type: 'button', buttonText: 'Shop', buttonUrl: 'https://example.com' }),
      s({ type: 'video', videoUrl: 'https://www.youtube.com/watch?v=abc', heading: 'Watch' }),
      s({ type: 'table', tableRows: [['Day', 'Hours'], ['Mon', '9–5'], ['Tue', '9–5']] }),
      s({ type: 'code-block', text: 'npm i', language: 'bash' }),
      s({ type: 'divider' }),
      s({ type: 'spacer', spacerHeight: 24 }),
      s({ type: 'social-links', socialLinks: [{ platform: 'instagram', url: 'https://instagram.com/x' }, { platform: 'facebook', url: 'https://facebook.com/x' }] }),
      s({ type: 'html', html: '<p>Custom</p>' }),
      s({ type: 'footer', text: 'You get this because you shop with us.', address: '1 High St, Town', unsubscribeUrl: '{{unsubscribe}}' }),
    ],
  };
}

/** What the AI returns for a shop's new-arrivals email (written by hand), before applyLayout tidies it. */
function shopEmail(): GeneratedEmail & { layout: string } {
  return {
    subject: 'New linen aprons',
    previewText: 'Three colours, made in small batches',
    emailType: 'promotional',
    layout: 'shop-new-arrivals',
    sections: [
      { type: 'header', tagline: 'Kitchen goods' },
      { type: 'hero', heading: 'New linen aprons are here', subheading: 'Three colours, from $28.', imageUrl: IMG, imageAlt: 'Aprons', buttonText: 'Shop new arrivals', buttonUrl: 'https://example.com', backgroundGradient: 'linear-gradient(135deg, #111 0%, #222 100%)' },
      { type: 'product', heading: 'Just in', products: [1, 2, 3].map((n) => ({ name: `Apron ${n}`, price: '$28.00', imageUrl: IMG, url: 'https://example.com' })) },
      { type: 'stats', stats: [{ value: '10K+', label: 'Happy customers' }] },
      { type: 'cta', heading: 'Find your colour', text: 'Free shipping over $50.', buttonText: 'Shop all', buttonUrl: 'https://example.com', backgroundColor: '#101010' },
      { type: 'footer', text: 'You get this because you signed up at Corner Shop.', address: '1 High St, Town' },
    ],
  };
}

interface Problem { email: string; rule: string; detail: string }

/** Width of the content box a tag sits in, worked out from the width attributes of the cells and tables around it. */
function slotWidths(html: string): Array<{ tag: string; slot: number }> {
  // Walk the tags in order, keeping a stack of open table/td with the width each one gives its contents.
  const out: Array<{ tag: string; slot: number }> = [];
  const stack: Array<{ name: string; inner: number }> = [];
  const re = /<\/?(table|td|th|img)\b[^>]*>/gi;
  const current = () => (stack.length ? stack[stack.length - 1].inner : EMAIL_WIDTH);
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const tag = m[0];
    const name = m[1].toLowerCase();
    if (tag.startsWith('</')) {
      const i = stack.map((s) => s.name).lastIndexOf(name === 'th' ? 'td' : name);
      if (i >= 0) stack.length = i;
      continue;
    }
    if (name === 'img') {
      out.push({ tag, slot: current() });
      continue;
    }
    const outer = current();
    const style = /style="([^"]*)"/i.exec(tag)?.[1] ?? '';
    let w = outer;
    const attr = /\swidth="(\d+)(%?)"/i.exec(tag);
    if (attr) w = attr[2] ? Math.round((outer * Number(attr[1])) / 100) : Math.min(outer, Number(attr[1]));
    const cssW = /(?:^|;)\s*width:\s*(\d+)(px|%)/i.exec(style);
    if (cssW) w = cssW[2] === '%' ? Math.round((outer * Number(cssW[1])) / 100) : Math.min(outer, Number(cssW[1]));
    const maxW = /max-width:\s*(\d+)px/i.exec(style);
    if (maxW) w = Math.min(w, Number(maxW[1]));
    if (name === 'td' || name === 'th') {
      const pad = /(?:^|;)\s*padding:\s*([^;]+)/i.exec(style)?.[1];
      let left = 0, right = 0;
      if (pad) {
        const parts = pad.trim().split(/\s+/).map((p) => parseInt(p, 10) || 0);
        right = parts.length === 1 ? parts[0] : parts[1];
        left = parts.length === 1 ? parts[0] : parts.length === 4 ? parts[3] : parts[1];
      }
      const pl = /padding-left:\s*(\d+)px/i.exec(style); if (pl) left = Number(pl[1]);
      const pr = /padding-right:\s*(\d+)px/i.exec(style); if (pr) right = Number(pr[1]);
      w = Math.max(0, w - left - right);
    }
    stack.push({ name: name === 'th' ? 'td' : name, inner: w });
  }
  return out;
}

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

function check(label: string, html: string): Problem[] {
  const problems: Problem[] = [];
  const add = (rule: string, detail: string) => problems.push({ email: label, rule, detail });
  const body = html.replace(/<!--[\s\S]*?-->/g, '');

  // A see-through layer over a photo is fine (the photo shows through; Outlook shows the solid colour beside it).
  const seeThrough = findSeeThroughColors(html);
  if (seeThrough.length) add('see-through colour', `${seeThrough.length}×, e.g. ${seeThrough[0].slice(0, 100)}`);

  const paddedTables = (body.match(/<table\b[^>]*style="[^"]*\bpadding(?:-(?:top|bottom|left|right))?\s*:\s*(?!0(?:px)?\s*[;"])[^"]*"/gi) ?? []);
  if (paddedTables.length) add('padding on a table', `${paddedTables.length}× e.g. ${(/style="([^"]*)"/.exec(paddedTables[0] ?? "")?.[1] ?? '').slice(0, 120)}`);

  for (const { tag, slot } of slotWidths(body)) {
    const w = /\swidth="(\d+)"/i.exec(tag);
    const src = /src="([^"]*)"/i.exec(tag)?.[1] ?? '';
    if (!w) { if (!/tracking|pixel/i.test(src)) add('image without width attribute', src.slice(0, 80)); continue; }
    if (Number(w[1]) > slot + 1) add('image wider than its space', `width="${w[1]}" in a ${slot}px space: ${src.slice(0, 60)}`);
  }

  // The footer is everything after the last horizontal rule (the footer block opens with one).
  const hrAt = body.lastIndexOf('<hr');
  const footerHtml = body.slice(hrAt);
  // Its background: the footer block's own, else the email frame's.
  const footerTable = body.slice(body.lastIndexOf('<table', hrAt), hrAt);
  const frameBg = /class="em-wrap"[^>]*background-color:\s*(#[0-9a-f]{6})/i.exec(body)?.[1] ?? '#ffffff';
  const footerBg = /background-color:\s*(#[0-9a-f]{6})/i.exec(footerTable)?.[1] ?? frameBg;
  for (const fm of footerHtml.matchAll(/<(?:p|a|span|td)\b[^>]*style="([^"]*)"[^>]*>([^<]*)/gi)) {
    const size = /font-size:\s*(\d+)px/i.exec(fm[1]);
    if (size && Number(size[1]) < 13 && fm[2].trim()) add('footer text too small', `${size[1]}px: "${fm[2].trim().slice(0, 40)}"`);
    const color = /(?:^|;)\s*color:\s*(#[0-9a-f]{6})/i.exec(fm[1]);
    if (color && fm[2].trim()) {
      const bg = footerBg;
      const ratio = contrast(color[1], bg);
      if (ratio < 4.5) add('footer text too faint', `${ratio.toFixed(1)}:1 (${color[1]} on ${bg}): "${fm[2].trim().slice(0, 40)}"`);
    }
  }

  const checked = checkEmailHtml(html);
  for (const f of checked.findings) if (f.severity === 'bad') add(`checker: ${f.id}`, f.title);
  return problems;
}

async function main() {
  const writeHtml = process.argv.includes('--html');
  const outDir = path.join(process.cwd(), '.email-check');
  if (writeHtml) fs.mkdirSync(outDir, { recursive: true });

  const emails: Array<{ label: string; email: GeneratedEmail; style: DesignStyle; brand: BrandProfile }> = [];
  for (const style of STYLES) emails.push({ label: `all-blocks/${style}`, email: allBlocks(), style, brand });
  const palette = buildEmailPalette(brand.primary_color, brand.background_color, brand.secondary_color);
  for (const style of STYLES) {
    const page = { color: styleConfigs[style].bodyBg, text: styleConfigs[style].bodyColor, dark: style === 'cyberpunk' };
    emails.push({ label: `ai-shop/${style}`, email: applyLayout(shopEmail(), 'shop', palette, page), style, brand });
  }
  for (const meta of await getAllTemplatesMeta()) {
    const tpl = await loadTemplate(meta.slug);
    if (!tpl) continue;
    emails.push({ label: `template/${meta.slug}`, email: tpl.email, style: meta.style, brand: previewBrand(meta) });
  }

  const problems: Problem[] = [];
  const sizes: string[] = [];
  for (const e of emails) {
    const { html } = await generateEmailHtml(e.email, e.style, e.brand);
    if (writeHtml) fs.writeFileSync(path.join(outDir, `${e.label.replace(/\//g, '__')}.html`), html);
    sizes.push(`${e.label}: ${(new TextEncoder().encode(html).length / 1024).toFixed(1)} KB`);
    problems.push(...check(e.label, html));
  }

  const byRule = new Map<string, Problem[]>();
  for (const p of problems) byRule.set(p.rule, [...(byRule.get(p.rule) ?? []), p]);
  console.log(`Checked ${emails.length} emails.`);
  console.log(sizes.join('\n'));
  if (problems.length === 0) {
    console.log('\nNo problems found.');
    return;
  }
  for (const [rule, list] of byRule) {
    console.log(`\n✗ ${rule}: ${list.length}`);
    const seen = new Set<string>();
    for (const p of list) {
      const key = p.detail;
      if (seen.has(key)) continue;
      seen.add(key);
      console.log(`  ${p.email}  ${p.detail}`);
      if (seen.size >= 12) { console.log('  …'); break; }
    }
  }
  process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
