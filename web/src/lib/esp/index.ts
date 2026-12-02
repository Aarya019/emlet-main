import type { EspAdapter, EspSlug } from './types';
import { mailchimpAdapter } from './adapters/mailchimp';
import { klaviyoAdapter } from './adapters/klaviyo';
import { brevoAdapter } from './adapters/brevo';
import { mailerliteAdapter } from './adapters/mailerlite';

export { ESP_META, ESP_SLUGS } from './meta';
export type { EspMeta } from './meta';

const adapters: Record<EspSlug, EspAdapter> = {
  mailchimp: mailchimpAdapter,
  klaviyo: klaviyoAdapter,
  brevo: brevoAdapter,
  mailerlite: mailerliteAdapter,
};

export function getAdapter(slug: EspSlug): EspAdapter {
  const adapter = adapters[slug];
  if (!adapter) throw new Error(`No adapter found for ESP: ${slug}`);
  return adapter;
}
