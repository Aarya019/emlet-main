/**
 * GET /api/poll/results?emailId=…&pollId=… — answer counts for a poll in one of the signed-in user's emails.
 * Row-level security limits poll_responses to the email's owner. `available: false` when the table isn't set up.
 */
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { validPollIds } from '@/lib/poll/server';

export async function GET(request: NextRequest) {
  const emailId = request.nextUrl.searchParams.get('emailId') || '';
  const pollId = request.nextUrl.searchParams.get('pollId') || '';
  if (!validPollIds(emailId, pollId)) return NextResponse.json({ error: 'Invalid poll' }, { status: 400 });

  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { data: email } = await supabase.from('email_generations').select('id').eq('id', emailId).eq('user_id', user.id).maybeSingle();
  if (!email) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const { data, error: dbErr } = await supabase
    .from('poll_responses')
    .select('option_index')
    .eq('email_id', emailId)
    .eq('poll_id', pollId)
    .limit(20000);
  if (dbErr) {
    console.error('Error loading poll results:', dbErr);
    return NextResponse.json({ available: false, counts: [], total: 0 });
  }
  const counts: number[] = [];
  for (const row of data ?? []) {
    const i = Number(row.option_index);
    counts[i] = (counts[i] ?? 0) + 1;
  }
  return NextResponse.json({ available: true, counts: Array.from(counts, c => c ?? 0), total: data?.length ?? 0 });
}
