'use client';

import { useMemo } from 'react';
import type { GeneratedEmail } from '@/lib/ai/claude';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { runEmailChecklist, type CheckStatus, type ResolvedColors } from '@/lib/email/checklist';

interface EmailVerifyModalProps {
  email: GeneratedEmail;
  colors: ResolvedColors;
  htmlCode: string | null;
  /** Size of the email as it stands in the editor now, if measured. */
  liveBytes?: number;
  onClose: () => void;
}

const STATUS_STYLES: Record<CheckStatus, { dot: string; text: string; label: string }> = {
  fail: { dot: 'bg-red-400', text: 'text-red-400', label: 'Fix' },
  warn: { dot: 'bg-yellow-400', text: 'text-yellow-400', label: 'Warning' },
  pass: { dot: 'bg-brand-mint', text: 'text-brand-mint', label: 'Pass' },
};

export default function EmailVerifyModal({ email, colors, htmlCode, liveBytes, onClose }: EmailVerifyModalProps) {
  const categories = useMemo(() => runEmailChecklist(email, colors, htmlCode, liveBytes), [email, colors, htmlCode, liveBytes]);

  const allChecks = categories.flatMap((c) => c.checks);
  const failCount = allChecks.filter((c) => c.status === 'fail').length;
  const warnCount = allChecks.filter((c) => c.status === 'warn').length;
  const passCount = allChecks.filter((c) => c.status === 'pass').length;

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[85vh] grid-rows-[auto_auto_minmax(0,1fr)_auto] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Verify Email</DialogTitle>
        </DialogHeader>

        {/* Summary */}
        <div className="flex items-center gap-4 border-y border-border py-3 text-xs font-medium">
          <span className="flex items-center gap-1.5 text-red-400">
            <span className="w-1.5 h-1.5 rounded-full bg-red-400" /> {failCount} to fix
          </span>
          <span className="flex items-center gap-1.5 text-yellow-400">
            <span className="w-1.5 h-1.5 rounded-full bg-yellow-400" /> {warnCount} warning{warnCount === 1 ? '' : 's'}
          </span>
          <span className="flex items-center gap-1.5 text-brand-mint">
            <span className="w-1.5 h-1.5 rounded-full bg-brand-mint" /> {passCount} passed
          </span>
        </div>

        {/* Body */}
        <div className="overflow-y-auto space-y-5 -mx-6 px-6">
          {categories.map((category) => (
            <div key={category.name}>
              <h4 className="text-xs font-bold uppercase tracking-wide text-white/40 mb-2">{category.name}</h4>
              <div className="space-y-2.5">
                {category.checks.map((check) => {
                  const style = STATUS_STYLES[check.status];
                  return (
                    <div key={check.id} className="flex gap-2.5">
                      <span className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${style.dot}`} />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-white">{check.label}</div>
                        <div className="text-xs text-white/50 leading-relaxed">{check.message}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <DialogFooter>
          <Button variant="outline" className="w-full" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
