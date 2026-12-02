'use client';

import { signIn, signInWithGoogle, resendConfirmationEmail } from '@/app/actions/auth';
import SubmitButton from '@/components/SubmitButton';
import PasswordInput from '@/components/PasswordInput';
import { useState, useEffect, useRef } from 'react';
import Turnstile, { type TurnstileHandle } from '@/components/Turnstile';
import AuthBackground from '@/components/AuthBackground';
import { GoogleButton, AuthDivider } from '@/components/AuthParts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const TURNSTILE_ENABLED = !!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

export default function SignInPage() {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [hasPendingPrompt, setHasPendingPrompt] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState('');
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const turnstileRef = useRef<TurnstileHandle>(null);

  const handleResendConfirmation = async () => {
    setResendState('sending');
    const result = await resendConfirmationEmail(submittedEmail, turnstileToken ?? undefined);
    setResendState(result?.error ? 'idle' : 'sent');
    // Single-use token: get a fresh one for the next action.
    setTurnstileToken(null);
    turnstileRef.current?.reset();
  };

  useEffect(() => {
    // Check if there's a pending email prompt from the homepage
    const pendingPrompt = localStorage.getItem('pendingEmailPrompt');
    if (pendingPrompt) {
      setHasPendingPrompt(true);
    }
  }, []);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    const result = await signInWithGoogle();
    if (result?.error) {
      setError(result.error);
      setLoading(false);
    }
  };

  const handleSubmit = async (formData: FormData) => {
    setLoading(true);
    setError(null);
    setResendState('idle');
    setSubmittedEmail((formData.get('email') as string) || '');
    const result = await signIn(formData);
    if (result?.error) {
      setError(result.error);
      setLoading(false);
      // Turnstile tokens are single-use — get a fresh one before the next attempt.
      setTurnstileToken(null);
      turnstileRef.current?.reset();
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-12 sm:px-6 lg:px-8">
      <AuthBackground />

      <div className="relative z-10 w-full max-w-md">
        <a href="/" className="mb-8 flex items-center justify-center">
          <img src="/logo.png" alt="Emlet" className="h-10 w-auto" />
        </a>

        <Card className="gap-6">
          <CardHeader>
            <CardTitle className="text-2xl font-semibold tracking-tight">Sign in to your account</CardTitle>
            <CardDescription>
              {hasPendingPrompt && (
                <span className="mb-1 block font-medium text-primary">Sign in to generate your email</span>
              )}
              Don&apos;t have an account?{' '}
              <a href="/sign-up" className="font-medium text-primary hover:underline underline-offset-4">
                Sign up
              </a>
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-6">
            {error && (
              <div role="alert" className="rounded-md border border-destructive/20 bg-destructive/5 p-3 text-sm text-red-600">
                {error}
                {error.toLowerCase().includes('confirm') && submittedEmail && (
                  <div className="mt-2">
                    {resendState === 'sent' ? (
                      <span className="text-success">Confirmation email sent. Check your inbox.</span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleResendConfirmation}
                        disabled={resendState === 'sending' || (TURNSTILE_ENABLED && !turnstileToken)}
                        className="font-medium underline underline-offset-4 hover:text-red-700 disabled:opacity-50"
                      >
                        {resendState === 'sending' ? 'Sending...' : 'Resend confirmation email'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            <GoogleButton onClick={handleGoogleSignIn} disabled={loading} />

            <AuthDivider>Or continue with email</AuthDivider>

            <form action={handleSubmit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="email">Email address</Label>
                <Input id="email" name="email" type="email" autoComplete="email" required placeholder="you@example.com" />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password</Label>
                  <a href="/forgot-password" className="text-sm font-medium text-primary hover:underline underline-offset-4">
                    Forgot password?
                  </a>
                </div>
                <PasswordInput id="password" name="password" autoComplete="current-password" required placeholder="••••••••" />
              </div>

              <div className="flex items-center gap-2">
                <input
                  id="remember-me"
                  name="remember-me"
                  type="checkbox"
                  className="size-4 rounded border-input accent-primary"
                />
                <Label htmlFor="remember-me" className="font-normal text-muted-foreground">
                  Remember me
                </Label>
              </div>

              <input type="hidden" name="turnstileToken" value={turnstileToken ?? ''} />
              <Turnstile
                ref={turnstileRef}
                onVerify={setTurnstileToken}
                onExpire={() => setTurnstileToken(null)}
                className="flex justify-center"
              />

              <SubmitButton loading={loading} disabled={TURNSTILE_ENABLED && !turnstileToken} pendingText="Signing in...">
                Sign in
              </SubmitButton>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
