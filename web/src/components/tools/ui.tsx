import type { ReactNode } from 'react';
import type { Severity } from '@/lib/tools/severity';
import { buttonVariants } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

/** Shared look for the free tools' forms and panels, on shadcn/ui. Presentational only (works in server and client components). */

/** shadcn Button looks, as class strings, for elements that can't be a <Button> (CopyButton's own button, links). */
export const buttonClass = buttonVariants({ variant: 'outline' });
export const primaryButtonClass = buttonVariants();

export function Panel({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <Card className={cn('gap-0 p-5', className)}>
      {title && <h2 className="mb-4 text-sm font-semibold tracking-tight text-white">{title}</h2>}
      {children}
    </Card>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <Label htmlFor={htmlFor} className="mb-1.5 text-muted-foreground">
        {label}
      </Label>
      {children}
      {hint && <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

const SEVERITY_STYLES: Record<Severity, string> = {
  good: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  info: 'border-white/15 bg-white/5 text-white/60',
  warn: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  bad: 'border-red-400/30 bg-red-400/10 text-red-300',
};

const SEVERITY_LABELS: Record<Severity, string> = { good: 'Good', info: 'Note', warn: 'Check', bad: 'Fix' };

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <Badge variant="outline" className={cn('font-semibold', SEVERITY_STYLES[severity])}>
      {SEVERITY_LABELS[severity]}
    </Badge>
  );
}
