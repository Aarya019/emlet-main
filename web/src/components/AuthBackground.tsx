import { DotPattern } from '@/components/magicui/dot-pattern';
import { cn } from '@/lib/utils';

/** Shared backdrop for the auth pages (sign-in, sign-up, forgot/reset password): a faint dot grid with a soft blue glow at the top. */
export default function AuthBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-muted">
      <DotPattern
        width={20}
        height={20}
        className={cn('fill-slate-300/80 [mask-image:radial-gradient(640px_circle_at_50%_30%,white,transparent)]')}
      />
      <div className="absolute left-1/2 top-[-12rem] h-[28rem] w-[48rem] -translate-x-1/2 rounded-full bg-glow/15 blur-3xl" />
    </div>
  );
}
