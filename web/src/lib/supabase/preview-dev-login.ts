import { createClient } from '@supabase/supabase-js';

/** The one call this needs from the request's cookie-backed Supabase client. */
type OtpVerifier = {
  auth: {
    verifyOtp(params: { type: 'magiclink'; token_hash: string }): Promise<{ error: { message: string } | null }>;
  };
};

/**
 * Preview-only automatic sign-in, so redesign previews on Vercel can be checked without setting up
 * Supabase redirect URLs, Turnstile hostnames or a password for every new preview address.
 *
 * It is on only when BOTH hold:
 *   - VERCEL_ENV is "preview" (Vercel sets this itself; it is "production" on the live site), and
 *   - PREVIEW_DEV_USER_EMAIL is set (add it in Vercel for the Preview environment only).
 * Production and local dev never take this path.
 *
 * Every visitor to the preview is signed in as that one account, so use a dedicated test account,
 * never a real customer's, and keep Vercel's Deployment Protection on for previews.
 */
export function previewDevUserEmail(): string | null {
  if (process.env.VERCEL_ENV !== 'preview') return null;
  const email = process.env.PREVIEW_DEV_USER_EMAIL?.trim();
  if (!email || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  return email;
}

/** Pages that only exist to sign in. On a dev-login preview they send you straight to the dashboard. */
export const SIGN_IN_PATHS = ['/sign-in', '/sign-up', '/forgot-password', '/reset-password'];

/**
 * Signs `supabase` (the request's cookie-backed client) in as the preview dev user. Server-side only:
 * the service-role key makes a one-time magic-link token, which is exchanged straight away, so no email
 * is sent and no captcha is needed. Returns true when a session was created.
 */
export async function signInPreviewDevUser(supabase: OtpVerifier, email: string): Promise<boolean> {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  const tokenHash = data?.properties?.hashed_token;
  if (error || !tokenHash) {
    console.error('Preview dev login: could not create a sign-in token', error?.message);
    return false;
  }
  const { error: verifyError } = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: tokenHash });
  if (verifyError) {
    console.error('Preview dev login: could not start a session', verifyError.message);
    return false;
  }
  return true;
}
