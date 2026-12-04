-- =====================================================
-- TABLE: saved_blocks
-- Blocks a user saved from the editor (a footer, a product row...) to reuse in other emails.
-- `block` is one EmailSection as the editor stores it in email_generations.content_json.sections.
-- Run this in the Supabase SQL Editor. Safe to re-run.
-- =====================================================
CREATE TABLE IF NOT EXISTS public.saved_blocks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  block JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS saved_blocks_user_id_idx ON public.saved_blocks (user_id, created_at DESC);

ALTER TABLE public.saved_blocks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own saved blocks" ON public.saved_blocks;
CREATE POLICY "Users can view their own saved blocks"
  ON public.saved_blocks FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can create their own saved blocks" ON public.saved_blocks;
CREATE POLICY "Users can create their own saved blocks"
  ON public.saved_blocks FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own saved blocks" ON public.saved_blocks;
CREATE POLICY "Users can delete their own saved blocks"
  ON public.saved_blocks FOR DELETE
  USING (auth.uid() = user_id);
