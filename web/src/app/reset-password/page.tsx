'use client';

import { updatePassword } from '@/app/actions/auth';
import SubmitButton from '@/components/SubmitButton';
import PasswordInput from '@/components/PasswordInput';
import { useState } from 'react';
import { AuthNotice, AuthShell } from '@/components/AuthParts';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

export default function ResetPasswordPage() {
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (formData: FormData) => {
    setLoading(true);
    setError(null);

    const password = formData.get('password') as string;
    const confirmPassword = formData.get('confirm-password') as string;

    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      setLoading(false);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      setLoading(false);
      return;
    }

    const result = await updatePassword(formData);
    setLoading(false);
    if (result?.error) {
      setError(result.error);
    } else {
      setDone(true);
    }
  };

  return (
    <AuthShell title="Set a new password" description="Choose a new password for your account.">
      {error && (
        <AuthNotice tone="error">
          {error}
          {error.toLowerCase().includes('session') && (
            <>
              {' '}
              <a href="/forgot-password" className="font-medium underline underline-offset-4">
                Request a new reset link
              </a>
              .
            </>
          )}
        </AuthNotice>
      )}

      {done ? (
        <div className="space-y-5">
          <AuthNotice tone="success">Your password has been updated.</AuthNotice>
          <Button asChild size="lg" className="w-full">
            <a href="/dashboard">Continue to dashboard</a>
          </Button>
        </div>
      ) : (
        <form action={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="password">New password</Label>
            <PasswordInput id="password" name="password" autoComplete="new-password" required minLength={8} placeholder="••••••••" />
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirm-password">Confirm new password</Label>
            <PasswordInput
              id="confirm-password"
              name="confirm-password"
              autoComplete="new-password"
              required
              minLength={8}
              placeholder="••••••••"
            />
          </div>

          <SubmitButton loading={loading} pendingText="Updating...">
            Update password
          </SubmitButton>
        </form>
      )}
    </AuthShell>
  );
}
