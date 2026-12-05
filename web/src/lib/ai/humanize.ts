import type { EmailSection, GeneratedEmail } from './claude';

/**
 * Takes the machine-made edges off a generated email's copy.
 *
 * The prompt asks for plain, human copy, but models still slip into the same habits, and those habits are
 * what make readers think "AI wrote this": em dashes everywhere, Title Case Headings, a stack of exclamation
 * marks, a label above every heading, and the same handful of words (elevate, curated, indulge, unlock...).
 *
 * `tidyCopy` fixes the ones that can be fixed safely by rule. `findAiPhrases` lists the stock phrases that need
 * rewording (a rule can't reword them), so the caller can ask the model to rewrite just those lines.
 */

/** Stock marketing phrases that read as generated. Each is matched as whole words, any case. */
export const AI_PHRASES: Array<[RegExp, string]> = ([
  'elevate', 'elevated', 'elevating', 'unlock', 'unlocks', 'unleash', 'indulge', 'indulgent', 'curated',
  'meticulously', 'game-?changer', 'next[- ]level', 'seamless(?:ly)?', 'effortless(?:ly)?', 'transform(?:ative|s)?',
  'journey', 'immerse', 'immersive', 'embark', 'delve', 'treat yourself', 'look no further',
  "(?:don't|do not) miss (?:out|it)", "you won't want to miss", 'something special', 'must-?have', "whether you're",
  "we(?:'re| are) (?:so )?(?:thrilled|excited|delighted) to", 'thrilled to', 'introducing', 'say hello to',
  'your new (?:favou?rite|go-to)', 'meet your new', 'the wait is over', 'level up', 'cozy up', 'crafted with (?:love|care)',
  'timeless', 'vibes', 'unparalleled', 'exquisite', 'sanctuary', 'symphony', 'tapestry', 'testament to', 'nestled',
  'boasts', 'revolutioni[sz]e', 'cutting-edge', 'state-of-the-art', 'best-in-class', 'world-class', 'ultimate',
  'irresistible', "in today's", 'embrace', 'dive into', 'at your fingertips', 'take (?:your|it) .{1,30} to the next level',
  'experience the', 'designed to (?:inspire|delight)', 'perfect blend', 'pure magic', 'a feast for', 'like never before',
  'one-of-a-kind', 'look and feel your best', 'secret weapon',
] as string[]).map((p) => [new RegExp(`(^|[^a-z])(${p})(?=$|[^a-z])`, 'i'), p]);

/** Headline patterns that read as generated: "Ready to ...?", "Not just X. It's Y.", "X: Y" taglines. */
const AI_HEADLINE_PATTERNS: RegExp[] = [
  /^(ready|looking|want|need|craving|searching) (to|for)\b.*\?$/i,
  /\bnot just (a|an|the)?\b.*[,.]\s*(it's|it is|this is)\b/i,
];

/** Fields that hold copy the model wrote (not product names, quotes, prices or links the user gave). */
type CopyPath = string;
interface CopyRef { path: CopyPath; get: () => string | undefined; set: (v: string | undefined) => void; heading: boolean }

function copyRefs(email: GeneratedEmail): CopyRef[] {
  const refs: CopyRef[] = [];
  const field = (path: string, obj: Record<string, unknown>, key: string, heading = false) => {
    if (typeof obj[key] !== 'string') return;
    refs.push({ path, heading, get: () => obj[key] as string | undefined, set: (v) => { obj[key] = v; } });
  };
  field('subject', email as unknown as Record<string, unknown>, 'subject', true);
  field('previewText', email as unknown as Record<string, unknown>, 'previewText');
  email.sections.forEach((s, i) => {
    const o = s as unknown as Record<string, unknown>;
    for (const k of ['heading', 'eyebrow', 'buttonText', 'secondaryButtonText']) field(`sections.${i}.${k}`, o, k, true);
    for (const k of ['subheading', 'intro', 'text', 'tagline', 'expiryText']) field(`sections.${i}.${k}`, o, k);
    if (s.type === 'footer') return; // footer text is plain legal copy; leave it
    s.products?.forEach((p, j) => field(`sections.${i}.products.${j}.description`, p as unknown as Record<string, unknown>, 'description'));
    s.images?.forEach((p, j) => field(`sections.${i}.images.${j}.caption`, p as unknown as Record<string, unknown>, 'caption'));
    s.features?.forEach((f, j) => {
      field(`sections.${i}.features.${j}.title`, f as unknown as Record<string, unknown>, 'title', true);
      field(`sections.${i}.features.${j}.description`, f as unknown as Record<string, unknown>, 'description');
    });
    s.columns?.forEach((c, j) => {
      field(`sections.${i}.columns.${j}.heading`, c as unknown as Record<string, unknown>, 'heading', true);
      field(`sections.${i}.columns.${j}.text`, c as unknown as Record<string, unknown>, 'text');
    });
  });
  return refs;
}

const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}]/gu;

/** Em dashes: people type a comma, a full stop or " - "; models reach for "—" in almost every paragraph. */
function fixDashes(text: string): string {
  return text
    // "word — word" or "word—word" between words: a comma reads naturally in nearly every case
    .replace(/(\S)\s*(?:—|--)\s*(?=\S)/g, (_m, before: string) => (/[,.;:!?]/.test(before) ? `${before} ` : `${before}, `))
    // a trailing dash at the end of a line
    .replace(/\s*(?:—|--)\s*$/g, '');
}

const ALWAYS_CAPITAL = /^(I|I'm|I've|I'll|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|Christmas|Easter|Halloween|Diwali|Eid|Hanukkah|Thanksgiving|Valentine's|Black|Cyber|Friday|Boxing|Mother's|Father's|New|Year|Year's|Day|Ramadan|Holi|Lunar)$/;

/** Words the user, the brand or the products spell with a capital (names, places, product lines). */
function properNouns(sources: string[]): Set<string> {
  const keep = new Set<string>();
  for (const src of sources) {
    const words = src.split(/\s+/);
    words.forEach((w, i) => {
      const clean = w.replace(/^[^\p{L}\d]+|[^\p{L}\d']+$/gu, '');
      if (!clean || !/^\p{Lu}/u.test(clean)) return;
      // A capital after a full stop (or as the first word) says nothing; mid-sentence it's a name.
      const prev = words[i - 1] ?? '';
      if (i === 0 || /[.!?:]$/.test(prev)) return;
      keep.add(clean);
    });
  }
  return keep;
}

/**
 * "Fresh Pastries For Your Weekend" -> "Fresh pastries for your weekend". Only for text that is clearly Title
 * Case (most of its longer words capitalised); names the user, brand or products capitalise stay as they are.
 */
export function toSentenceCase(text: string, keep: Set<string>): string {
  const words = text.split(/(\s+)/);
  const letters = words.filter((w) => /\p{L}/u.test(w));
  const long = letters.filter((w) => w.replace(/[^\p{L}]/gu, '').length > 3);
  if (letters.length < 3 || long.length < 2) return text;
  const capped = long.filter((w) => /^[^\p{L}]*\p{Lu}/u.test(w));
  if (capped.length / long.length < 0.75) return text;
  if (letters.every((w) => w === w.toUpperCase())) return text; // ALL CAPS: leave for the spam rules, not here
  let first = true;
  let afterStop = false;
  return words.map((w) => {
    if (!/\p{L}/u.test(w)) return w;
    const clean = w.replace(/^[^\p{L}\d]+|[^\p{L}\d']+$/gu, '');
    const out = (() => {
      if (first || afterStop) return w;
      if (keep.has(clean) || ALWAYS_CAPITAL.test(clean)) return w;
      if (clean.length > 1 && clean === clean.toUpperCase()) return w; // acronyms: UK, BOGO
      if (/\p{Lu}.*\p{Lu}/u.test(clean.slice(1))) return w; // camelCase brand words: iPhone, McQueen
      return w.toLowerCase();
    })();
    first = false;
    afterStop = /[.!?:]$/.test(w);
    return out;
  }).join('');
}

export interface TidyContext {
  /** The user's request: names they capitalise stay capitalised. */
  request: string;
  brandName?: string | null;
  /** Real product names (from the store or the email). */
  productNames?: string[];
}

/**
 * The rule-based clean-up. Mutates and returns the email.
 * - no emoji, no em dashes, at most one exclamation mark in the whole email
 * - headings, subject and buttons in sentence case
 * - no eyebrow label except on the hero, and none on the header
 */
export function tidyCopy(email: GeneratedEmail, ctx: TidyContext): GeneratedEmail {
  const names = [
    ...(ctx.productNames ?? []),
    ...email.sections.flatMap((s) => (s.products ?? []).map((p) => p.name ?? '')),
  ];
  const keep = properNouns([ctx.request, ...names.map((n) => `x ${n}`), ctx.brandName ? `x ${ctx.brandName}` : '']);
  for (const n of [...names, ctx.brandName ?? '']) for (const w of n.split(/\s+/)) if (/^\p{Lu}/u.test(w)) keep.add(w.replace(/[^\p{L}\d']+$/u, ''));

  for (const s of email.sections) {
    // A small label over every block is a template habit. Keep the hero's at most.
    if (s.type !== 'hero') delete s.eyebrow;
    if (s.type === 'header') delete s.tagline;
  }

  let exclamations = 0;
  for (const ref of copyRefs(email)) {
    let v = ref.get();
    if (!v) continue;
    v = v.replace(EMOJI, '').replace(/\s{2,}/g, ' ').trim();
    v = fixDashes(v);
    v = v.replace(/!+/g, () => {
      exclamations++;
      return exclamations === 1 ? '!' : '.';
    }).replace(/\.\./g, '.');
    if (ref.heading) v = toSentenceCase(v, keep);
    ref.set(v);
  }
  return email;
}

export interface AiPhraseHit { path: string; text: string; phrases: string[] }

/** Lines of copy that still contain stock AI phrases, for a targeted rewrite. */
export function findAiPhrases(email: GeneratedEmail): AiPhraseHit[] {
  const hits: AiPhraseHit[] = [];
  for (const ref of copyRefs(email)) {
    const text = ref.get();
    if (!text) continue;
    const phrases = AI_PHRASES.filter(([re]) => re.test(text)).map(([, p]) => p.replace(/\(\?:[^)]*\)|\\|\?|\.\{1,30\}/g, '').trim());
    if (ref.heading && AI_HEADLINE_PATTERNS.some((re) => re.test(text))) phrases.push('formula headline');
    if (phrases.length) hits.push({ path: ref.path, text, phrases });
  }
  return hits;
}

/** Puts rewritten lines back by path. Ignores paths it doesn't know (the model can't add fields this way). */
export function applyRewrites(email: GeneratedEmail, rewrites: Record<string, unknown>): GeneratedEmail {
  const refs = new Map(copyRefs(email).map((r) => [r.path, r]));
  for (const [path, value] of Object.entries(rewrites)) {
    const ref = refs.get(path);
    if (ref && typeof value === 'string' && value.trim()) ref.set(value.trim());
  }
  return email;
}

export type { EmailSection };
