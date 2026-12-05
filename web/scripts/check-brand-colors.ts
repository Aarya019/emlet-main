/**
 * Runs the brand-colour reader on saved pages and checks it picks what a person sees.
 *   npx tsx scripts/check-brand-colors.ts [extra-dir]
 * Fixtures live in scripts/fixtures/brand-sites/*.json: { name, html, css, expect: { primary, secondary?, background? } }.
 * An extra directory of saved real sites (<domain>/page.html, styles.css, expect.json) can be passed too.
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { extractSiteColors, colorDistance } from '../src/lib/brand/site-colors';

interface Case { name: string; html: string; css: string; expect: { primary?: string; secondary?: string; background?: string } }

const cases: Case[] = [];
const fixtures = join(__dirname, 'fixtures', 'brand-sites');
for (const f of readdirSync(fixtures).filter((f) => f.endsWith('.json'))) cases.push(JSON.parse(readFileSync(join(fixtures, f), 'utf8')));
const extra = process.argv[2];
if (extra && existsSync(extra)) {
  for (const d of readdirSync(extra)) {
    const dir = join(extra, d);
    const read = (n: string) => (existsSync(join(dir, n)) ? readFileSync(join(dir, n), 'utf8') : '');
    const exp = read('expect.json');
    cases.push({ name: d, html: read('page.html'), css: read('styles.css'), expect: exp ? JSON.parse(exp) : {} });
  }
}

const close = (a?: string, b?: string) => !!a && !!b && colorDistance(a, b) < 28;
let failed = 0;
for (const c of cases) {
  // As the live reader does: the page's own <style> blocks come first, then its stylesheets.
  const inline = [...c.html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n');
  const got = extractSiteColors(c.html, `${inline}\n${c.css}`);
  const checks = (['primary', 'secondary', 'background'] as const).filter((k) => c.expect[k]);
  const bad = checks.filter((k) => !close(got[k], c.expect[k]));
  if (bad.length) failed++;
  console.log(`${bad.length ? 'FAIL' : 'ok  '}  ${c.name}`);
  console.log(`      got primary ${got.primary ?? '-'}  secondary ${got.secondary ?? '-'}  background ${got.background ?? '-'}  text ${got.text ?? '-'}`);
  if (bad.length) console.log(`      expected ${bad.map((k) => `${k} ${c.expect[k]}`).join(', ')}\n      ${got.reasons.join('\n      ')}`);
}
console.log(`\n${cases.length - failed}/${cases.length} sites read as expected`);
process.exit(failed ? 1 : 0);
