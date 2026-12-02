-- =====================================================
-- TABLE: esp_connections
-- One row per user per connected email tool (Mailchimp, Klaviyo, Brevo, MailerLite).
-- Used by /api/esp/* to push an email to the user's own account as a template or campaign draft.
-- Tokens are encrypted in the app (AES-256-GCM, ESP_ENCRYPTION_KEY) before they reach this table.
-- Run this in the Supabase SQL Editor. Safe to re-run.
-- =====================================================
CREATE TABLE IF NOT EXISTS public.esp_connections (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  esp_slug TEXT NOT NULL CHECK (esp_slug IN ('mailchimp', 'klaviyo', 'brevo', 'mailerlite')),
  encrypted_access_token TEXT NOT NULL,
  encrypted_refresh_token TEXT,
  token_expires_at TIMESTAMPTZ,
  account_name TEXT,
  extra_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- The API upserts with onConflict 'user_id,esp_slug'
  UNIQUE (user_id, esp_slug)
);

ALTER TABLE public.esp_connections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own ESP connections" ON public.esp_connections;
CREATE POLICY "Users can view their own ESP connections"
  ON public.esp_connections FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can create their own ESP connections" ON public.esp_connections;
CREATE POLICY "Users can create their own ESP connections"
  ON public.esp_connections FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own ESP connections" ON public.esp_connections;
CREATE POLICY "Users can update their own ESP connections"
  ON public.esp_connections FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP TRIGGER IF EXISTS update_esp_connections_updated_at ON public.esp_connections;
CREATE TRIGGER update_esp_connections_updated_at
  BEFORE UPDATE ON public.esp_connections
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
