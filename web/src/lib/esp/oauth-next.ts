/**
 * After a Mailchimp OAuth connect, send the user back to the email they were publishing from
 * (set by /api/esp/oauth/[esp]?next=..., read by its callback). Only an editor path is accepted,
 * so the value can't turn the callback into an open redirect.
 */
export const OAUTH_NEXT_COOKIE = 'esp_oauth_next';

export function isSafeOauthNext(next: string | null | undefined): next is string {
  return !!next && /^\/dashboard\/email\/[0-9a-f-]{36}$/i.test(next);
}
