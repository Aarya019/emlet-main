'use client';

import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

interface DotFieldProps {
  className?: string;
  /** Distance between dots in CSS pixels on wide screens. */
  spacing?: number;
  /** How far the cursor's push reaches, in CSS pixels. */
  radius?: number;
  /** How hard the cursor pushes the dots away. */
  strength?: number;
}

type Rgb = [number, number, number];

/** Reads a CSS custom property as an rgb triple, e.g. "--primary-bright" → [249, 115, 22]. */
function readColor(name: string, fallback: Rgb): Rgb {
  if (typeof window === 'undefined') return fallback;
  const probe = document.createElement('span');
  probe.style.color = `var(${name})`;
  probe.style.display = 'none';
  document.body.appendChild(probe);
  const value = getComputedStyle(probe).color;
  probe.remove();
  const m = value.match(/(\d+(?:\.\d+)?)[ ,]+(\d+(?:\.\d+)?)[ ,]+(\d+(?:\.\d+)?)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : fallback;
}

const rgba = (c: Rgb, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

/**
 * Dot Field: a canvas of a few thousand small dots on a loose grid. The cursor pushes them aside
 * and the ones near it stretch into short dashes in the brand colours, then spring back.
 * With no pointer (phones, or a resting mouse) a slow invisible "cursor" drifts across instead.
 * Built in the Magic UI style (one canvas, no DOM per dot). It draws one still frame for people
 * who ask for reduced motion, and it stops drawing while it is off screen or the tab is hidden.
 */
export function DotField({ className, spacing = 22, radius = 170, strength = 1 }: DotFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    // Flat arrays keep a few thousand dots cheap: home x/y, offset x/y, velocity x/y, jitter seed.
    let hx = new Float32Array(0), hy = new Float32Array(0);
    let ox = new Float32Array(0), oy = new Float32Array(0);
    let vx = new Float32Array(0), vy = new Float32Array(0);
    let seed = new Float32Array(0);
    let count = 0;

    let ink: Rgb = [11, 18, 32];
    let palette: Rgb[] = [];
    const readPalette = () => {
      ink = readColor('--color-white', [11, 18, 32]);
      palette = [
        readColor('--grad-1', [208, 106, 5]),
        readColor('--primary-bright', [249, 115, 22]),
        readColor('--grad-3', [217, 52, 31]),
        readColor('--brand-magenta-bright', [217, 70, 239]),
      ];
    };

    const build = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const gap = width < 640 ? spacing * 1.3 : spacing;
      const cols = Math.ceil(width / gap) + 1;
      const rows = Math.ceil(height / gap) + 1;
      count = Math.min(cols * rows, 4000);
      hx = new Float32Array(count); hy = new Float32Array(count);
      ox = new Float32Array(count); oy = new Float32Array(count);
      vx = new Float32Array(count); vy = new Float32Array(count);
      seed = new Float32Array(count);
      let i = 0;
      for (let r = 0; r < rows && i < count; r++) {
        for (let c = 0; c < cols && i < count; c++, i++) {
          // A loose grid: each dot sits a little off its grid point so the field doesn't look like graph paper.
          hx[i] = c * gap + (Math.random() - 0.5) * gap * 0.7;
          hy[i] = r * gap + (Math.random() - 0.5) * gap * 0.7;
          seed[i] = Math.random() * Math.PI * 2;
        }
      }
    };

    // The real pointer, the smoothed point the field follows, and the drifting stand-in.
    const pointer = { x: -9999, y: -9999, active: false, lastMove: 0 };
    const focus = { x: -9999, y: -9999, power: 0 };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, width, height);

      // When the pointer has been still or away for a while, a slow figure-eight drift takes over.
      const idle = !pointer.active || t - pointer.lastMove > 2500;
      const targetX = idle ? width * (0.5 + 0.32 * Math.sin(t / 5200)) : pointer.x;
      const targetY = idle ? height * (0.45 + 0.28 * Math.sin(t / 3700 + 1)) : pointer.y;
      const targetPower = idle ? 0.55 : 1;
      if (focus.x < -1000) { focus.x = targetX; focus.y = targetY; }
      focus.x += (targetX - focus.x) * (idle ? 0.03 : 0.18);
      focus.y += (targetY - focus.y) * (idle ? 0.03 : 0.18);
      focus.power += (targetPower - focus.power) * 0.05;

      const R = width < 640 ? radius * 0.8 : radius;
      const R2 = R * R;
      const push = 26 * strength * focus.power;
      const time = t / 1000;

      // Dots far from the focus are drawn together as one faint path; near ones become coloured dashes.
      ctx.beginPath();
      const dashes: number[][] = palette.map(() => []);

      for (let i = 0; i < count; i++) {
        const dx = hx[i] - focus.x;
        const dy = hy[i] - focus.y;
        const d2 = dx * dx + dy * dy;

        // Spring toward home plus a push away from the focus.
        let fx = -ox[i] * 0.07;
        let fy = -oy[i] * 0.07;
        let near = 0;
        if (d2 < R2) {
          const d = Math.sqrt(d2) || 1;
          near = 1 - d / R;
          const f = near * near * push * 0.08;
          fx += (dx / d) * f;
          fy += (dy / d) * f;
        }
        // A barely-there breathing motion so the field is never fully still.
        fx += Math.sin(time * 0.9 + seed[i]) * 0.04;
        fy += Math.cos(time * 0.7 + seed[i] * 1.3) * 0.04;

        vx[i] = (vx[i] + fx) * 0.82;
        vy[i] = (vy[i] + fy) * 0.82;
        ox[i] += vx[i];
        oy[i] += vy[i];

        const x = hx[i] + ox[i];
        const y = hy[i] + oy[i];

        if (near > 0.04) {
          // Dash pointing away from the focus, longer the closer it is.
          const d = Math.sqrt(d2) || 1;
          const len = 1.5 + near * 7;
          const ux = dx / d, uy = dy / d;
          // Colour by angle around the focus, so a ring of warm colours follows the cursor.
          const angle = Math.atan2(dy, dx) + Math.PI + time * 0.4;
          const bucket = Math.floor(((angle / (Math.PI * 2)) * palette.length) % palette.length);
          dashes[bucket].push(x - ux * len * 0.5, y - uy * len * 0.5, x + ux * len * 0.5, y + uy * len * 0.5, near);
        } else {
          ctx.moveTo(x + 1, y);
          ctx.arc(x, y, 1, 0, Math.PI * 2);
        }
      }

      ctx.fillStyle = rgba(ink, 0.16);
      ctx.fill();

      ctx.lineCap = 'round';
      for (let b = 0; b < dashes.length; b++) {
        const list = dashes[b];
        if (list.length === 0) continue;
        // Two passes: a lighter ring further out, a stronger one close in.
        for (const [lo, hi, alpha, w] of [[0, 0.45, 0.55, 1.6], [0.45, 1.01, 0.95, 2]] as const) {
          ctx.beginPath();
          for (let k = 0; k < list.length; k += 5) {
            const n = list[k + 4];
            if (n < lo || n >= hi) continue;
            ctx.moveTo(list[k], list[k + 1]);
            ctx.lineTo(list[k + 2], list[k + 3]);
          }
          ctx.strokeStyle = rgba(palette[b], alpha * Math.max(focus.power, 0.6));
          ctx.lineWidth = w;
          ctx.stroke();
        }
      }
    };

    let raf: number | null = null;
    let visible = true;
    const loop = (t: number) => {
      raf = null;
      draw(t);
      if (visible && !document.hidden) raf = requestAnimationFrame(loop);
    };
    const start = () => {
      if (reduceMotion) { draw(0); return; }
      if (raf === null && visible && !document.hidden) raf = requestAnimationFrame(loop);
    };

    readPalette();
    build();
    start();

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = pointer.y >= -40 && pointer.y <= rect.height + 40;
      pointer.lastMove = performance.now();
    };
    const onPointerLeave = () => { pointer.active = false; };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onPointerLeave);

    const resizeObserver = new ResizeObserver(() => { build(); if (reduceMotion) draw(0); });
    resizeObserver.observe(canvas);

    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
    });
    intersection.observe(canvas);

    const onVisibility = () => { if (!document.hidden) start(); };
    document.addEventListener('visibilitychange', onVisibility);

    // Follow the light/dark switch.
    const themeObserver = new MutationObserver(() => { readPalette(); if (reduceMotion) draw(0); });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    return () => {
      if (raf !== null) cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onPointerMove);
      document.documentElement.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibility);
      resizeObserver.disconnect();
      intersection.disconnect();
      themeObserver.disconnect();
    };
  }, [spacing, radius, strength]);

  return <canvas ref={canvasRef} aria-hidden="true" className={cn('pointer-events-none block h-full w-full', className)} />;
}
