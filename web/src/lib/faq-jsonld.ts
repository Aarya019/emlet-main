/**
 * FAQPage structured data (schema.org) built from the same question and answer list a page renders, so search
 * and answer engines can quote the answers. Google only accepts FAQPage markup that matches visible content, so
 * always pass the exact list the page shows.
 */
export function faqPageJsonLd(faqs: { q: string; a: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
}

/** The JSON-LD script tag for that data, safe to inline (escapes "<" so an answer can't close the script tag). */
export function faqPageJsonLdHtml(faqs: { q: string; a: string }[]): string {
  return JSON.stringify(faqPageJsonLd(faqs)).replace(/</g, '\\u003c');
}
