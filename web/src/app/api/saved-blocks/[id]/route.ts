/** DELETE /api/saved-blocks/[id] — remove one of the user's saved blocks. */
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const { error: dbErr } = await supabase.from('saved_blocks').delete().eq('id', id).eq('user_id', user.id);
  if (dbErr) {
    console.error('Error deleting saved block:', dbErr);
    return NextResponse.json({ error: "Couldn't delete the block" }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
