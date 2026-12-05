import type { BrandProfile } from '@/lib/db/types';
import type { EmailColorPalette } from '@/lib/colors/palette';
import type { EmailSection, GeneratedEmail } from './claude';

/**
 * Fixed email layouts per kind of business.
 *
 * Small shops and cafés get their best results from a short, predictable email: logo, one big photo with a
 * headline and a button, the products (or dishes), one short paragraph at most, one closing button, footer.
 * The AI picks one of the layouts below and fills it in; after generation `applyLayout` makes the colours and
 * the block list follow the layout, so a shop email never comes back as a dark SaaS page of stats and gradients.
 */

export type BusinessType = 'shop' | 'cafe-venue' | 'general';

/**
 * The overall shape of the email. Real brands vary this from send to send; an inbox where every email is
 * "centred photo, centred headline, centred button, coloured band" is one of the clearest signs of a template.
 * - letter: a note from the owner. Left-aligned headline and text first, the photo after, a plain button, no band.
 * - catalogue: product-led. Edge-to-edge photo on top, left-aligned headline under it, products, a quiet tinted close.
 * - poster: one message, centred, photo first, a closing band. Sales and events.
 */
export type Composition = 'letter' | 'catalogue' | 'poster';
const COMPOSITIONS: Composition[] = ['letter', 'catalogue', 'poster'];

/** What a designer would usually pick for each layout when the model doesn't say. */
const DEFAULT_COMPOSITION: Record<string, Composition> = {
  'shop-new-arrivals': 'catalogue',
  'shop-sale': 'poster',
  'shop-back-in-stock': 'catalogue',
  'shop-welcome': 'letter',
  'shop-news': 'letter',
  'venue-specials': 'poster',
  'venue-event': 'poster',
  'venue-new-menu': 'catalogue',
  'venue-news': 'letter',
  'general-announcement': 'letter',
  'general-offer': 'poster',
  'general-newsletter': 'letter',
  'general-welcome': 'letter',
  'general-event': 'poster',
};

/** Palette roles a block can use. Everything is on the page colour except the one brand-colour band. */
type Bg = 'surface' | 'surfaceAlt' | 'band';

interface LayoutBlock {
  type: EmailSection['type'];
  bg?: Bg;
  /** Only when it fits the request (e.g. a coupon only when there is a code). */
  optional?: boolean;
  note: string;
}

export interface EmailLayout {
  id: string;
  name: string;
  useWhen: string;
  blocks: LayoutBlock[];
}

const header: LayoutBlock = { type: 'header', note: 'logo only, no tagline' };
const footer: LayoutBlock = { type: 'footer', note: 'one short line on why they get this email, the postal address in "address" when the brand gives one' };
const closing = (note: string): LayoutBlock => ({ type: 'cta', bg: 'band', note });

export const LAYOUTS: Record<BusinessType, EmailLayout[]> = {
  shop: [
    {
      id: 'shop-new-arrivals',
      name: 'New arrivals',
      useWhen: 'new products, a new collection or a seasonal drop',
      blocks: [
        header,
        { type: 'hero', note: 'imageKeyword showing the new products; heading under 8 words; one short line; button to the collection' },
        { type: 'product', note: '3 or 4 of the new products with name, price and link (2 per row; 3 per row for 3 or 6)' },
        { type: 'image-text', optional: true, note: 'only when there is a real story to tell: how it is made, the maker, the material' },
        closing('heading + one line + button to shop everything new'),
        footer,
      ],
    },
    {
      id: 'shop-sale',
      name: 'Sale',
      useWhen: 'a sale, discount, offer, Black Friday or clearance',
      blocks: [
        header,
        { type: 'hero', note: 'imageKeyword of the products on sale; heading says the offer plainly ("20% off all candles"); when it ends' },
        { type: 'coupon', bg: 'surfaceAlt', optional: true, note: 'only when there is a discount code' },
        { type: 'product', note: '3 or 4 sale products, each with price and the old price in oldPrice' },
        closing('reminder of when the sale ends + button'),
        footer,
      ],
    },
    {
      id: 'shop-back-in-stock',
      name: 'Back in stock',
      useWhen: 'a restock or a product that is available again',
      blocks: [
        header,
        { type: 'hero', note: 'imageKeyword of the restocked product; heading like "It\'s back"; one line; button to the product' },
        { type: 'product', note: 'the restocked product on its own (1 item, shown large), or it plus 1-3 things that go with it' },
        { type: 'content', optional: true, note: 'one or two sentences, e.g. how many are left only if the user says so' },
        footer,
      ],
    },
    {
      id: 'shop-welcome',
      name: 'Welcome',
      useWhen: 'a welcome email for new subscribers or first-time customers',
      blocks: [
        header,
        { type: 'hero', note: 'imageKeyword of the shop or its products; warm welcome heading; one line; button to the shop' },
        { type: 'image-text', note: 'who is behind the shop and what makes it theirs, 2-3 sentences' },
        { type: 'product', note: '3 bestsellers or favourites' },
        closing('the welcome offer if there is one, otherwise an invitation to browse'),
        footer,
      ],
    },
    {
      id: 'shop-news',
      name: 'Shop news',
      useWhen: 'a newsletter, shop update, gift guide, event at the shop, or anything else',
      blocks: [
        header,
        { type: 'hero', note: 'imageKeyword matching the news; heading; one line; button' },
        { type: 'content', note: 'the news in 2 short paragraphs at most' },
        { type: 'product', optional: true, note: '2-4 products that go with the news' },
        closing('one clear next step'),
        footer,
      ],
    },
  ],
  'cafe-venue': [
    {
      id: 'venue-specials',
      name: "This week's specials",
      useWhen: 'specials, seasonal drinks or dishes, a weekly update',
      blocks: [
        header,
        { type: 'hero', note: 'imageKeyword of the main dish or drink; heading; one line; button (order, book or see the menu)' },
        { type: 'product', note: 'the specials as cards: name, price, one-line description; buttonText "Order" or "See menu"' },
        { type: 'table', bg: 'surfaceAlt', optional: true, note: 'opening hours or times only when the user gives them' },
        closing('come in / book a table / order ahead'),
        footer,
      ],
    },
    {
      id: 'venue-event',
      name: 'Event night',
      useWhen: 'an event, live music, a tasting, a workshop, a launch party',
      blocks: [
        header,
        { type: 'hero', note: 'imageKeyword of the room or the kind of night; heading names the event; date and time in the line under it' },
        { type: 'image-text', note: 'what to expect, who is playing or hosting, 2-3 sentences' },
        { type: 'table', bg: 'surfaceAlt', optional: true, note: 'the details: date, time, place, price, only those the user gives' },
        closing('book, RSVP or get tickets'),
        footer,
      ],
    },
    {
      id: 'venue-new-menu',
      name: 'New menu',
      useWhen: 'a new menu, new dishes, a new season',
      blocks: [
        header,
        { type: 'hero', note: 'imageKeyword of a signature dish; heading; one line; button to the menu' },
        { type: 'gallery', note: '3 or 4 dish photos with their names as alt text' },
        { type: 'content', optional: true, note: 'a short note from the owner or chef, 2-3 sentences' },
        closing('book a table or see the full menu'),
        footer,
      ],
    },
    {
      id: 'venue-news',
      name: 'News',
      useWhen: 'opening hours, a closure, a new location, a welcome, or anything else',
      blocks: [
        header,
        { type: 'hero', note: 'imageKeyword of the place; heading says the news; one line; button' },
        { type: 'content', note: 'the details in 2 short paragraphs at most' },
        { type: 'table', bg: 'surfaceAlt', optional: true, note: 'new hours or dates, only when the user gives them' },
        footer,
      ],
    },
  ],
  general: [
    {
      id: 'general-announcement',
      name: 'Announcement',
      useWhen: 'news, a launch, a change, an update',
      blocks: [
        header,
        { type: 'hero', note: 'heading; one short line; button; imageKeyword when a photo helps' },
        { type: 'content', note: 'what is new and why it matters, 2 short paragraphs at most' },
        { type: 'image-text', optional: true, note: 'one detail worth showing' },
        closing('one clear next step'),
        footer,
      ],
    },
    {
      id: 'general-offer',
      name: 'Offer',
      useWhen: 'a promotion, discount or limited offer',
      blocks: [
        header,
        { type: 'hero', note: 'the offer stated plainly; when it ends; button' },
        { type: 'coupon', bg: 'surfaceAlt', optional: true, note: 'only when there is a code' },
        { type: 'content', note: 'what they get, 2-3 sentences' },
        closing('claim the offer'),
        footer,
      ],
    },
    {
      id: 'general-newsletter',
      name: 'Newsletter',
      useWhen: 'a regular newsletter or roundup',
      blocks: [
        header,
        { type: 'hero', note: 'this issue\'s headline; one line' },
        { type: 'content', note: 'the main story' },
        { type: 'image-text', optional: true, note: 'a second story' },
        { type: 'columns', optional: true, note: '2 or 3 short items or links' },
        closing('read more or reply'),
        footer,
      ],
    },
    {
      id: 'general-welcome',
      name: 'Welcome',
      useWhen: 'a welcome or onboarding email',
      blocks: [
        header,
        { type: 'hero', note: 'warm welcome heading; one line; button' },
        { type: 'content', note: 'what they can expect from you, 2-3 sentences' },
        { type: 'feature-list', optional: true, note: '2-3 first steps, numbered, only for software or services' },
        closing('the first thing to do'),
        footer,
      ],
    },
    {
      id: 'general-event',
      name: 'Event',
      useWhen: 'an event, webinar, class or appointment reminder',
      blocks: [
        header,
        { type: 'hero', note: 'the event name; date and time; button' },
        { type: 'image-text', note: 'what it is and who it is for' },
        { type: 'table', bg: 'surfaceAlt', optional: true, note: 'the details, only those the user gives' },
        closing('register or book'),
        footer,
      ],
    },
  ],
};

/** Blocks that make a shop or café email read like a software company's. Never used for them. */
const HIDDEN_BLOCKS: Record<BusinessType, ReadonlyArray<EmailSection['type']>> = {
  shop: ['code-block', 'pricing-table', 'stats'],
  'cafe-venue': ['code-block', 'pricing-table', 'stats'],
  general: [],
};

const SHOP_WORDS = /\b(shop|store|boutique|e-?commerce|retail|shopify|etsy|apparel|clothing|fashion|jewell?ery|candles?|skin ?care|cosmetics|beauty|homeware|furniture|bookshop|bookstore|record (?:shop|store)|vinyl|florist|flowers|gifts?|handmade|ceramics|pottery|plants?|toys?|stationery|sneakers|accessories|online store)\b/i;
const VENUE_WORDS = /\b(caf[eé]|coffee ?(?:shop|house|bar)|bakery|bakehouse|patisserie|restaurant|bistro|brasserie|diner|eatery|bar|pub|brewery|taproom|wine bar|cocktail|deli|food truck|pizzeria|tea ?room|kitchen|venue|music venue|nightclub|club night|gallery|theatre|theater|cinema|events? space|ice cream|juice bar)\b/i;
const ONLINE_WORDS = /\b(online|ships?|shipping|delivered|order online|e-?commerce|shopify)\b/i;

/**
 * What kind of business the email is for. The brand profile decides first (its industry and description);
 * the request is only used when the brand doesn't say.
 */
export function detectBusinessType(brand: BrandProfile | null, prompt: string): BusinessType {
  const fromText = (text: string, industry: string): BusinessType | null => {
    const ind = industry.toLowerCase();
    if (/^(e-commerce|retail|fashion|beauty)$/.test(ind)) return 'shop';
    if (ind === 'food & beverage') return ONLINE_WORDS.test(text) && !VENUE_WORDS.test(text) ? 'shop' : 'cafe-venue';
    if (/^(technology|saas|ai|cybersecurity|finance|insurance|legal|consulting|marketing|healthcare|education|government|non-profit)$/.test(ind)) return 'general';
    const venue = VENUE_WORDS.test(text);
    const shop = SHOP_WORDS.test(text);
    if (venue && !shop) return 'cafe-venue';
    if (shop && !venue) return 'shop';
    if (shop && venue) return ONLINE_WORDS.test(text) ? 'shop' : 'cafe-venue';
    return null;
  };
  if (brand) {
    const fromBrand = fromText(`${brand.brand_name} ${brand.brand_description ?? ''}`, brand.industry ?? '');
    if (fromBrand) return fromBrand;
  }
  return fromText(prompt, '') ?? 'general';
}

/** The LAYOUT part of the system prompt for this kind of business. */
export function layoutPrompt(type: BusinessType): string {
  const layouts = LAYOUTS[type];
  const kind = type === 'shop' ? 'a small shop' : type === 'cafe-venue' ? 'a café, restaurant, bar or venue' : 'this business';
  const lines = layouts.map((l) => {
    const blocks = l.blocks
      .map((b, i) => `     ${i + 1}. ${b.type}${b.optional ? ' (optional)' : ''}${b.bg === 'band' ? ' [PRIMARY band]' : b.bg === 'surfaceAlt' ? ' [SURFACE_ALT]' : ''}: ${b.note}`)
      .join('\n');
    return `- "${l.id}" (${l.name}), use for ${l.useWhen}:\n${blocks}`;
  });
  const hidden = HIDDEN_BLOCKS[type];
  return `LAYOUT — this email is for ${kind}. Pick the ONE layout below that fits the request best, set "layout" in the root JSON object to its id, and output exactly its blocks, in this order. Leave out an optional block when the request gives nothing real to put in it. Do not add other blocks.
${lines.join('\n')}${hidden.length ? `\nNever use these blocks for this business: ${hidden.join(', ')}.` : ''}`;
}

/**
 * Makes a generated email follow its layout's colours and block rules:
 * - drops blocks this kind of business never uses,
 * - removes gradients and dark sections: every block sits on the page colour (a light tint where the layout
 *   says), with one brand-colour band at most (the closing CTA),
 * - for shops and cafés, turns a photo-background hero into a photo above the text (Outlook can't show
 *   background photos, and a product photo reads better uncovered).
 * Returns a new email; the "layout" id the model returned is not kept.
 */
export function applyLayout(
  email: GeneratedEmail & { layout?: string; composition?: string },
  type: BusinessType,
  palette: EmailColorPalette,
  /** The page colour (the brand's background, else the design style's) and the text colour that goes on it. */
  page: { color: string; text: string; dark: boolean },
): GeneratedEmail {
  const { layout: layoutId, composition: asked, ...rest } = email;
  const layout = LAYOUTS[type].find((l) => l.id === layoutId);
  const composition: Composition = COMPOSITIONS.includes(asked as Composition)
    ? (asked as Composition)
    : (layoutId && DEFAULT_COMPOSITION[layoutId]) || 'poster';
  const hidden = HIDDEN_BLOCKS[type];
  const bgFor = (section: EmailSection): Bg => layout?.blocks.find((b) => b.type === section.type)?.bg ?? (section.type === 'cta' ? 'band' : 'surface');

  let sections = rest.sections.filter((s) => !hidden.includes(s.type));
  // One brand-colour band: the last CTA. Any earlier CTA sits on the page colour.
  const lastCta = sections.map((s) => s.type).lastIndexOf('cta');

  sections = sections.map((s, i) => {
    const out: EmailSection = { ...s };
    delete out.backgroundGradient;
    let bg = bgFor(s);
    if (bg === 'band' && i !== lastCta) bg = 'surface';
    // A letter ends the way a note does: a plain button on the page, not a coloured band.
    if (bg === 'band' && composition === 'letter') bg = 'surface';
    // Shop emails from real brands keep the brand colour to the buttons; a full-width colour block is a poster move.
    if (bg === 'band' && composition === 'catalogue') bg = 'surfaceAlt';

    if (s.type === 'hero' && type !== 'general' && out.backgroundImageKeyword) {
      if (!out.imageKeyword) out.imageKeyword = out.backgroundImageKeyword;
      delete out.backgroundImageKeyword;
      delete out.backgroundImageOverlay;
    }
    const photoBehind = Boolean(out.backgroundImageKeyword || out.backgroundImageUrl);

    if (bg === 'band') {
      // The band colour: the brand primary, calmed first if it is too loud to fill a whole block.
      out.backgroundColor = palette.band;
      out.textColor = palette.onBand;
      out.buttonColor = palette.onBand;
    } else if (photoBehind) {
      // A photo background keeps its light text; the colour under it is only the fallback.
      out.backgroundColor = palette.primaryDark;
      out.textColor = palette.onDark;
      delete out.buttonColor;
    } else {
      // Set explicitly: a hero or CTA with no colour falls back to a dark or brand-coloured band in the renderer.
      // On a dark style (cyberpunk) a light tint would hide its light text, so it stays on the page colour.
      out.backgroundColor = bg === 'surfaceAlt' && !page.dark ? palette.surfaceAlt : page.color;
      delete out.textColor;
      delete out.buttonColor;
      if (s.type === 'hero' || s.type === 'cta') {
        out.textColor = page.text;
        // The brand colour shifted along its own hue just enough to stay readable (a pastel becomes a deeper shade).
        out.buttonColor = page.dark ? palette.primary : palette.button;
      }
    }

    if (s.type === 'header') delete out.tagline;
    if (s.type === 'hero' && !photoBehind) {
      if (composition === 'letter') { out.align = 'left'; out.heroLayout = 'text-first'; }
      else if (composition === 'catalogue') { out.align = 'left'; out.heroLayout = 'photo-bleed'; }
      else { out.align = 'center'; out.heroLayout = 'photo-first'; }
    }
    if (s.type === 'cta' && composition === 'letter') out.align = 'left';
    return out;
  });

  // The 4px brand-colour stripe across the top of every email is a template tell; real brand emails don't have one.
  const frame = { ...(rest.frame ?? {}), accentBar: rest.frame?.accentBar === 'custom' ? 'custom' as const : 'none' as const };
  return { ...rest, frame, sections };
}
