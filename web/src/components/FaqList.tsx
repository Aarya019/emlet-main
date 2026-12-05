import { ChevronDownIcon } from '@/components/ui/icons';

/**
 * A FAQ that opens and closes like the accordion, built on <details> so every answer is in the server HTML.
 * The Radix accordion only renders an answer once it is opened, so crawlers that don't click (most answer
 * engines) saw the questions without the answers.
 */
export function FaqList({ faqs, answerClassName = 'text-muted-foreground leading-relaxed' }: { faqs: { q: string; a: string }[]; answerClassName?: string }) {
  return (
    <div>
      {faqs.map((faq) => (
        <details key={faq.q} className="group border-b border-border last:border-b-0">
          <summary className="flex cursor-pointer list-none items-start justify-between gap-4 rounded-md py-4 text-left text-base font-medium outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
            {faq.q}
            <ChevronDownIcon className="pointer-events-none size-4 shrink-0 translate-y-0.5 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
          </summary>
          <div className={`pb-4 text-sm ${answerClassName}`}>{faq.a}</div>
        </details>
      ))}
    </div>
  );
}
