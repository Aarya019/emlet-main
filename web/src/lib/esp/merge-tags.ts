import type { EspSlug } from './types';

/**
 * Emlet writes neutral placeholders into the HTML ({{unsubscribe_url}}, {{first_name}}).
 * Each email platform only understands its own tag syntax, so a placeholder pushed
 * as-is gives a dead unsubscribe link (and some platforms refuse to send a campaign
 * without their own unsubscribe tag). These are swapped in at push time.
 * Syntax per each platform's own help pages (checked Dec 2026).
 */
export const ESP_MERGE_TAGS: Record<EspSlug, { unsubscribe: string; firstName: string }> = {
  mailchimp: { unsubscribe: '*|UNSUB|*', firstName: '*|FNAME|*' },
  klaviyo: { unsubscribe: '{% unsubscribe_link %}', firstName: '{{ first_name }}' },
  brevo: { unsubscribe: '{{ unsubscribe }}', firstName: '{{ contact.FIRSTNAME }}' },
  mailerlite: { unsubscribe: '{$unsubscribe}', firstName: '{$name}' },
};

/** Matches {{name}} with optional spaces, or its URL-encoded form (%7B%7Bname%7D%7D) as it can appear in an href. */
function placeholder(name: string): RegExp {
  return new RegExp(`\\{\\{\\s*${name}\\s*\\}\\}|%7B%7B\\s*${name}\\s*%7D%7D`, 'gi');
}

/** Replaces Emlet's neutral placeholders with the given platform's own merge tags. */
export function localizeMergeTags(html: string, esp: EspSlug): string {
  const tags = ESP_MERGE_TAGS[esp];
  if (!tags) return html;
  return html
    .replace(placeholder('unsubscribe_url'), () => tags.unsubscribe)
    .replace(placeholder('first_name'), () => tags.firstName);
}
