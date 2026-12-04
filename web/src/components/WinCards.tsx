import { Card } from '@/components/ui/card';
import { CheckIcon } from '@/components/ui/icons';

export interface WinCard {
  title: string;
  description: string;
}

export default function WinCards({ cards }: { cards: WinCard[] }) {
  return (
    <div className="not-prose my-10 grid grid-cols-1 gap-3 sm:grid-cols-3">
      {cards.map((card) => (
        <Card key={card.title} className="gap-0 border-primary/20 bg-primary/[0.03] p-5 shadow-none">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-primary/10">
            <CheckIcon className="size-4 text-primary" strokeWidth={3} />
          </div>
          <p className="mt-3 mb-1 text-sm font-bold text-foreground">{card.title}</p>
          <p className="text-xs leading-relaxed text-muted-foreground">{card.description}</p>
        </Card>
      ))}
    </div>
  );
}
