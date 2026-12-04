import { createHash } from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { EmailSection } from '@/lib/ai/claude';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const POLL_ID = /^[A-Za-z0-9_-]{1,40}$/;

export function validPollIds(emailId: string, pollId: string): boolean {
  return UUID.test(emailId) && POLL_ID.test(pollId);
}

export interface PollInfo {
  question: string;
  options: string[];
}

/** The poll block as saved in the email, or null when the email or the poll doesn't exist. */
export async function loadPoll(admin: SupabaseClient, emailId: string, pollId: string): Promise<PollInfo | null> {
  if (!validPollIds(emailId, pollId)) return null;
  const { data } = await admin.from('email_generations').select('content_json').eq('id', emailId).maybeSingle();
  const sections = (data?.content_json as { sections?: EmailSection[] } | null)?.sections;
  if (!Array.isArray(sections)) return null;
  const poll = sections.find(s => s?.type === 'poll' && s.pollId === pollId);
  if (!poll) return null;
  const options = (poll.pollOptions || []).map(o => String(o).trim()).filter(Boolean).slice(0, 10);
  if (!options.length) return null;
  return {
    question: (poll.heading || 'Quick question').trim(),
    options,
  };
}

/** A salted hash of the voter's IP: enough to limit repeat votes, without keeping the address. */
export function hashIp(ip: string): string {
  const salt = process.env.POLL_IP_SALT || process.env.SUPABASE_SERVICE_ROLE_KEY || 'emlet-poll';
  return createHash('sha256').update(`${salt}:${ip}`).digest('hex').slice(0, 40);
}

export function pollCookieName(pollId: string): string {
  return `emlet_poll_${pollId}`;
}
