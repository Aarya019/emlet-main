/**
 * First-touch marketing attribution: which channel brought a visitor in. SourceCapture stores it in a
 * first-party cookie on the first non-direct visit, and sign-up / the auth callback read it back so a new
 * account can be traced to a channel. It holds no personal data (UTM tags, ?ref=, a template slug, the
 * referring hostname, the landing path, and the channel worked out from those), and anything read back from
 * the cookie is untrusted input.
 */

export const SOURCE_COOKIE = 'emlet_src';
export const SOURCE_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

const QUERY_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'ref', 'template'] as const;
const FIELD_KEYS = [...QUERY_KEYS, 'referrer', 'landing', 'channel', 'ai'] as const;
const MAX_VALUE_LENGTH = 80;

export type Attribution = Partial<Record<(typeof FIELD_KEYS)[number], string>>;

function clean(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_VALUE_LENGTH);
  return cleaned || undefined;
}

const stripWww = (host: string) => host.replace(/^www\./, '');

/**
 * AI assistants that send visitors by linking to the site in an answer. Matched against the referring
 * hostname and against utm_source (ChatGPT, for one, adds ?utm_source=chatgpt.com to the links it shows).
 * Visits from an assistant's phone or desktop app often carry no referrer and no tag, so they still show as
 * direct: these numbers are a floor, not the whole picture.
 */
const AI_ASSISTANTS: ReadonlyArray<readonly [name: string, pattern: RegExp]> = [
  ['ChatGPT', /(^|\.)chatgpt\.com$|^chat\.openai\.com$|^chatgpt$/],
  ['Claude', /(^|\.)claude\.ai$|^claude$/],
  ['Perplexity', /(^|\.)perplexity\.ai$|^perplexity$/],
  ['Gemini', /^(gemini|bard)\.google\.com$|^gemini$/],
  ['Copilot', /^copilot\.(microsoft\.com|cloud\.microsoft|com)$|^copilot$/],
  ['DeepSeek', /(^|\.)deepseek\.com$|^deepseek$/],
  ['Grok', /(^|\.)(grok\.com|x\.ai)$|^grok$/],
  ['Meta AI', /(^|\.)meta\.ai$/],
  ['Mistral', /^chat\.mistral\.ai$/],
  ['You.com', /(^|\.)you\.com$/],
  ['Phind', /(^|\.)phind\.com$/],
  ['Poe', /(^|\.)poe\.com$/],
];

const SEARCH_HOSTS = /^(www\.)?google\.[a-z.]+$|(^|\.)(bing\.com|duckduckgo\.com|yahoo\.com|yandex\.[a-z.]+|baidu\.com|ecosia\.org|search\.brave\.com|startpage\.com|qwant\.com)$/;
const SOCIAL_HOSTS = /(^|\.)(linkedin\.com|lnkd\.in|x\.com|t\.co|twitter\.com|reddit\.com|facebook\.com|fb\.com|instagram\.com|threads\.(net|com)|youtube\.com|tiktok\.com|pinterest\.com|news\.ycombinator\.com|producthunt\.com|bsky\.app|substack\.com|medium\.com)$/;
const EMAIL_HOSTS = /^(mail\.google\.com|outlook\.(live|office|office365)\.com|mail\.yahoo\.com)$/;

/** The values a visit's `channel` can take. Fixed strings, so they are safe to put in a script or a report. */
export type Channel = 'ai_assistant' | 'search' | 'social' | 'email' | 'referral' | 'campaign';

/** Which AI assistant a hostname or utm_source belongs to, if any. */
export function aiAssistantFor(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const key = stripWww(value.trim().toLowerCase());
  return AI_ASSISTANTS.find(([, pattern]) => pattern.test(key))?.[0];
}

/**
 * Sort a visit into a channel. AI assistants come first, because an assistant's link would otherwise count
 * as a plain referral (or, for chatgpt.com, as a campaign). Returns null for a visit with nothing to go on.
 */
export function classifyVisit(found: Attribution): { channel: Channel; ai?: string } | null {
  const ai = aiAssistantFor(found.referrer) ?? aiAssistantFor(found.utm_source);
  if (ai) return { channel: 'ai_assistant', ai };
  const medium = found.utm_medium?.toLowerCase() ?? '';
  const host = found.referrer?.toLowerCase() ?? '';
  if (medium === 'email' || medium === 'newsletter' || EMAIL_HOSTS.test(host)) return { channel: 'email' };
  if (medium === 'social' || SOCIAL_HOSTS.test(host)) return { channel: 'social' };
  if (medium === 'organic' || SEARCH_HOSTS.test(host)) return { channel: 'search' };
  if (found.utm_source || found.utm_medium || found.utm_campaign || found.ref) return { channel: 'campaign' };
  if (host) return { channel: 'referral' };
  return null;
}

/** Attribution for a page view, or null for a direct visit (nothing worth remembering). */
export function readAttribution(url: URL, referrer: string): Attribution | null {
  const found: Attribution = {};
  for (const key of QUERY_KEYS) {
    const value = clean(url.searchParams.get(key));
    if (value) found[key] = value;
  }
  try {
    const host = referrer ? new URL(referrer).hostname : '';
    if (host && stripWww(host) !== stripWww(url.hostname)) found.referrer = clean(host);
  } catch {
    // malformed referrer: ignore
  }
  if (Object.keys(found).length === 0) return null;
  found.landing = clean(url.pathname);
  const visit = classifyVisit(found);
  if (visit) {
    found.channel = visit.channel;
    if (visit.ai) found.ai = visit.ai;
  }
  return found;
}

/** Parse the cookie defensively: only known keys, only short plain strings. */
export function parseAttribution(raw: string | undefined): Attribution | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    // The framework may or may not have percent-decoded the value already.
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = JSON.parse(decodeURIComponent(raw));
    }
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const out: Attribution = {};
  for (const key of FIELD_KEYS) {
    const value = clean((parsed as Record<string, unknown>)[key]);
    if (value) out[key] = value;
  }
  if (Object.keys(out).length === 0) return null;
  // Never trust a channel read back from the cookie: work it out again from the raw fields. This also fills
  // it in for cookies set before channels existed.
  delete out.channel;
  delete out.ai;
  const visit = classifyVisit(out);
  if (visit) {
    out.channel = visit.channel;
    if (visit.ai) out.ai = visit.ai;
  }
  return out;
}
