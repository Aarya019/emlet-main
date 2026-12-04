import type { EspSlug } from './types';

/**
 * Emlet writes neutral placeholders into the HTML ({{unsubscribe_url}}, {{first_name}}).
 * Each email platform only understands its own tag syntax, so a placeholder pushed
 * as-is gives a dead unsubscribe link (and some platforms refuse to send a campaign
 * without their own unsubscribe tag). These are swapped in at push time.
 * Syntax per each platform's own help pages (checked Dec 2026).
 */
export const ESP_MERGE_TAGS: Record<EspSlug, { unsubscribe: string; firstName: string; firstNameOr: (fallback: string) => string }> = {
  mailchimp: {
    unsubscribe: '*|UNSUB|*',
    firstName: '*|FNAME|*',
    firstNameOr: f => `*|IF:FNAME|**|FNAME|**|ELSE:|*${f}*|END:IF|*`,
  },
  klaviyo: {
    unsubscribe: '{% unsubscribe_link %}',
    firstName: '{{ first_name }}',
    firstNameOr: f => `{{ first_name|default:'${f}' }}`,
  },
  brevo: {
    unsubscribe: '{{ unsubscribe }}',
    firstName: '{{ contact.FIRSTNAME }}',
    firstNameOr: f => `{{ contact.FIRSTNAME | default : "${f}" }}`,
  },
  mailerlite: {
    unsubscribe: '{$unsubscribe}',
    firstName: '{$name}',
    firstNameOr: f => `{$name|default('${f}')}`,
  },
};

/**
 * {{first_name|there}}: the reader's first name, or the word after the bar when the platform has none for them.
 * The fallback is kept to plain words so it can't break out of any platform's tag syntax.
 */
const FIRST_NAME_WITH_FALLBACK = /\{\{\s*first_name\s*\|\s*([A-Za-z0-9 .,!-]{1,40}?)\s*\}\}/g;

/** Matches {{name}} with optional spaces, or its URL-encoded form (%7B%7Bname%7D%7D) as it can appear in an href. */
function placeholder(name: string): RegExp {
  return new RegExp(`\\{\\{\\s*${name}\\s*\\}\\}|%7B%7B\\s*${name}\\s*%7D%7D`, 'gi');
}

/** Replaces Emlet's neutral placeholders with the given platform's own merge tags. */
export function localizeMergeTags(html: string, esp: EspSlug): string {
  const tags = ESP_MERGE_TAGS[esp];
  if (!tags) return html;
  return html
    .replace(FIRST_NAME_WITH_FALLBACK, (_, f: string) => tags.firstNameOr(f.trim()))
    .replace(placeholder('unsubscribe_url'), () => tags.unsubscribe)
    .replace(placeholder('first_name'), () => tags.firstName);
}

/** For a test send, where no platform fills the name in: {{first_name|there}} reads as its fallback, "there". */
export function fillFirstNameFallback(html: string): string {
  return html.replace(FIRST_NAME_WITH_FALLBACK, (_, f: string) => f.trim());
}
