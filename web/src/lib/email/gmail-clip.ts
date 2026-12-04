/**
 * Gmail's clipping limit, shared by the editor's size meter, the pre-send checklist and publishing.
 *
 * Gmail cuts an email off after about 102KB of HTML and hides the rest behind "Message clipped", often taking
 * the footer and unsubscribe link with it. Hosted images don't count; the HTML does. Email platforms add a
 * little on the way out (tracking links, their own footer), so past about 80KB it is worth trimming.
 */

export const GMAIL_CLIP_BYTES = 102 * 1024;
export const GMAIL_NEAR_BYTES = 80 * 1024;

/** Editor-only attributes in preview HTML; they are not in the email that is sent. */
export const EDITOR_ATTR_RE = /\sdata-em-[a-z-]+="[^"]*"/g;

/** Size in bytes of the email as it is sent (editor-only attributes removed). */
export function emailHtmlBytes(html: string | null | undefined): number {
  if (!html) return 0;
  return new TextEncoder().encode(html.replace(EDITOR_ATTR_RE, '')).length;
}

export type ClipLevel = 'ok' | 'near' | 'over';

export function clipLevel(bytes: number): ClipLevel {
  return bytes > GMAIL_CLIP_BYTES ? 'over' : bytes > GMAIL_NEAR_BYTES ? 'near' : 'ok';
}

/** "86 KB", with one decimal under 10 KB. */
export function formatKb(bytes: number): string {
  const kb = bytes / 1024;
  return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
}
