'use client';

import { requestPasswordReset } from '@/app/actions/auth';
import SubmitButton from '@/components/SubmitButton';
import { useState, useRef } from 'react';
import Turnstile, { type TurnstileHandle } from '@/components/Turnstile';
import { AuthNotice, AuthShell } from '@/components/AuthParts';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const TURNSTILE_ENABLED = !!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

export default function ForgotPasswordPage() {
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileHandle>(null);

  const handleSubmit = async (formData: FormData) => {
    setLoading(true);
    setError(null);
    setMessage(null);
    const result = await requestPasswordReset(formData);
    setLoading(false);
    setTurnstileToken(null);
    turnstileRef.current?.reset();
    if (result?.error) {
      setError(result.error);
    } else if (result?.message) {
      setMessage(result.message);
    }
  };

  return (
    <AuthShell
      title="Reset your password"
      description={<>Enter your email and we&apos;ll send you a link to reset your password.</>}
    >
      {error && <AuthNotice tone="error">{error}</AuthNotice>}

      {message ? (
        <AuthNotice tone="success">{message}</AuthNotice>
      ) : (
        <form action={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="email">Email address</Label>
            <Input id="email" name="email" type="email" autoComplete="email" required placeholder="you@example.com" />
          </div>

          <input type="hidden" name="turnstileToken" value={turnstileToken ?? ''} />
          <Turnstile
            ref={turnstileRef}
            onVerify={setTurnstileToken}
            onExpire={() => setTurnstileToken(null)}
            className="flex justify-center"
          />

          <SubmitButton loading={loading} disabled={TURNSTILE_ENABLED && !turnstileToken} pendingText="Sending...">
            Send reset link
          </SubmitButton>
        </form>
      )}

      <p className="text-center text-sm text-muted-foreground">
        Remembered it after all?{' '}
        <a href="/sign-in" className="font-medium text-primary hover:underline underline-offset-4">
          Back to sign in
        </a>
      </p>
    </AuthShell>
  );
}
