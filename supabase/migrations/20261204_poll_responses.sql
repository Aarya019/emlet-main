-- =====================================================
-- TABLE: poll_responses
-- Answers to the quick-poll block. A reader clicks an answer in the email, lands on emlet.app/poll/<email>/<poll>,
-- and confirms it there (a press, so link scanners that open every link don't count as votes).
-- Rows are only written by the server (service role); the email's owner can read them.
-- Run this in the Supabase SQL Editor. Safe to re-run.
-- =====================================================
CREATE TABLE IF NOT EXISTS public.poll_responses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email_id UUID NOT NULL REFERENCES public.email_generations(id) ON DELETE CASCADE,
  poll_id TEXT NOT NULL CHECK (char_length(poll_id) BETWEEN 1 AND 40),
  option_index SMALLINT NOT NULL CHECK (option_index BETWEEN 0 AND 9),
  option_label TEXT NOT NULL CHECK (char_length(option_label) <= 200),
  -- A salted hash of the voter's IP, used only to limit repeat votes. The IP itself is never stored.
  ip_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS poll_responses_poll_idx ON public.poll_responses (email_id, poll_id, option_index);
CREATE INDEX IF NOT EXISTS poll_responses_ip_idx ON public.poll_responses (email_id, poll_id, ip_hash, created_at DESC);

ALTER TABLE public.poll_responses ENABLE ROW LEVEL SECURITY;

-- No insert/update/delete policies: only the service role (the /api/poll route) writes rows.
DROP POLICY IF EXISTS "Email owners can view their poll responses" ON public.poll_responses;
CREATE POLICY "Email owners can view their poll responses"
  ON public.poll_responses FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.email_generations e
    WHERE e.id = poll_responses.email_id AND e.user_id = auth.uid()
  ));
