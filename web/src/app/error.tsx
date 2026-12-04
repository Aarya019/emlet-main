'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import ThemeToggle from '@/components/ThemeToggle';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { RotateCcwIcon } from '@/components/ui/icons';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled app error:', error);
  }, [error]);

  return (
    <div className="min-h-screen bg-black flex items-center justify-center p-4">
      <ThemeToggle className="fixed right-4 top-4 z-30" />
      <Card className="w-full max-w-md border-red-500/30 text-center">
        <CardHeader className="justify-items-center">
          <div className="mb-2 flex size-12 items-center justify-center rounded-full bg-red-500/10">
            <RotateCcwIcon className="size-5 text-red-400" />
          </div>
          <CardTitle className="text-xl font-bold text-red-400">Something went wrong</CardTitle>
          <CardDescription className="text-base">
            An unexpected error occurred. You can try again, or head back to the dashboard.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col justify-center gap-3 sm:flex-row">
          <Button size="lg" onClick={reset}>Try again</Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/dashboard">Back to Dashboard</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
