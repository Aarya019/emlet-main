import { Card } from '@/components/ui/card';
import { CheckIcon } from '@/components/ui/icons';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';

export interface ComparisonRow {
  feature: string;
  emlet: string;
  competitor: string;
  /** Mark rows where Emlet has a genuine, specific edge — renders a checkmark instead of just text. */
  emletWins?: boolean;
}

export default function ComparisonTable({ competitor, rows }: { competitor: string; rows: ComparisonRow[] }) {
  return (
    <Card className="not-prose -mx-2 my-8 gap-0 overflow-hidden py-0 sm:mx-0">
      <Table className="min-w-[560px]">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="bg-muted/50 px-4 text-muted-foreground">Feature</TableHead>
            <TableHead className="bg-primary/[0.06] px-4 font-bold text-primary">Emlet</TableHead>
            <TableHead className="bg-muted/50 px-4 font-bold text-foreground/70">{competitor}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.feature}>
              <TableCell className="whitespace-normal px-4 align-top text-muted-foreground">{row.feature}</TableCell>
              <TableCell className={cn('whitespace-normal bg-primary/[0.03] px-4 align-top text-foreground', row.emletWins && 'font-semibold')}>
                {row.emletWins && <CheckIcon className="-mt-0.5 mr-1.5 inline-block size-4 text-primary" />}
                {row.emlet}
              </TableCell>
              <TableCell className="whitespace-normal px-4 align-top text-foreground/70">{row.competitor}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}
