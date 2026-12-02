'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';

/**
 * The "Continue" form on the password-reset landing page. The token in the link
 * is single-use, so a second submit (double-click) would fail with "expired".
 * This disables the button as soon as the form is submitted.
 */
export default function ContinueForm({ tokenHash }: { tokenHash: string }) {
  const [submitting, setSubmitting] = useState(false);

  return (
    <form method="POST" action="/auth/confirm/verify" onSubmit={() => setSubmitting(true)}>
      <input type="hidden" name="token_hash" value={tokenHash} />
      <Button type="submit" size="lg" disabled={submitting} aria-busy={submitting} className="w-full">
        {submitting ? 'Continuing...' : 'Continue'}
      </Button>
    </form>
  );
}
