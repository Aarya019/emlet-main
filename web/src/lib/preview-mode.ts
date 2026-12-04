/**
 * True only on Vercel preview deployments. VERCEL_ENV is "production" on the live site and unset in local dev.
 * Sign-in works the same on previews as in production; this is only used to show draft templates on the
 * homepage gallery of a preview. Kept dependency-free so any file can import it.
 */
export const isPreviewDeploy = () => process.env.VERCEL_ENV === 'preview';
