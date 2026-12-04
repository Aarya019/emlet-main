import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export default function BlogCTA({
  heading = 'Try it on your next email',
  body = "Describe the email you need in plain English and Emlet builds it, brand colors and all. Free to try, no credit card.",
}: {
  heading?: string;
  body?: string;
}) {
  return (
    <Card className="not-prose my-12 items-center gap-0 bg-gradient-to-b from-primary/[0.05] to-transparent p-8 text-center">
      <p className="mb-2 text-xl font-semibold tracking-tight text-white">{heading}</p>
      <p className="mx-auto mb-6 max-w-md text-sm leading-relaxed text-muted-foreground">{body}</p>
      <Button asChild size="lg">
        <Link href="/sign-up">Generate your first email free</Link>
      </Button>
    </Card>
  );
}
