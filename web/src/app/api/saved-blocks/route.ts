/**
 * GET  /api/saved-blocks — the user's saved blocks, newest first, plus whether saved blocks are
 *      set up on this database at all (`available`).
 * POST /api/saved-blocks — save one block ({ name, block }) for reuse in other emails.
 *
 * Needs the saved_blocks table (supabase/migrations/20261204_saved_blocks.sql).
 */
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { checkRateLimit } from '@/lib/rateLimit';

const MAX_BLOCKS = 100;
const MAX_BLOCK_BYTES = 64 * 1024;

const SAVED_BLOCKS_NOT_SET_UP = 'Saved blocks need a one-time database update before they can be used.';

export async function GET() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { data, error: dbErr } = await supabase
    .from('saved_blocks')
    .select('id, name, block, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(MAX_BLOCKS);

  // Most likely the saved_blocks table hasn't been created on this database yet.
  if (dbErr) {
    console.error('Error loading saved blocks:', dbErr);
    return NextResponse.json({ available: false, blocks: [] });
  }
  return NextResponse.json({ available: true, blocks: data ?? [] });
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  if (!(await checkRateLimit(user.id, 'saved-blocks', 60, 30))) {
    return NextResponse.json({ error: 'Too many requests. Please wait a moment and try again.' }, { status: 429 });
  }

  let body: { name?: unknown; block?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid request' }, { status: 400 }); }

  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
  const block = body.block as { type?: unknown } | null;
  if (!name) return NextResponse.json({ error: 'Give the block a name' }, { status: 400 });
  if (!block || typeof block !== 'object' || Array.isArray(block) || typeof block.type !== 'string') {
    return NextResponse.json({ error: 'That block could not be saved' }, { status: 400 });
  }
  if (new TextEncoder().encode(JSON.stringify(block)).length > MAX_BLOCK_BYTES) {
    return NextResponse.json({ error: 'That block is too large to save' }, { status: 400 });
  }

  const { count, error: countErr } = await supabase
    .from('saved_blocks')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id);
  if (countErr) {
    console.error('Error counting saved blocks:', countErr);
    return NextResponse.json({ error: SAVED_BLOCKS_NOT_SET_UP, available: false }, { status: 503 });
  }
  if ((count ?? 0) >= MAX_BLOCKS) {
    return NextResponse.json({ error: `You can keep up to ${MAX_BLOCKS} saved blocks. Delete one to save another.` }, { status: 400 });
  }

  const { data, error: insertErr } = await supabase
    .from('saved_blocks')
    .insert({ user_id: user.id, name, block })
    .select('id, name, block, created_at')
    .single();
  if (insertErr || !data) {
    console.error('Error saving block:', insertErr);
    return NextResponse.json({ error: "Couldn't save the block. Please try again." }, { status: 500 });
  }
  return NextResponse.json({ block: data }, { status: 201 });
}
