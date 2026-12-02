'use client';

import { useEffect, useState } from 'react';
import { AuthShell } from '@/components/AuthParts';
import { Button } from '@/components/ui/button';

function describeError(errorCode: string | null, description: string | null): string {
  if (errorCode === 'otp_expired') {
    return "This link has expired, or has already been used. Links from Emlet are single-use and only valid for a limited time.";
  }
  if (description) {
    return description.replace(/\+/g, ' ');
  }
  return 'This link is invalid or has expired.';
}

export default function AuthCodeErrorPage() {
  const [message, setMessage] = useState('This link is invalid or has expired.');

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const search = new URLSearchParams(window.location.search);
    const errorCode = hash.get('error_code') || search.get('error_code');
    const description = hash.get('error_description') || search.get('error_description');
    setMessage(describeError(errorCode, description));
  }, []);

  return (
    <AuthShell title="Link expired" description={message}>
      <div className="flex flex-col gap-2">
        <Button asChild size="lg" className="w-full">
          <a href="/forgot-password">Request a new reset link</a>
        </Button>
        <Button asChild variant="ghost" className="w-full text-muted-foreground">
          <a href="/sign-in">Back to sign in</a>
        </Button>
      </div>
    </AuthShell>
  );
}
