'use client';

import { useCallback, useEffect, useState } from 'react';

interface Props {
  emailId?: string;
  pollId?: string;
  options: string[];
}

type Results = { available: boolean; counts: number[]; total: number };

/** The answers a quick-poll block has collected so far, shown under its settings in the editor. */
export default function PollResults({ emailId, pollId, options }: Props) {
  const [results, setResults] = useState<Results | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!emailId || !pollId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/poll/results?emailId=${encodeURIComponent(emailId)}&pollId=${encodeURIComponent(pollId)}`);
      if (res.ok) setResults(await res.json());
    } catch {
      // Leave the last results in place.
    } finally {
      setLoading(false);
    }
  }, [emailId, pollId]);

  useEffect(() => { load(); }, [load]);

  if (!emailId || !pollId) {
    return <p className="text-[11px] text-white/55">Answers show up here once the email is saved and sent.</p>;
  }

  return (
    <div className="mt-2 rounded-lg border border-white/10 bg-white/[0.02] p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-white/80">
          Answers{results?.available ? ` · ${results.total}` : ''}
        </span>
        <button type="button" onClick={load} disabled={loading} className="text-[11px] font-medium text-primary hover:underline disabled:opacity-50 cursor-pointer">
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>
      {results && !results.available ? (
        <p className="text-[11px] leading-relaxed text-white/55">Collecting answers needs a one-time database update before it works.</p>
      ) : results && results.total === 0 ? (
        <p className="text-[11px] text-white/55">No answers yet. Readers answer by clicking a choice in the email.</p>
      ) : results ? (
        <ul className="space-y-1.5">
          {options.map((label, i) => {
            const n = results.counts[i] ?? 0;
            const pct = results.total ? Math.round((n / results.total) * 100) : 0;
            return (
              <li key={i} className="text-[11px] text-white/70">
                <div className="mb-0.5 flex justify-between gap-2">
                  <span className="truncate">{label || `Answer ${i + 1}`}</span>
                  <span className="shrink-0 tabular-nums">{n} · {pct}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
