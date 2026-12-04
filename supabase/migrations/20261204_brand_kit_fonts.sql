-- Brand kit fonts: a brand can carry a heading and body font (names from FONT_REGISTRY in
-- web/src/lib/email/renderer.tsx). New emails for that brand start with this pairing.
-- Both are optional; null means "use the design style's own fonts".
alter table public.brand_profiles
  add column if not exists heading_font text,
  add column if not exists body_font text;
