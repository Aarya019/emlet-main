import type { ReactNode } from 'react';
import Link from 'next/link';
import type { ContentBlock } from '@/lib/content/blocks';
import BlogInlineImage from './BlogInlineImage';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

/** `[anchor text](/blog/some-post)` or `[anchor text](https://example.com)` inside a paragraph, list item or quote. */
const LINK_PATTERN = /\[([^\]]+)\]\((\/[^)\s]*|https?:\/\/[^)\s]+)\)/g;
const LINK_CLASS =
  'text-primary underline decoration-primary-bright/40 underline-offset-2 transition-colors hover:decoration-primary';

/** Returns the text with each `[anchor](href)` turned into a link: internal paths use next/link, others open in a new tab. */
function withLinks(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(LINK_PATTERN)) {
    const start = match.index ?? 0;
    const [whole, label, href] = match;
    if (start > last) out.push(text.slice(last, start));
    out.push(
      href.startsWith('/') ? (
        <Link key={start} href={href} className={LINK_CLASS}>
          {label}
        </Link>
      ) : (
        <a key={start} href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
          {label}
        </a>
      ),
    );
    last = start + whole.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function tableCellTone(cell: string) {
  if (cell.startsWith('✓')) return 'text-emerald-400 font-medium';
  if (cell.startsWith('~')) return 'text-yellow-400 font-medium';
  if (cell.startsWith('✗')) return 'text-red-400 font-medium';
  return 'text-white/65';
}

/**
 * Renders a post's ContentBlock[] with the exact same Tailwind conventions
 * the hand-written legacy posts use, so a registry-driven post is visually
 * indistinguishable from one written directly as JSX.
 */
export default function BlogPostBody({ blocks }: { blocks: ContentBlock[] }) {
  return (
    <div className="space-y-6 text-white/70 leading-relaxed text-[17px]">
      {blocks.map((block, i) => {
        switch (block.type) {
          case 'p':
            return <p key={i}>{withLinks(block.text)}</p>;
          case 'h2':
            return (
              <h2 key={i} className="text-2xl font-bold text-white pt-6">
                {block.text}
              </h2>
            );
          case 'h3':
            return (
              <h3 key={i} className="text-xl font-bold text-white pt-2">
                {block.text}
              </h3>
            );
          case 'ul':
            return (
              <ul key={i} className="list-disc list-outside pl-5 space-y-3">
                {block.items.map((item, j) => (
                  <li key={j}>
                    {item.bold && <span className="text-white font-semibold">{item.bold} </span>}
                    {withLinks(item.text)}
                  </li>
                ))}
              </ul>
            );
          case 'image':
            return <BlogInlineImage key={i} src={block.src} alt={block.alt} caption={block.caption} natural={block.natural} />;
          case 'quote':
            return (
              <blockquote key={i} className="border-l-2 border-primary-bright/40 pl-5 py-1 text-white/80 italic">
                {withLinks(block.text)}
                {block.attribution && (
                  <footer className="mt-2 text-sm text-white/40 not-italic">— {block.attribution}</footer>
                )}
              </blockquote>
            );
          case 'code':
            // Same box as the CodeBlock in the hand-written fonts guide.
            return (
              <div key={i} className="not-prose overflow-hidden rounded-xl border shadow-sm">
                {block.label && (
                  <div className="bg-muted border-b px-4 py-2 font-mono text-xs text-muted-foreground">{block.label}</div>
                )}
                <pre className="bg-surface overflow-x-auto whitespace-pre px-5 py-4 font-mono text-sm leading-relaxed text-white/75">
                  {block.code}
                </pre>
              </div>
            );
          case 'table':
            return (
              <figure key={i}>
                <Card className="not-prose gap-0 overflow-hidden py-0">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50 hover:bg-muted/50">
                        {block.headers.map((h, hi) => (
                          <TableHead
                            key={hi}
                            className="px-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                          >
                            {h}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {block.rows.map((row, ri) => (
                        <TableRow key={ri}>
                          {row.map((cell, ci) => (
                            <TableCell key={ci} className={`whitespace-normal px-4 ${tableCellTone(cell)}`}>
                              {cell}
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Card>
                {block.caption && (
                  <figcaption className="mt-2 text-center text-sm text-white/40">{block.caption}</figcaption>
                )}
              </figure>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
