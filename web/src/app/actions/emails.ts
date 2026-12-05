'use server';

import { toOfferedStyle } from '@/lib/design-styles';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createEmailGeneration, getBrandProfile } from '@/lib/db/queries';
import { checkRateLimit } from '@/lib/rateLimit';
import { generateEmailHtml } from '@/lib/email/renderer';
import type { GeneratedEmail } from '@/lib/ai/claude';
import type { DesignStyle } from '@/lib/db/types';
import { withBrandFonts } from '@/lib/brand-fonts';

export type StartBlankEmailState = { error?: string } | null;


/**
 * "Start from blank": create an empty email (no sections, no AI call, no credit used) in the chosen
 * design style and brand, and open it in the editor, where the user adds blocks themselves.
 * The email is built and exported by the same renderer as every other email, so nothing about
 * how emails are made (tables, Outlook fallbacks) changes.
 */
export async function startBlankEmail(_prev: StartBlankEmailState, formData: FormData): Promise<StartBlankEmailState> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/sign-in');

  if (!(await checkRateLimit(user.id, 'start-blank-email', 60, 20))) {
    return { error: 'Too many requests. Please wait a moment and try again.' };
  }

  const styleInput = String(formData.get('style') ?? '');
  const style: DesignStyle = toOfferedStyle(styleInput);

  const brandId = String(formData.get('brandId') ?? '');
  // getBrandProfile only returns a brand this user owns, so a forged id falls back to no brand.
  const brand = brandId ? await getBrandProfile(brandId, user.id) : null;

  // The brand kit's fonts carry over to the new email; without them it starts in the style's email-safe fonts.
  const email: GeneratedEmail = withBrandFonts({
    subject: 'Untitled email',
    previewText: '',
    emailType: 'other',
    sections: [],
    // A blank email starts plain: no coloured bar across the top. It can be turned back on under the email's frame settings.
    frame: { accentBar: 'none' },
  }, brand, style);
  const { html, reactCode } = await generateEmailHtml(email, style, brand);

  const generation = await createEmailGeneration({
    user_id: user.id,
    brand_profile_id: brand?.id ?? null,
    prompt: 'Started from blank',
    email_type: email.emailType,
    design_style: style,
    subject_line: email.subject,
    preview_text: email.previewText,
    content_json: email,
    react_code: reactCode,
    html_code: html,
    status: 'completed',
    credits_used: 0,
    error_message: null,
  });
  if (!generation) return { error: "Couldn't create your email. Please try again." };

  redirect(`/dashboard/email/${generation.id}`);
}
