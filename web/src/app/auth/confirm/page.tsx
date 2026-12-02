import { AuthShell } from '@/components/AuthParts';
import { Button } from '@/components/ui/button';
import ContinueForm from './ContinueForm';

/**
 * Landing page for the password-reset email link
 * (`/auth/confirm?token_hash=...&type=recovery`). The token is deliberately
 * NOT consumed here: some mail providers prefetch links to scan them, which
 * would burn the single-use token before the person ever clicks. Verification
 * happens in /auth/confirm/verify, only when the button is pressed.
 */
export default async function ConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string }>;
}) {
  const { token_hash } = await searchParams;

  return token_hash ? (
    <AuthShell title="Reset your password" description="Continue to choose a new password for your account.">
      <ContinueForm tokenHash={token_hash} />
    </AuthShell>
  ) : (
    <AuthShell title="Link invalid" description="This reset link is missing or incomplete.">
      <Button asChild size="lg" className="w-full">
        <a href="/forgot-password">Request a new reset link</a>
      </Button>
    </AuthShell>
  );
}
