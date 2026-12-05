/**
 * Pexels + Pixabay image fetching utility.
 * Docs: https://www.pexels.com/api/documentation/ / https://pixabay.com/api/docs/
 *
 * Set PEXELS_API_KEY and PIXABAY_API_KEY in .env.local
 * Pexels free tier: 200 requests/hour, no attribution required for commercial use.
 * Pixabay free tier: ~100 requests/minute, no attribution required.
 *
 * Pexels is tried first (better relevance ranking); Pixabay is the fallback
 * for when Pexels' hourly quota is exhausted or a search comes back empty.
 */

const PEXELS_API_BASE = 'https://api.pexels.com/v1';
const PIXABAY_API_BASE = 'https://pixabay.com/api/';

// Pexels and Pixabay both accept a named-color filter but disagree on one name.
const PIXABAY_COLOR_ALIASES: Record<string, string> = { violet: 'lilac' };

interface PexelsPhoto {
  id: number;
  width: number;
  height: number;
  alt: string;
  /** The photo's average colour, e.g. "#978E82". */
  avg_color?: string;
  src: {
    original: string;
    large2x: string;
    large: string;
    medium: string;
    small: string;
    portrait: string;
    landscape: string;
    tiny: string;
  };
}

interface PexelsSearchResponse {
  photos: PexelsPhoto[];
  total_results: number;
  page: number;
  per_page: number;
}

interface PixabayHit {
  id: number;
  imageWidth: number;
  imageHeight: number;
  largeImageURL: string;
  /** Comma-separated tags, e.g. "coffee, cup, latte". */
  tags?: string;
}

interface PixabaySearchResponse {
  total: number;
  totalHits: number;
  hits: PixabayHit[];
}

type ImageOrientation = 'landscape' | 'portrait' | 'square';
type ImageSize = 'large' | 'medium' | 'small';

/** Provider-agnostic so Pexels and Pixabay candidates can be scored and picked with the same logic. */
interface RankedCandidate {
  id: string; // namespaced per provider (e.g. "pexels-123") so cross-provider IDs can never collide
  width: number;
  height: number;
  url: string;
  score: number;
  /** Whether the photo's description names the keyword's item; undefined when there is no clear item. */
  onTopic?: boolean;
}

/**
 * Per design style: words appended to every photo search and a colour filter.
 *
 * Both are now empty on purpose. The old ones ("minimal bright clean" with a white filter, "editorial film
 * grain" with a gray filter, "cozy warm" with gray...) pushed every search towards washed-out, grey or
 * beige-on-white stock shots, which is a big part of why photos looked flat and fake. A plain, concrete search
 * ("ceramic mugs on a shelf") returns real-looking, colourful photos; the design style is carried by the
 * email's type and colours, not by bending the photos.
 */
export const styleImageConfig: Record<string, { modifier: string; color: string }> = {
  simple:      { modifier: '', color: '' },
  minimalist:  { modifier: '', color: '' },
  editorial:   { modifier: '', color: '' },
  retro:       { modifier: '', color: '' },
  brutalist:   { modifier: '', color: '' },
  cyberpunk:   { modifier: '', color: '' },
  handwritten: { modifier: '', color: '' },
  bauhaus:     { modifier: '', color: '' },
};

/**
 * Score a candidate photo. Relevance (the provider's own result ranking) is
 * the primary driver — a smoothly-decaying weight by list position — with
 * aspect ratio fit as a strong secondary factor. Resolution is only a light
 * tie-breaker: `size: large` already guarantees a 24MP+ floor server-side, so
 * raw pixel count must not be allowed to dominate and override relevance
 * (previously a much higher-res but less relevant photo could always win).
 */
function scoreCandidate(
  dims: { width: number; height: number },
  index: number,
  orientation: ImageOrientation,
  preferPanoramic: boolean,
): number {
  const relevance = 1 / (1 + index * 0.05);

  let ratioBonus = 1;
  if (orientation === 'landscape') {
    const ratio = dims.width / dims.height;
    if (ratio < 1.1) return 0; // skip near-square photos entirely
    const idealRatio = preferPanoramic ? 1.9 : 1.5;
    const tolerance = preferPanoramic ? 0.08 : 0.12;
    ratioBonus = Math.max(0.15, 1 - Math.abs(ratio - idealRatio) * tolerance);
  } else if (orientation === 'square') {
    const diff = Math.abs(dims.width / dims.height - 1);
    ratioBonus = Math.max(0.2, 1 - diff * 2);
  }

  const megapixels = (dims.width * dims.height) / 1_000_000;
  const resolutionBonus = Math.min(1, 0.92 + megapixels / 600);

  return relevance * ratioBonus * resolutionBonus;
}

/**
 * How much a photo looks like what real brand emails use, as a multiplier on its score (about 0.4 to 1.15).
 *
 * Studied from brand emails (Really Good Emails, Litmus, Klaviyo and Campaign Monitor write-ups): the product
 * is the hero, close and well lit, on a real surface with room around it; people appear using the product, not
 * posing for the camera. What gives stock away: smiling models looking at the lens, offices and laptops,
 * handshakes, objects cut out on pure white, renders and illustrations, and loud oversaturated colour.
 * Only the photo's description, tags and average colour are known, so this is a nudge on the provider's
 * ranking, never a filter.
 */
const STOCK_LOOK = /\b(smil(e|es|ing)|laugh(s|ing)?|posing|poses|portrait of|looking at (the )?camera|businessm[ae]n|businesswom[ae]n|office|laptop|computer|thumbs? up|handshake|teamwork|meeting|isolated|white background|cut ?out|3d|render(ing)?|illustration|vector|mock-?up|copy ?space|concept(ual)?|celebrat(e|ing|ion))\b/gi;
const PERSON = /\b(man|woman|men|women|girl|boy|guy|lady|person|people|model|couple|family|friends)\b/i;
const STYLED = /\b(close-?up|macro|detail|texture|flat ?lay|still life|hands?|holding|pouring|on (a |the )?(wooden|wood|linen|marble|stone|ceramic|table|shelf|counter|tray|plate)|natural light|daylight|window light|morning light)\b/i;
const STOP = new Set(['a', 'an', 'the', 'of', 'on', 'in', 'with', 'and', 'for', 'at', 'to']);

/**
 * The item a photo keyword is about, so a photo can be checked for showing it.
 * "cortado in a glass on a wooden table" -> cortado; "cup of hot chocolate with marshmallows" -> hot chocolate;
 * "barista pouring latte art" -> latte. Returns null when no clear item can be found.
 */
const PREPOSITIONS = new Set(['on', 'in', 'with', 'at', 'by', 'from', 'near', 'under', 'over', 'beside', 'against', 'inside', 'for', 'around', 'into', 'onto', 'next', 'behind', 'atop', 'during']);
// Words that describe the shot rather than the thing in it.
const GENERIC = new Set(['art', 'shot', 'photo', 'photography', 'image', 'picture', 'close', 'closeup', 'detail', 'details', 'texture', 'scene', 'view', 'still', 'life', 'setup', 'arrangement', 'display', 'background', 'aesthetic', 'style', 'mood', 'vibe', 'top', 'overhead', 'flat', 'lay', 'flatlay', 'light', 'lighting', 'natural', 'warm', 'cozy', 'minimal', 'minimalist', 'modern', 'rustic', 'bright', 'soft', 'moody', 'editorial', 'lifestyle', 'product']);
// Two-word items, and words a description may use for the item instead.
const COMPOUNDS = ['flat white', 'hot chocolate', 'cold brew', 'iced coffee', 'iced tea', 'ice cream', 'french press', 'pour over'];
const COFFEE = ['coffee', 'espresso'];
const ALIASES: Record<string, string[]> = {
  cortado: COFFEE, latte: COFFEE, cappuccino: COFFEE, espresso: ['coffee'], macchiato: COFFEE, americano: COFFEE,
  mocha: COFFEE, 'flat white': COFFEE, 'cold brew': ['coffee', 'iced coffee'], 'iced coffee': ['coffee'],
  chai: ['tea'], matcha: ['tea', 'green tea'], turmeric: ['golden'], golden: ['turmeric'], hojicha: ['tea'], 'hot chocolate': ['cocoa'], cocoa: ['hot chocolate'],
  'ice cream': ['gelato'], gelato: ['ice cream'], 'pour over': ['coffee'], 'french press': ['coffee'],
  sneaker: ['shoe', 'trainer'], tee: ['t-shirt', 'shirt'], hoodie: ['sweatshirt'],
};

const FLAVOURED = new Set(['matcha', 'chai', 'turmeric', 'golden', 'beetroot', 'ube', 'lavender', 'rose', 'hojicha']);

export interface PhotoSubject { head: string; aliases: string[]; phrase: string }

function stemWord(w: string): string {
  if (w.length <= 3) return w;
  if (/(ss|us|is)$/.test(w)) return w;
  if (/ies$/.test(w)) return w.slice(0, -3) + 'y';
  if (/(ches|shes|xes|sses)$/.test(w)) return w.slice(0, -2);
  return w.replace(/s$/, '');
}

function wordIn(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[\\s-]+');
  return new RegExp(`\\b${escaped}`, 'i').test(text);
}

export function photoSubject(keyword: string): PhotoSubject | null {
  const words = keyword.toLowerCase().split(/[^a-z-]+/).filter(Boolean);
  const cut = words.findIndex((w, i) => i > 0 && PREPOSITIONS.has(w));
  const subjectWords = (cut === -1 ? words : words.slice(0, cut)).filter((w) => !STOP.has(w));
  if (!subjectWords.length) return null;
  const phrase = subjectWords.join(' ');

  const compound = COMPOUNDS.find((c) => ` ${phrase} `.includes(` ${c} `));
  if (compound) return { head: compound, aliases: ALIASES[compound] ?? [], phrase };

  for (let i = subjectWords.length - 1; i >= 0; i--) {
    const w = subjectWords[i];
    if (w.length < 3 || GENERIC.has(w) || /ing$/.test(w) || /(ed|ly)$/.test(w)) continue;
    // "matcha latte" is a matcha drink, not a coffee: a flavour before latte or tea names the item.
    const before = subjectWords[i - 1];
    if ((w === 'latte' || w === 'lattes' || w === 'tea') && before && FLAVOURED.has(before)) {
      return { head: before, aliases: ALIASES[before] ?? [], phrase };
    }
    const head = stemWord(w);
    return { head, aliases: ALIASES[head] ?? ALIASES[w] ?? [], phrase };
  }
  return null;
}

export function mentionsSubject(text: string, subject: PhotoSubject): boolean {
  return [subject.head, ...subject.aliases].some((w) => wordIn(text, w));
}

function hexHsl(hex: string): { s: number; l: number } | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
  return { s, l };
}

export function photoStyleFactor(keyword: string, description: string, avgColor?: string): number {
  const text = description.toLowerCase();
  const kw = keyword.toLowerCase();
  let f = 1;

  if (text) {
    // Stock tells, unless the brief asked for that very thing ("laptop on desk" for a software brand).
    const tells = new Set((text.match(STOCK_LOOK) ?? []).map((t) => t.toLowerCase()).filter((t) => !kw.includes(t)));
    f *= Math.pow(0.7, Math.min(tells.size, 3));
    // A person the keyword didn't ask for: product-led emails show the product.
    if (PERSON.test(text) && !PERSON.test(kw) && !/\bhands?\b/.test(text)) f *= 0.82;
    if (STYLED.test(text)) f *= 1.08;
    // On topic: the photo has to show the thing itself. Sharing any word used to be enough, so "cortado on a
    // wooden table" could win with a photo of a wooden table and no coffee in it. Now the subject (the item
    // before "on", "with", "in"...) must be named in the description, or the photo drops well down the list.
    const subject = photoSubject(keyword);
    if (subject && !mentionsSubject(text, subject)) {
      f *= 0.35;
    } else if (!subject) {
      const words = kw.split(/[^a-z]+/).filter((w) => w.length > 2 && !STOP.has(w));
      if (words.length && !words.some((w) => wordIn(text, stemWord(w)))) f *= 0.85;
    }
  }

  const hsl = avgColor ? hexHsl(avgColor) : null;
  if (hsl) {
    if (hsl.l > 0.88) f *= 0.8; // mostly white: an object on a seamless white sweep
    else if (hsl.l < 0.12) f *= 0.85; // mostly black
    if (hsl.s > 0.6 && hsl.l > 0.25 && hsl.l < 0.75) f *= 0.85; // loud, oversaturated colour
  }
  return f;
}

/**
 * Search Pexels for a keyword and return every candidate ranked best-first.
 * Requests the max page size (80) so there's a large pool to pick a good,
 * on-topic, well-composed photo from — costs the same single API call as a
 * smaller page.
 */
async function rankPexelsCandidates(
  keyword: string,
  orientation: ImageOrientation,
  size: ImageSize,
  color: string | undefined,
  preferPanoramic: boolean,
  query = keyword,
): Promise<RankedCandidate[]> {
  const apiKey = process.env.PEXELS_API_KEY;
  if (!apiKey) {
    console.warn('PEXELS_API_KEY is not set. Skipping image fetch.');
    return [];
  }

  try {
    const params = new URLSearchParams({
      query,
      per_page: '80', // Pexels' max page size — same request cost, bigger candidate pool
      page: '1',
      orientation,
      size,
    });

    // Optional color filter — keeps images on-palette for the design style
    if (color) params.set('color', color);

    const response = await fetch(`${PEXELS_API_BASE}/search?${params}`, {
      headers: {
        Authorization: apiKey,
      },
      // Cache identical keyword lookups for 24 hours via Next.js data cache.
      // Same keyword won't hit Pexels again until revalidation, making
      // repeat generations near-instant and saving rate-limit quota.
      next: { revalidate: 86400 },
    });

    if (!response.ok) {
      console.error(`Pexels API error: ${response.status} ${response.statusText}`);
      return [];
    }

    const data: PexelsSearchResponse = await response.json();
    const subject = photoSubject(keyword);

    if (!data.photos || data.photos.length === 0) {
      console.warn(`No Pexels results for query: "${query}"`);
      return [];
    }

    return data.photos
      .map((photo, index): RankedCandidate => ({
        id: `pexels-${photo.id}`,
        width: photo.width,
        height: photo.height,
        // `large2x` (2560px wide) gives sharp images on retina/HiDPI displays
        url: photo.src.large2x,
        score: scoreCandidate(photo, index, orientation, preferPanoramic) * photoStyleFactor(keyword, photo.alt ?? '', photo.avg_color),
        onTopic: subject ? mentionsSubject((photo.alt ?? '').toLowerCase(), subject) : undefined,
      }))
      .filter(c => c.score > 0)
      .sort((a, b) => b.score - a.score);
  } catch (error) {
    console.error(`Failed to fetch Pexels image for "${keyword}":`, error);
    return [];
  }
}

/**
 * Search Pixabay for a keyword and return every candidate ranked best-first.
 */
async function rankPixabayCandidates(
  keyword: string,
  orientation: ImageOrientation,
  color: string | undefined,
  preferPanoramic: boolean,
): Promise<RankedCandidate[]> {
  const apiKey = process.env.PIXABAY_API_KEY;
  if (!apiKey) {
    console.warn('PIXABAY_API_KEY is not set. Skipping Pixabay fetch.');
    return [];
  }

  try {
    // Unlike Pexels' semantic/ML relevance ranking, Pixabay matches queries
    // against a small set of manually-assigned tags per photo (~5). The
    // keywords this app sends are already 5-8 words on their own (per the AI's
    // IMAGE KEYWORD RULES) before a 3-4 word style modifier gets appended on
    // top — an 8-12 word query against a 5-tag index returns scattershot,
    // often off-topic matches. Trim to the leading words (always the actual
    // subject — the modifier is only ever appended after) so Pixabay gets a
    // short, focused query it can actually match well.
    const pixabayQuery = keyword.split(/\s+/).slice(0, 5).join(' ');

    const params = new URLSearchParams({
      key: apiKey,
      q: pixabayQuery,
      image_type: 'photo',
      per_page: '80', // Pixabay's max-ish page size (3-200) — same request cost, bigger pool
      safesearch: 'true',
      orientation: orientation === 'portrait' ? 'vertical' : orientation === 'landscape' ? 'horizontal' : 'all',
    });

    // Optional color filter — keeps images on-palette for the design style
    if (color) params.set('colors', PIXABAY_COLOR_ALIASES[color] ?? color);

    const response = await fetch(`${PIXABAY_API_BASE}?${params}`, {
      // Cache identical keyword lookups for 24 hours via Next.js data cache.
      next: { revalidate: 86400 },
    });

    if (!response.ok) {
      console.error(`Pixabay API error: ${response.status} ${response.statusText}`);
      return [];
    }

    const data: PixabaySearchResponse = await response.json();

    if (!data.hits || data.hits.length === 0) {
      console.warn(`No Pixabay results for query: "${pixabayQuery}" (from keyword: "${keyword}")`);
      return [];
    }

    return data.hits
      .map((hit, index): RankedCandidate => ({
        id: `pixabay-${hit.id}`,
        width: hit.imageWidth,
        height: hit.imageHeight,
        url: hit.largeImageURL,
        score: scoreCandidate({ width: hit.imageWidth, height: hit.imageHeight }, index, orientation, preferPanoramic)
          * photoStyleFactor(keyword, hit.tags ?? ''),
      }))
      .filter(c => c.score > 0)
      .sort((a, b) => b.score - a.score);
  } catch (error) {
    console.error(`Failed to fetch Pixabay image for "${keyword}":`, error);
    return [];
  }
}

/**
 * Rank candidates, trying one provider then falling back to the other if the
 * first comes back empty — a 429/quota error, any other API error, or a
 * genuine no-match. This is the single point both `fetchPexelsImage` and
 * `batchFetchPexelsImages` go through.
 */
async function rankImageCandidates(
  keyword: string,
  orientation: ImageOrientation,
  size: ImageSize,
  color: string | undefined,
  preferPanoramic: boolean,
): Promise<RankedCandidate[]> {
  let pexelsResults = await rankPexelsCandidates(keyword, orientation, size, color, preferPanoramic);

  // A long keyword can pull back photos of the setting with the item missing ("cortado on a wooden table"
  // finds wooden tables). When none of the leading photos shows the item, search once more for the item
  // alone and rank both lists together against the full keyword, so the item wins and the setting still counts.
  const subject = photoSubject(keyword);
  if (subject && subject.phrase !== keyword.toLowerCase().trim()) {
    const onTopic = (c: RankedCandidate) => c.onTopic !== false;
    if (!pexelsResults.slice(0, 10).some(onTopic)) {
      const extra = await rankPexelsCandidates(keyword, orientation, size, color, preferPanoramic, subject.phrase);
      const seen = new Set(pexelsResults.map((c) => c.id));
      pexelsResults = [...pexelsResults, ...extra.filter((c) => !seen.has(c.id))].sort((a, b) => b.score - a.score);
    }
  }
  if (pexelsResults.length > 0) return pexelsResults;

  console.warn(`Pexels had no usable results for "${keyword}" — falling back to Pixabay`);
  return rankPixabayCandidates(keyword, orientation, color, preferPanoramic);
}

/**
 * Pick a candidate, preferring ones not already used elsewhere in this email
 * (avoids two sections showing the identical stock photo). Picks randomly
 * among the top near-ties (within 15% of the best score) rather than always
 * the single top-ranked photo, so repeat searches for the same keyword —
 * including ones served from the 24h response cache — don't always resolve
 * to the literal same image across different generations.
 */
function pickWithVariety(ranked: RankedCandidate[], usedPhotoIds: Set<string>): RankedCandidate | null {
  const available = ranked.filter(c => !usedPhotoIds.has(c.id));
  // If every good candidate is already used elsewhere in this email (rare —
  // only happens with very few results for a very specific keyword), fall
  // back to allowing reuse rather than showing no image at all.
  const pool = available.length > 0 ? available : ranked;
  if (pool.length === 0) return null;

  const topScore = pool[0].score;
  const nearTies = pool.filter(c => c.score >= topScore * 0.85).slice(0, 5);
  return nearTies[Math.floor(Math.random() * nearTies.length)];
}

/**
 * Search Pexels for a photo matching the keyword.
 * Returns a permanent CDN URL suitable for embedding in emails.
 *
 * @param preferPanoramic - When true (background images), favour very wide
 *   aspect ratios (1.6–3:1). When false (content images), favour well-composed
 *   editorial shots peaking around 1.5:1.
 */
export async function fetchPexelsImage(
  keyword: string,
  orientation: ImageOrientation = 'landscape',
  size: ImageSize = 'large',
  color?: string,
  preferPanoramic = false,
): Promise<string | null> {
  const ranked = await rankImageCandidates(keyword, orientation, size, color, preferPanoramic);
  const pick = pickWithVariety(ranked, new Set());
  return pick?.url ?? null;
}

/**
 * Batch-fetch Pexels images for multiple keywords, deduplicating requests.
 * Also ensures no two keywords in the same batch (i.e. the same email) end up
 * with the identical photo, by tracking already-picked photo IDs across the
 * whole batch and skipping them when assigning the next keyword's image.
 * Returns a map of keyword → URL (or null if fetch failed).
 */
export async function batchFetchPexelsImages(
  keywords: Array<{ keyword: string; orientation?: ImageOrientation; color?: string; preferPanoramic?: boolean }>
): Promise<Record<string, string | null>> {
  const uniqueEntries = [...new Map(keywords.map(k => [k.keyword, k])).values()];

  const candidateLists = await Promise.all(
    uniqueEntries.map(async ({ keyword, orientation = 'landscape', color, preferPanoramic = false }) => ({
      keyword,
      ranked: await rankImageCandidates(keyword, orientation, 'large', color, preferPanoramic),
    }))
  );

  const usedPhotoIds = new Set<string>();
  const results: Record<string, string | null> = {};

  for (const { keyword, ranked } of candidateLists) {
    const pick = pickWithVariety(ranked, usedPhotoIds);
    if (pick) {
      usedPhotoIds.add(pick.id);
      results[keyword] = pick.url;
    } else {
      results[keyword] = null;
    }
  }

  return results;
}
