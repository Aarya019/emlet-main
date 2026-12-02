/**
 * Display metadata for the supported email tools (ESPs). Kept apart from the adapters in ./index.ts
 * so client components can import it without pulling the server-side API code into the browser bundle.
 */
import type { EspSlug, EspAuthType } from './types';

export interface EspMeta {
  slug: EspSlug;
  name: string;
  authType: EspAuthType;
  /** Path under /public/images/esp/ */
  logo: string;
  /** Short hint shown in the API key input */
  apiKeyHint?: string;
  /** Extra fields needed besides API key (e.g. account URL) */
  extraFields?: { key: string; label: string; placeholder: string }[];
}

export const ESP_META: Record<EspSlug, EspMeta> = {
  mailchimp: {
    slug: 'mailchimp',
    name: 'Mailchimp',
    authType: 'oauth',
    logo: 'mailchimp.svg',
  },
  klaviyo: {
    slug: 'klaviyo',
    name: 'Klaviyo',
    authType: 'apikey',
    logo: 'klaviyo.svg',
    apiKeyHint: 'Private API Key from Klaviyo → Settings → API Keys',
  },
  brevo: {
    slug: 'brevo',
    name: 'Brevo',
    authType: 'apikey',
    logo: 'brevo.svg',
    apiKeyHint: 'API Key from Brevo → SMTP & API → API Keys',
    extraFields: [
      { key: 'sender_email', label: 'Verified sender email', placeholder: 'you@yourdomain.com' },
    ],
  },
  mailerlite: {
    slug: 'mailerlite',
    name: 'Mailerlite',
    authType: 'apikey',
    logo: 'mailerlite.svg',
    apiKeyHint: 'API token from Mailerlite → Integrations → Mailerlite API',
    extraFields: [
      { key: 'sender_email', label: 'Verified sender email', placeholder: 'you@yourdomain.com' },
    ],
  },
};

export const ESP_SLUGS: EspSlug[] = ['mailchimp', 'klaviyo', 'brevo', 'mailerlite'];
