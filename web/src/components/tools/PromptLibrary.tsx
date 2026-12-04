'use client';

import { useMemo, useState } from 'react';
import CopyButton from '@/components/tools/CopyButton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  EMAIL_PROMPTS,
  PROMPT_CATEGORIES,
  countPlaceholders,
  promptsMatching,
  type EmailPrompt,
} from '@/lib/tools/prompt-library';
import { startGenerating } from '@/lib/start-generating';

const categoryLabel = (id: string) => PROMPT_CATEGORIES.find((c) => c.id === id)?.label ?? id;

/** The prompt text with its [bracketed] gaps picked out, so it is obvious what to replace. */
function Highlighted({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\[[^\]]+\])/g).map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className="rounded bg-primary-bright/10 px-1 text-primary">
            {part}
          </span>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

function PromptCard({ item }: { item: EmailPrompt }) {
  const [text, setText] = useState(item.prompt);
  const [editing, setEditing] = useState(false);
  const gaps = countPlaceholders(text);

  return (
    <Card className="gap-0 p-5 transition-shadow hover:shadow-md">
      <Badge variant="secondary" className="mb-2">{categoryLabel(item.category)}</Badge>
      <h3 className="mb-3 text-lg font-bold leading-snug text-white">{item.title}</h3>

      {editing ? (
        <Textarea
          aria-label={`Edit prompt: ${item.title}`}
          className="mb-3 min-h-[9rem] flex-1 leading-relaxed"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      ) : (
        <p className="mb-3 flex-1 text-sm leading-relaxed text-white/65">
          <Highlighted text={text} />
        </p>
      )}

      {gaps > 0 && (
        <p className="mb-3 text-xs text-white/35">
          {gaps} {gaps === 1 ? 'gap' : 'gaps'} in [brackets] to fill in{editing ? '' : '. Press Edit to change them.'}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <CopyButton getText={() => text} label="Copy prompt" />
        <Button variant="outline" type="button" onClick={() => setEditing((v) => !v)} aria-pressed={editing}>
          {editing ? 'Done' : 'Edit'}
        </Button>
        <Button type="button" onClick={() => void startGenerating(text)}>
          Make this email
        </Button>
      </div>
    </Card>
  );
}

export default function PromptLibrary() {
  const [category, setCategory] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const results = useMemo(() => promptsMatching(query, category), [query, category]);

  const chip = (id: string | null, label: string) => (
    <Button
      key={id ?? 'all'}
      type="button"
      size="sm"
      variant={category === id ? 'default' : 'outline'}
      onClick={() => setCategory(id)}
      aria-pressed={category === id}
      className="rounded-full"
    >
      {label}
    </Button>
  );

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center">
        <Input
          type="search"
          aria-label="Search prompts" className="sm:max-w-xs"
          placeholder="Search, e.g. event, discount, SaaS"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <p className="text-sm text-white/40">
          {results.length} of {EMAIL_PROMPTS.length} prompts
        </p>
      </div>

      <div className="mb-8 flex flex-wrap gap-2" role="group" aria-label="Filter by type">
        {chip(null, 'All')}
        {PROMPT_CATEGORIES.map((c) => chip(c.id, c.label))}
      </div>

      {results.length === 0 ? (
        <p className="py-10 text-white/45">No prompts match that. Try a shorter search, or clear the filter.</p>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {results.map((item) => (
            <PromptCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
