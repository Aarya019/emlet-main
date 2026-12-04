import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getEmailGeneration, getOrCreateProfile, deductTestSendCredit } from '@/lib/db/queries';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { Resend } from 'resend';
import { fillFirstNameFallback } from '@/lib/esp/merge-tags';

const resend = new Resend(process.env.RESEND_API_KEY);

export async function POST(request: NextRequest) {
  const supabase = await createClient();

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await checkRateLimit(user.id, 'send-test-email', 60, 5))) {
    return rateLimitResponse();
  }

  const body = await request.json();
  const { emailId, toEmail } = body;

  if (!emailId || typeof emailId !== 'string') {
    return NextResponse.json({ error: 'Missing emailId' }, { status: 400 });
  }

  // Basic email format validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!toEmail || typeof toEmail !== 'string' || !emailRegex.test(toEmail)) {
    return NextResponse.json({ error: 'Invalid recipient email address' }, { status: 400 });
  }

  const generation = await getEmailGeneration(emailId, user.id);
  if (!generation) {
    return NextResponse.json({ error: 'Email not found' }, { status: 404 });
  }

  if (!generation.html_code) {
    return NextResponse.json({ error: 'Email has no HTML to send' }, { status: 400 });
  }

  // Test send has its own separate monthly allowance (no AI cost, so it's
  // not part of the pooled generation/edit/regenerate credits). Checked up
  // front, deducted only once the send actually succeeds.
  const profile = await getOrCreateProfile(user.id);
  const isPro = profile?.plan_type === 'pro';
  if (!isPro && (!profile || profile.test_send_credits_remaining < 1)) {
    return NextResponse.json(
      { error: "You've used all 3 of your free test sends this month — upgrade to Professional for unlimited test sends." },
      { status: 402 }
    );
  }

  try {
    const fromEmail = process.env.RESEND_FROM_EMAIL || 'Emlet <onboarding@resend.dev>';
    const subject = generation.subject_line || 'Test Email from Emlet';

    // Generate plain-text fallback by stripping HTML tags — critical for inbox placement
    const html = fillFirstNameFallback(generation.html_code);
    const plainText = html
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/\s{2,}/g, '\n')
      .trim();

    const { data, error } = await resend.emails.send({
      from: fromEmail,
      to: [toEmail],
      subject: `Preview: ${subject}`,
      html,
      text: plainText,
    });

    if (error) {
      console.error('Resend error:', error);
      return NextResponse.json({ error: 'Failed to send email. Check your Resend API key.' }, { status: 500 });
    }

    // Deduct only on success — a failed send shouldn't burn the user's allowance.
    if (!isPro) await deductTestSendCredit(user.id);

    return NextResponse.json({ success: true, messageId: data?.id });
  } catch (error) {
    console.error('Send test email error:', error);
    return NextResponse.json({ error: 'Failed to send email' }, { status: 500 });
  }
}
