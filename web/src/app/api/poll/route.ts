/**
 * POST /api/poll — records one answer to a quick-poll block. The form on /poll/<emailId>/<pollId> posts here,
 * so only a person pressing the button counts (mail scanners only open links). Then redirects back to the page.
 *
 * Limits: one answer per browser per poll (cookie), at most 5 per IP per poll per hour, 20,000 per poll in all.
 * Needs the poll_responses table (supabase/migrations/20261204_poll_responses.sql).
 */
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { hashIp, loadPoll, pollCookieName, validPollIds } from '@/lib/poll/server';

const PER_IP_PER_HOUR = 5;
const PER_POLL_CAP = 20000;

export async function POST(request: NextRequest) {
  const form = await request.formData().catch(() => null);
  const emailId = String(form?.get('emailId') ?? '');
  const pollId = String(form?.get('pollId') ?? '');
  const option = Number(form?.get('option'));
  if (!validPollIds(emailId, pollId)) return NextResponse.json({ error: 'Invalid poll' }, { status: 400 });

  const back = (state: string) =>
    NextResponse.redirect(new URL(`/poll/${emailId}/${pollId}?state=${state}`, request.url), 303);

  if (request.cookies.get(pollCookieName(pollId))) return back('already');

  const admin = createAdminClient();
  const poll = await loadPoll(admin, emailId, pollId);
  if (!poll || !Number.isInteger(option) || option < 0 || option >= poll.options.length) return back('invalid');

  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || request.headers.get('x-real-ip') || 'unknown';
  const ipHash = hashIp(ip);
  const hourAgo = new Date(Date.now() - 3600_000).toISOString();

  const [{ count: recent, error: recentErr }, { count: total }] = await Promise.all([
    admin.from('poll_responses').select('id', { count: 'exact', head: true })
      .eq('email_id', emailId).eq('poll_id', pollId).eq('ip_hash', ipHash).gte('created_at', hourAgo),
    admin.from('poll_responses').select('id', { count: 'exact', head: true })
      .eq('email_id', emailId).eq('poll_id', pollId),
  ]);
  if (recentErr) {
    console.error('Poll responses unavailable:', recentErr);
    return back('unavailable');
  }
  if ((recent ?? 0) >= PER_IP_PER_HOUR || (total ?? 0) >= PER_POLL_CAP) return back('limit');

  const { error } = await admin.from('poll_responses').insert({
    email_id: emailId,
    poll_id: pollId,
    option_index: option,
    option_label: poll.options[option].slice(0, 200),
    ip_hash: ipHash,
  });
  if (error) {
    console.error('Error saving poll response:', error);
    return back('unavailable');
  }

  const res = back(`thanks&o=${option}`);
  res.cookies.set(pollCookieName(pollId), String(option), {
    httpOnly: true, sameSite: 'lax', secure: true, maxAge: 60 * 60 * 24 * 365, path: '/',
  });
  return res;
}
