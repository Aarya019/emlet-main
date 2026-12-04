'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { cookies, headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { SOURCE_COOKIE, parseAttribution } from '@/lib/attribution';

/** Supabase's captcha errors are technical ("captcha protection: request disallowed (no captcha_token found)"); show something a person can act on. */
function authErrorMessage(message: string): string {
  return /captcha/i.test(message) ? 'Verification failed. Please refresh the page and try again.' : message;
}

async function getSiteUrl() {
  // On a Vercel preview deployment, auth links must come back to the preview the person is on, not to
  // production: the Google sign-in keeps its PKCE code verifier in a cookie on the site where it started,
  // so a callback on another domain can't finish it. Only *.vercel.app hosts are trusted here, and Supabase
  // still checks every redirect against its Redirect URLs allow list.
  if (process.env.VERCEL_ENV === 'preview') {
    const h = await headers();
    const host = (h.get('x-forwarded-host') || h.get('host') || '').split(',')[0].trim().toLowerCase();
    if (/^[a-z0-9-]+\.vercel\.app$/.test(host)) return `https://${host}`;
    const fallback = process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL;
    if (fallback) return `https://${fallback}`;
  }
  // SITE_URL is a server-only env var (set in Vercel without NEXT_PUBLIC_ prefix)
  // Falls back to NEXT_PUBLIC_SITE_URL for local dev
  return process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
}

export async function signIn(formData: FormData) {
  const captchaToken = (formData.get('turnstileToken') as string | null) || undefined;

  const supabase = await createClient();

  const data = {
    email: formData.get('email') as string,
    password: formData.get('password') as string,
  };

  const { error } = await supabase.auth.signInWithPassword({ ...data, options: { captchaToken } });

  if (error) {
    return { error: authErrorMessage(error.message) };
  }

  revalidatePath('/', 'layout');
  redirect('/dashboard');
}

export async function signUp(formData: FormData) {
  const captchaToken = (formData.get('turnstileToken') as string | null) || undefined;

  const supabase = await createClient();

  const data = {
    email: formData.get('email') as string,
    password: formData.get('password') as string,
  };

  // Which channel brought this visitor in (see SourceCapture); stored on the account for later analysis.
  const signupSource = parseAttribution((await cookies()).get(SOURCE_COOKIE)?.value);

  const { data: authData, error } = await supabase.auth.signUp({
    email: data.email,
    password: data.password,
    options: {
      emailRedirectTo: `${await getSiteUrl()}/auth/callback`,
      captchaToken,
      data: signupSource ? { signup_source: signupSource } : undefined,
    },
  });

  if (error) {
    return { error: authErrorMessage(error.message) };
  }

  // With email confirmation on, Supabase answers a sign-up for an already-registered address with a
  // fake user that has no identities (and sends nothing), so without this check the person is told
  // to "check your email" for a message that never comes.
  if (authData.user && authData.user.identities?.length === 0) {
    return { error: 'An account with this email already exists. Sign in instead, or use "Forgot password" if you need to reset it.' };
  }

  // If email confirmation is required, user won't be logged in yet
  if (authData.user && !authData.session) {
    return { 
      success: true, 
      message: 'Check your email to confirm your account!' 
    };
  }

  revalidatePath('/', 'layout');
  redirect('/dashboard');
}

export async function requestPasswordReset(formData: FormData) {
  const captchaToken = (formData.get('turnstileToken') as string | null) || undefined;

  const email = formData.get('email') as string;
  const supabase = await createClient();

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await getSiteUrl()}/auth/callback/reset-password`,
    captchaToken,
  });
  // Only a failed bot check is reported; every other outcome looks the same so the form can't be
  // used to find out which emails have accounts.
  if (error && /captcha/i.test(error.message)) {
    return { error: authErrorMessage(error.message) };
  }

  // Always report success, whether or not the email exists — otherwise this
  // endpoint becomes a way to check which emails have an Emlet account.
  return { success: true, message: "If an account exists for that email, we've sent a password reset link." };
}

export async function updatePassword(formData: FormData) {
  const password = formData.get('password') as string;
  const supabase = await createClient();

  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    return { error: error.message };
  }

  revalidatePath('/', 'layout');
  return { success: true };
}

export async function resendConfirmationEmail(email: string, captchaToken?: string) {
  const supabase = await createClient();

  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: {
      emailRedirectTo: `${await getSiteUrl()}/auth/callback`,
      captchaToken: captchaToken || undefined,
    },
  });

  if (error) {
    return { error: authErrorMessage(error.message) };
  }

  return { success: true, message: 'Confirmation email sent — check your inbox.' };
}

export async function signOut() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();

  if (error) {
    return { error: error.message };
  }

  revalidatePath('/', 'layout');
  redirect('/sign-in');
}

export async function signInWithGoogle() {
  const supabase = await createClient();

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${await getSiteUrl()}/auth/callback`,
    },
  });

  if (error) {
    return { error: error.message };
  }

  if (data.url) {
    redirect(data.url);
  }
}
