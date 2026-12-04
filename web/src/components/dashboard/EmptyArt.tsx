/**
 * Small illustrations for the dashboard's empty states, built from the theme's own surfaces so they follow it.
 * Decorative only. The pieces fan out a little on hover (the card around them is the `group`), and sit still for
 * people who ask for reduced motion.
 */

/** Three email cards fanned out: History, before the first email. */
export function EmailStackArt() {
  const card = 'absolute inset-0 rounded-xl border border-white/10 bg-surface shadow-md transition-transform duration-500 ease-out motion-reduce:transition-none';
  return (
    <div aria-hidden className="relative mx-auto mb-7 h-28 w-40">
      <div className={`${card} -rotate-[9deg] -translate-x-5 translate-y-1 opacity-70 group-hover:-translate-x-7 group-hover:-rotate-[12deg]`} />
      <div className={`${card} rotate-[8deg] translate-x-5 translate-y-1 opacity-80 group-hover:translate-x-7 group-hover:rotate-[11deg]`} />
      <div className={`${card} overflow-hidden group-hover:-translate-y-1.5`}>
        <div className="h-7 bg-primary/90" />
        <div className="space-y-1.5 p-3">
          <div className="h-2 w-3/4 rounded-full bg-white/20" />
          <div className="h-1.5 w-full rounded-full bg-white/10" />
          <div className="h-1.5 w-5/6 rounded-full bg-white/10" />
          <div className="mt-2.5 h-3.5 w-12 rounded-md bg-primary/80" />
        </div>
      </div>
      <span className="absolute -right-3 -top-3 flex size-7 items-center justify-center rounded-full bg-primary text-sm text-on-primary shadow-lg transition-transform duration-500 group-hover:scale-110 motion-reduce:transition-none">✦</span>
    </div>
  );
}

/** A brand kit card: logo mark, type sample and colour swatches. Brand, before the first brand. */
export function BrandKitArt() {
  const swatch = 'size-6 rounded-full border-2 border-surface shadow-sm transition-transform duration-500 ease-out motion-reduce:transition-none';
  return (
    <div aria-hidden className="relative mx-auto mb-7 h-28 w-44">
      <div className="absolute inset-0 rotate-[-4deg] rounded-xl border border-white/10 bg-surface/70 shadow-sm transition-transform duration-500 group-hover:rotate-[-7deg] motion-reduce:transition-none" />
      <div className="absolute inset-0 flex flex-col justify-between rounded-xl border border-white/10 bg-surface p-3.5 shadow-md transition-transform duration-500 group-hover:-translate-y-1 motion-reduce:transition-none">
        <div className="flex items-center gap-2">
          <div className="flex size-7 items-center justify-center rounded-lg bg-primary text-xs font-black text-on-primary">B</div>
          <div className="space-y-1">
            <div className="h-1.5 w-16 rounded-full bg-white/25" />
            <div className="h-1.5 w-10 rounded-full bg-white/10" />
          </div>
          <span className="ml-auto text-lg font-semibold leading-none tracking-tight text-white/70">Aa</span>
        </div>
        <div className="flex -space-x-1.5">
          <span className={`${swatch} bg-primary group-hover:-translate-y-1`} />
          <span className={`${swatch} bg-amber-300 delay-75 group-hover:-translate-y-1`} />
          <span className={`${swatch} bg-white/80 delay-100 group-hover:-translate-y-1`} />
          <span className={`${swatch} bg-white/30 delay-150 group-hover:-translate-y-1`} />
        </div>
      </div>
    </div>
  );
}
