-- =====================================================================================================
-- Where new accounts come from: sign-ups grouped by channel (AI assistant, search, social, email, ...).
--
-- Where to run it: Supabase Dashboard > SQL Editor. (Only the SQL Editor / service role can read auth.users.)
-- How: paste ONE section at a time, or select just that section's text and press Run, because the
--      editor shows the result of the last statement only.
--
-- The channel comes from the signup_source tag saved on each account (see web/src/lib/attribution.ts).
-- Accounts tagged before channels existed have no "channel" field, so their AI-assistant visits are picked
-- out here from the saved referrer / utm_source instead. "direct / unknown" means no tag: a typed URL, a
-- bookmark, a visitor who declined cookies, or an assistant's phone app that sent no referrer.
--
-- This file is NOT a migration. It lives in supabase/queries/ on purpose so the Supabase CLI never applies it.
-- All sections are read-only. No email addresses are shown.
-- =====================================================================================================


-- -----------------------------------------------------------------------------------------------------
-- 1) Sign-ups per channel over the last 90 days. Change the interval to look further back.
-- -----------------------------------------------------------------------------------------------------
with tagged as (
  select
    u.created_at,
    u.raw_user_meta_data->'signup_source' as src
  from auth.users u
  where u.created_at > now() - interval '90 days'
)
select
  coalesce(
    src->>'channel',
    case
      when src is null then 'direct / unknown'
      when concat_ws(' ', src->>'referrer', src->>'utm_source')
           ~* '(chatgpt|chat\.openai\.com|claude|perplexity|gemini\.google|copilot|deepseek|grok|meta\.ai|chat\.mistral|you\.com|phind|poe\.com)'
        then 'ai_assistant'
      else 'other (tagged before channels)'
    end
  )                                    as channel,
  count(*)                             as signups,
  min(created_at)::date                as first_signup,
  max(created_at)::date                as latest_signup
from tagged
group by 1
order by signups desc;


-- -----------------------------------------------------------------------------------------------------
-- 2) AI assistants only: which assistant sent each sign-up, and which page they landed on first.
-- -----------------------------------------------------------------------------------------------------
select
  coalesce(u.raw_user_meta_data->'signup_source'->>'ai', u.raw_user_meta_data->'signup_source'->>'referrer') as ai_assistant,
  u.raw_user_meta_data->'signup_source'->>'landing'                                                         as landing_page,
  count(*)                                                                                                  as signups,
  max(u.created_at)::date                                                                                   as latest_signup
from auth.users u
where u.raw_user_meta_data->'signup_source'->>'channel' = 'ai_assistant'
   or concat_ws(' ', u.raw_user_meta_data->'signup_source'->>'referrer', u.raw_user_meta_data->'signup_source'->>'utm_source')
      ~* '(chatgpt|chat\.openai\.com|claude|perplexity|gemini\.google|copilot|deepseek|grok|meta\.ai|chat\.mistral|you\.com|phind|poe\.com)'
group by 1, 2
order by signups desc;
