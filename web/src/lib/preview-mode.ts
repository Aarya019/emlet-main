/**
 * True only on Vercel preview deployments, where sign-in is skipped so every preview can be checked
 * without any setup (sample data lives in preview-sample.ts). VERCEL_ENV is "production" on the live site
 * and unset in local dev, so neither is affected. Kept dependency-free so middleware can import it.
 */
export const isPreviewDeploy = () => process.env.VERCEL_ENV === 'preview';
