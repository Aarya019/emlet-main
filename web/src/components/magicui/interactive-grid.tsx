'use client';

import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

interface InteractiveGridProps {
  className?: string;
  /** Size of one square in CSS pixels on wide screens (phones use a little less). */
  cellSize?: number;
  /** How long a lit square takes to fade, in milliseconds. */
  fade?: number;
  /** How strong the resting grid lines are, 0 to 1. */
  lineOpacity?: number;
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
 * Interactive Grid: a faint grid of squares; the square under the cursor, and a few around it, light up
 * in the accent colour and fade out behind it, like Magic UI's Interactive Grid Pattern.
 * One canvas: the grid lines are drawn once per resize and copied each frame, and only lit squares are
 * painted, so it stays light on phones. With no pointer (phones, a resting mouse) a slow trail drifts
 * across instead. One still grid for people who ask for reduced motion; it stops while off screen or hidden.
 */
export function InteractiveGrid({ className, cellSize = 44, fade = 1100, lineOpacity = 0.07 }: InteractiveGridProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ink = readColor('--color-white', [11, 18, 32]);
    const accent = readColor('--primary-bright', [249, 115, 22]);

    let width = 0, height = 0, dpr = 1, size = cellSize, cols = 0, rows = 0;
    const gridLayer = document.createElement('canvas');
    // When each square was last lit (ms), keyed by row * cols + col.
    const lit = new Map<number, number>();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      size = width < 640 ? Math.round(cellSize * 0.8) : cellSize;
      cols = Math.ceil(width / size) + 1;
      rows = Math.ceil(height / size) + 1;
      canvas.width = gridLayer.width = Math.round(width * dpr);
      canvas.height = gridLayer.height = Math.round(height * dpr);
      const g = gridLayer.getContext('2d');
      if (!g) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, width, height);
      g.strokeStyle = rgba(ink, lineOpacity);
      g.lineWidth = 1;
      // Centre the grid so the hero sits on whole squares.
      const offX = ((width % size) / 2) - size;
      g.beginPath();
      for (let x = offX; x <= width + size; x += size) { g.moveTo(Math.round(x) + 0.5, 0); g.lineTo(Math.round(x) + 0.5, height); }
      for (let y = 0; y <= height; y += size) { g.moveTo(0, Math.round(y) + 0.5); g.lineTo(width, Math.round(y) + 0.5); }
      g.stroke();
      lit.clear();
      draw(performance.now());
    };

    const offsetX = () => ((width % size) / 2) - size;

    const light = (x: number, y: number, t: number) => {
      const c = Math.floor((x - offsetX()) / size);
      const r = Math.floor(y / size);
      if (c < 0 || r < 0 || c > cols || r > rows) return;
      lit.set(r * (cols + 1) + c, t);
    };

    const draw = (t: number) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(gridLayer, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const ox = offsetX();
      for (const [key, at] of lit) {
        const age = (t - at) / fade;
        if (age >= 1) { lit.delete(key); continue; }
        const k = 1 - age * age; // ease out
        const c = key % (cols + 1);
        const r = (key - c) / (cols + 1);
        const x = Math.round(ox + c * size) + 0.5;
        const y = Math.round(r * size) + 0.5;
        ctx.fillStyle = rgba(accent, 0.16 * k);
        ctx.fillRect(x, y, size - 1, size - 1);
        ctx.strokeStyle = rgba(accent, 0.45 * k);
        ctx.strokeRect(x, y, size - 1, size - 1);
      }
    };

    const pointer = { x: 0, y: 0, active: false, lastMove: 0 };
    let raf = 0;
    let running = false;
    let lastDrift = 0;

    const frame = (t: number) => {
      if (!running) return;
      const idle = !pointer.active || t - pointer.lastMove > 2500;
      if (idle && t - lastDrift > 140) {
        // A slow figure-eight trail, so the grid still feels alive with no cursor.
        lastDrift = t;
        light(width * (0.5 + 0.36 * Math.sin(t / 5200)), height * (0.45 + 0.3 * Math.sin(t / 3700 + 1)), t);
      }
      draw(t);
      raf = requestAnimationFrame(frame);
    };
    const start = () => { if (!running && !reduceMotion) { running = true; raf = requestAnimationFrame(frame); } };
    const stop = () => { running = false; cancelAnimationFrame(raf); };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      pointer.active = y >= 0 && y <= rect.height && x >= 0 && x <= rect.width;
      if (!pointer.active) return;
      const t = performance.now();
      // Fill in squares between this event and the last so a fast swipe leaves an unbroken trail.
      const steps = pointer.lastMove ? Math.min(8, Math.ceil(Math.hypot(x - pointer.x, y - pointer.y) / (size / 2))) : 1;
      for (let i = 1; i <= steps; i++) light(pointer.x + ((x - pointer.x) * i) / steps, pointer.y + ((y - pointer.y) * i) / steps, t);
      pointer.x = x;
      pointer.y = y;
      pointer.lastMove = t;
    };
    const onPointerLeave = () => { pointer.active = false; };

    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    if (!reduceMotion) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      document.documentElement.addEventListener('pointerleave', onPointerLeave);
    }
    const intersection = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !document.hidden) start(); else stop();
    });
    intersection.observe(canvas);
    const onVisibility = () => { if (document.hidden) stop(); else start(); };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      stop();
      resizeObserver.disconnect();
      intersection.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      document.documentElement.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [cellSize, fade, lineOpacity]);

  return <canvas ref={canvasRef} aria-hidden className={cn('pointer-events-none block h-full w-full', className)} />;
}
