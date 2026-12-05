'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { startGenerating } from '@/lib/start-generating';

const EXAMPLE_PROMPT = 'Record Store Day sale this Saturday, 20% off all used vinyl, doors open at 10';

const QUICK_PROMPTS = [
  { label: 'Weekend sale', prompt: 'Weekend sale: 15% off everything in the shop this Saturday and Sunday' },
  { label: 'Live music night', prompt: 'Live music night this Friday at 8pm, free entry, first drink half price' },
  { label: 'New seasonal menu', prompt: 'Our new winter menu is here: three new dishes and a spiced hot chocolate' },
  { label: "Valentine's offer", prompt: "Valentine's gift boxes in three sizes, order by the 12th for collection" },
];

/**
 * The shops page's prompt box: pre-filled with a shop example, editable, with one-tap prompts under it.
 * "Make my email" hands the prompt to the generator through sign-up, like the homepage and the free tools.
 */
export function ShopsPromptBox() {
  const [prompt, setPrompt] = useState(EXAMPLE_PROMPT);
  const [starting, setStarting] = useState(false);

  const start = () => {
    setStarting(true);
    void startGenerating(prompt);
  };

  return (
    <div className="space-y-4 text-left">
      <div className="rounded-2xl border border-white/10 bg-surface p-1.5 shadow-xl transition-[border-color,box-shadow] focus-within:border-primary-bright/60 focus-within:ring-4 focus-within:ring-primary-bright/15">
        <label htmlFor="shops-prompt" className="sr-only">
          Describe the email you want to send
        </label>
        <textarea
          id="shops-prompt"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          maxLength={1000}
          rows={3}
          placeholder="What's happening at your shop?"
          className="w-full resize-none rounded-xl border-0 bg-transparent px-4 py-3 text-base text-white placeholder:text-white/40 focus:outline-none"
        />
        <div className="flex flex-col gap-2 px-3 pb-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-white/60">Free to try. No card needed.</p>
          <Button onClick={start} disabled={starting || !prompt.trim()} className="w-full sm:w-auto">
            {starting ? 'Opening Emlet…' : 'Make my email →'}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 lg:justify-start">
        <span className="text-xs text-white/60">Try:</span>
        {QUICK_PROMPTS.map((q) => (
          <Button key={q.label} variant="outline" size="sm" onClick={() => setPrompt(q.prompt)}>
            {q.label}
          </Button>
        ))}
      </div>
    </div>
  );
}

/** A button that starts the generator with a set prompt (the examples' "Make one like this", the season ideas). */
export function StartWithPrompt({
  prompt,
  label,
  variant = 'outline',
  className,
}: {
  prompt: string;
  label: string;
  variant?: 'outline' | 'default' | 'ink';
  className?: string;
}) {
  const [starting, setStarting] = useState(false);
  return (
    <Button
      variant={variant}
      size="sm"
      className={className}
      disabled={starting}
      onClick={() => {
        setStarting(true);
        void startGenerating(prompt);
      }}
    >
      {starting ? 'Opening Emlet…' : label}
    </Button>
  );
}
