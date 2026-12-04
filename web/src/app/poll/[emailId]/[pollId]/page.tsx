import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/server';
import { loadPoll, pollCookieName } from '@/lib/poll/server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Quick question',
  robots: { index: false, follow: false },
};

const STATE_TEXT: Record<string, string> = {
  thanks: 'Thanks, your answer is in.',
  already: 'You’ve already answered this one. Thanks!',
  limit: 'We’ve had a lot of answers from this connection. Please try again later.',
  unavailable: 'Answers can’t be saved right now. Please try again later.',
  invalid: 'Please pick one of the answers.',
};

/**
 * Where a quick-poll answer in an email lands. The clicked answer is preselected, and the reader confirms it with a
 * press, so mail scanners that open every link in an email don't count as votes.
 */
export default async function PollPage({
  params,
  searchParams,
}: {
  params: Promise<{ emailId: string; pollId: string }>;
  searchParams: Promise<{ o?: string; state?: string }>;
}) {
  const { emailId, pollId } = await params;
  const { o, state } = await searchParams;
  const poll = await loadPoll(createAdminClient(), emailId, pollId);
  const answered = (await cookies()).get(pollCookieName(pollId))?.value;

  const shell = (children: React.ReactNode) => (
    <main className="flex min-h-screen items-center justify-center bg-black px-4 py-16 text-white">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-surface p-7 shadow-sm">{children}</div>
    </main>
  );

  if (!poll) {
    return shell(
      <>
        <h1 className="text-xl font-bold">This poll isn’t open</h1>
        <p className="mt-2 text-sm text-white/60">The email it came from may have been changed or deleted.</p>
      </>,
    );
  }

  const done = state === 'thanks' || state === 'already' || (!!answered && state !== 'invalid');
  const chosen = Number(state === 'thanks' ? o : answered ?? o);
  const message = state ? STATE_TEXT[state] : answered ? STATE_TEXT.already : undefined;

  return shell(
    <>
      <h1 className="text-xl font-bold leading-snug">{poll.question}</h1>
      {message && (
        <p role="status" className={`mt-3 rounded-lg px-3 py-2 text-sm ${done ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/10 text-amber-800 dark:text-amber-200'}`}>
          {message}
        </p>
      )}
      {done ? (
        Number.isInteger(chosen) && poll.options[chosen] ? (
          <p className="mt-4 text-sm text-white/70">Your answer: <span className="font-semibold text-white">{poll.options[chosen]}</span></p>
        ) : null
      ) : (
        <form action="/api/poll" method="post" className="mt-5 space-y-2.5">
          <input type="hidden" name="emailId" value={emailId} />
          <input type="hidden" name="pollId" value={pollId} />
          <fieldset className="space-y-2.5">
            <legend className="sr-only">{poll.question}</legend>
            {poll.options.map((label, i) => (
              <label key={i} className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/15 px-4 py-3 text-sm font-medium transition-colors hover:border-primary has-[:checked]:border-primary has-[:checked]:bg-primary-bright/[0.06]">
                <input type="radio" name="option" value={i} defaultChecked={String(i) === o} required className="accent-[var(--primary)]" />
                {label}
              </label>
            ))}
          </fieldset>
          <button type="submit" className="mt-3 w-full rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90">
            Send my answer
          </button>
        </form>
      )}
      <p className="mt-6 text-center text-xs text-white/50">
        Poll by <a href="/" className="underline underline-offset-2 hover:text-white">Emlet</a>
      </p>
    </>,
  );
}
