import type { EmailGeneration, UserStats } from '@/lib/db/types';
import type { TemplateMeta } from '@/lib/content/templates';
import type { GeneratedEmail } from '@/lib/ai/claude';
import * as recordStore from '@/content/templates/retro-welcome-record-store';
import * as blackFriday from '@/content/templates/bold-black-friday-offer';
import * as bakery from '@/content/templates/retro-valentines-bakery-offer';
import * as listeningNight from '@/content/templates/bauhaus-listening-night-invitation';

/**
 * Vercel preview deployments skip sign-in entirely, so every preview can be checked without any setup.
 * Signed-out visitors on a preview see the dashboard and editor filled with sample emails built from the
 * public templates. Nothing here touches the database or any key, and none of it runs in production or
 * local dev, where VERCEL_ENV is never "preview".
 */
export { isPreviewDeploy } from '@/lib/preview-mode';

const SAMPLE_PREFIX = 'sample-';
const SAMPLES: { meta: TemplateMeta; email: GeneratedEmail }[] = [recordStore, blackFriday, bakery, listeningNight];

export function previewSampleStats(): UserStats & { email: string; member_since: string } {
  return {
    total_emails: SAMPLES.length,
    emails_this_month: SAMPLES.length,
    credits_remaining: 5,
    test_send_credits_remaining: 3,
    plan_type: 'free',
    free_brand_used: false,
    cancel_at: null,
    email: 'preview@example.com',
    member_since: '2026-12-01T00:00:00.000Z',
  };
}

function toGeneration({ meta, email }: (typeof SAMPLES)[number]): EmailGeneration {
  return {
    id: SAMPLE_PREFIX + meta.slug,
    user_id: 'preview',
    brand_profile_id: null,
    prompt: meta.description,
    email_type: email.emailType,
    design_style: meta.style,
    subject_line: email.subject,
    preview_text: email.previewText,
    content_json: email,
    react_code: null,
    html_code: null,
    status: 'completed',
    credits_used: 0,
    error_message: null,
    created_at: `${meta.date}T09:00:00.000Z`,
    updated_at: `${meta.date}T09:00:00.000Z`,
  };
}

export function previewSampleGenerations(): EmailGeneration[] {
  return SAMPLES.map(toGeneration);
}

/** The sample email and its template's brand colours, or null when the id isn't a sample. */
export function previewSampleGeneration(id: string) {
  const sample = SAMPLES.find((s) => SAMPLE_PREFIX + s.meta.slug === id);
  return sample ? { generation: toGeneration(sample), meta: sample.meta } : null;
}
