'use client';

import { signUp, signInWithGoogle } from '@/app/actions/auth';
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

export default function SignUpPage() {
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [hasPendingPrompt, setHasPendingPrompt] = useState(false);
  const [hasPendingTemplate, setHasPendingTemplate] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileHandle>(null);

  useEffect(() => {
    // Check if there's a pending email prompt from the homepage
    const pendingPrompt = localStorage.getItem('pendingEmailPrompt');
    if (pendingPrompt) {
      setHasPendingPrompt(true);
    }

    // A template picked in the public library (/sign-up?template=slug). Remember it in localStorage:
    // confirming the email leaves this page, and the dashboard opens the template once they're in.
    const template = new URLSearchParams(window.location.search).get('template');
    if (template && /^[a-z0-9-]{1,100}$/.test(template)) {
      localStorage.setItem('pendingTemplate', template);
    }
    if (localStorage.getItem('pendingTemplate')) {
      setHasPendingTemplate(true);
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
    setSuccess(null);
    
    // Validate password confirmation
    const password = formData.get('password') as string;
    const confirmPassword = formData.get('confirm-password') as string;
    
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      setLoading(false);
      return;
    }

    const result = await signUp(formData);
    if (result?.error) {
      setError(result.error);
      setLoading(false);
      // Turnstile tokens are single-use — get a fresh one before the next attempt.
      setTurnstileToken(null);
      turnstileRef.current?.reset();
    } else if (result?.message) {
      setSuccess(result.message);
      setLoading(false);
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
            <CardTitle className="text-2xl font-semibold tracking-tight">Create your account</CardTitle>
            <CardDescription>
              {hasPendingPrompt && (
                <span className="mb-1 block font-medium text-primary">Sign up to generate your email</span>
              )}
              {hasPendingTemplate && !hasPendingPrompt && (
                <span className="mb-1 block font-medium text-primary">Create a free account to open the template you picked.</span>
              )}
              Already have an account?{' '}
              <a href="/sign-in" className="font-medium text-primary hover:underline underline-offset-4">
                Sign in
              </a>
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-6">
            {error && (
              <div role="alert" className="rounded-md border border-destructive/20 bg-destructive/5 p-3 text-sm text-red-600">
                {error}
              </div>
            )}

            {success && (
              <div role="status" className="rounded-md border border-success/20 bg-success/5 p-3 text-sm text-success">
                {success}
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
                <Label htmlFor="password">Password</Label>
                <PasswordInput
                  id="password"
                  name="password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  placeholder="••••••••"
                  aria-describedby="password-hint"
                />
                <p id="password-hint" className="text-xs text-muted-foreground">Must be at least 6 characters</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirm-password">Confirm password</Label>
                <PasswordInput
                  id="confirm-password"
                  name="confirm-password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  placeholder="••••••••"
                />
              </div>

              <input type="hidden" name="turnstileToken" value={turnstileToken ?? ''} />
              <Turnstile
                ref={turnstileRef}
                onVerify={setTurnstileToken}
                onExpire={() => setTurnstileToken(null)}
                className="flex justify-center"
              />

              <SubmitButton loading={loading} disabled={TURNSTILE_ENABLED && !turnstileToken} pendingText="Creating account...">
                Create account
              </SubmitButton>

              <p className="text-center text-xs text-muted-foreground">
                By signing up, you agree to our{' '}
                <a href="/terms" className="text-primary hover:underline underline-offset-4">
                  Terms of Service
                </a>{' '}
                and{' '}
                <a href="/privacy" className="text-primary hover:underline underline-offset-4">
                  Privacy Policy
                </a>
              </p>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
