'use client';

import { useEffect, useRef, useState } from 'react';

// ─────────────────────────────────────────────
// Mini infinite runner game
// ─────────────────────────────────────────────

const CW = 560, CH = 160;
const FLOOR = 130;
const PX = 70, PW = 32, PH = 28;
const GRAVITY = 0.72, JUMP_V = -14.5;

// ── colours, read from the site's theme tokens (globals.css) so the game matches the app ──
type Palette = { page: string; surface: string; ink: string; primary: string; bright: string; danger: string; font: string; mono: string };

const FALLBACK: Palette = {
  page: '#f8fafc', surface: '#ffffff', ink: '#0b1220', primary: '#bd3d0b', bright: '#f97316', danger: '#dc2626',
  font: 'system-ui, sans-serif', mono: 'ui-monospace, monospace',
};

function readPalette(el: HTMLElement): Palette {
  const cs = getComputedStyle(el);
  const v = (name: string, fb: string) => cs.getPropertyValue(name).trim() || fb;
  return {
    page: v('--color-black', FALLBACK.page),
    surface: v('--surface', FALLBACK.surface),
    ink: v('--color-white', FALLBACK.ink),
    primary: v('--primary', FALLBACK.primary),
    bright: v('--primary-bright', FALLBACK.bright),
    danger: FALLBACK.danger,
    font: getComputedStyle(document.body).fontFamily || FALLBACK.font,
    mono: v('--font-geist-mono', '') ? `${v('--font-geist-mono', '')}, ui-monospace, monospace` : FALLBACK.mono,
  };
}

// '#rrggbb' (or '#rgb') at an opacity; any other colour string is returned as is
function alpha(hex: string, a: number) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) return hex;
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// ── rounded-rect helper ──
function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// ── draw the cat character ──
function drawCat(ctx: CanvasRenderingContext2D, x: number, y: number, alive: boolean, frame: number, pal: Palette) {
  const bodyColor  = alive ? pal.bright : pal.danger;
  const darkColor  = alive ? pal.primary : alpha(pal.danger, 0.8);
  const eyeColor   = pal.ink;
  const noseColor  = alive ? '#fdba74' : '#fca5a5';

  // walking leg bob (only when alive & grounded)
  const legSwing = alive ? Math.sin(frame * 0.22) * 3 : 0;
  // tail wag
  const tailWag  = Math.sin(frame * 0.18) * 12;

  // tail
  ctx.save();
  ctx.strokeStyle = darkColor;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 2, y + PH - 6);
  ctx.quadraticCurveTo(x - 10, y + PH - 14 + tailWag * 0.4, x - 4, y - 6 + tailWag);
  ctx.stroke();
  ctx.restore();

  // body
  ctx.fillStyle = bodyColor;
  rr(ctx, x, y + 4, PW, PH - 4, 8);
  ctx.fill();

  // belly stripe
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  rr(ctx, x + 8, y + 10, PW - 16, PH - 14, 5);
  ctx.fill();

  // head
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.ellipse(x + PW * 0.62, y + 2, 12, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // ears (triangles)
  ctx.fillStyle = darkColor;
  const hcx = x + PW * 0.62;
  ctx.beginPath();
  ctx.moveTo(hcx - 10, y - 2);
  ctx.lineTo(hcx - 5,  y - 12);
  ctx.lineTo(hcx - 1,  y - 2);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(hcx + 2,  y - 2);
  ctx.lineTo(hcx + 7,  y - 11);
  ctx.lineTo(hcx + 11, y - 2);
  ctx.closePath(); ctx.fill();
  // inner ear
  ctx.fillStyle = noseColor;
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.moveTo(hcx - 9, y - 3);
  ctx.lineTo(hcx - 5, y - 10);
  ctx.lineTo(hcx - 2, y - 3);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(hcx + 3,  y - 3);
  ctx.lineTo(hcx + 7,  y - 10);
  ctx.lineTo(hcx + 10, y - 3);
  ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;

  // eyes
  ctx.fillStyle = eyeColor;
  ctx.beginPath();
  ctx.ellipse(hcx - 4, y + 3, alive ? 2.5 : 1.5, alive ? 3 : 1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(hcx + 4, y + 3, alive ? 2.5 : 1.5, alive ? 3 : 1, 0, 0, Math.PI * 2);
  ctx.fill();
  // eye shine
  if (alive) {
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(hcx - 3, y + 2, 0.9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(hcx + 5, y + 2, 0.9, 0, Math.PI * 2); ctx.fill();
  }

  // nose
  ctx.fillStyle = noseColor;
  ctx.beginPath();
  ctx.ellipse(hcx, y + 7, 2, 1.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // whiskers
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 0.9;
  for (const [dx, dy, len, dir] of [[-3, 7, 10, -1], [-3, 9, 9, -1], [3, 7, 10, 1], [3, 9, 9, 1]] as [number,number,number,number][]) {
    ctx.beginPath();
    ctx.moveTo(hcx + dx, y + dy);
    ctx.lineTo(hcx + dx + len * dir, y + dy - 1);
    ctx.stroke();
  }

  // legs
  ctx.fillStyle = darkColor;
  const legY = y + PH - 1;
  ctx.beginPath(); rr(ctx, x + 4,       legY + legSwing,  8, 7, 3); ctx.fill();
  ctx.beginPath(); rr(ctx, x + PW - 12, legY - legSwing,  8, 7, 3); ctx.fill();
}

// ── draw one obstacle (spam email column): flat ink block with a white envelope and a red "spam" dot ──
function drawObstacle(ctx: CanvasRenderingContext2D, ob: { x: number; w: number; h: number }, pal: Palette) {
  const x = ob.x, y = FLOOR - ob.h, w = ob.w, h = ob.h;
  // column body
  ctx.fillStyle = alpha(pal.ink, 0.88);
  rr(ctx, x, y, w, h, 4);
  ctx.fill();
  // envelope icon
  const ex = x + w / 2 - 6, ey = y + 6;
  ctx.fillStyle = alpha(pal.surface, 0.9);
  rr(ctx, ex, ey, 12, 9, 2);
  ctx.fill();
  ctx.strokeStyle = alpha(pal.ink, 0.55);
  ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(ex + 1, ey + 1); ctx.lineTo(ex + 6, ey + 4.5); ctx.lineTo(ex + 11, ey + 1); ctx.stroke();
  // spam badge
  ctx.fillStyle = pal.danger;
  ctx.beginPath(); ctx.arc(ex + 12, ey, 2.6, 0, Math.PI * 2); ctx.fill();
}

function RunnerGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sRef = useRef({
    phase: 'idle' as 'idle' | 'playing' | 'dead',
    score: 0,
    speed: 4.5,
    raf: 0,
    playerY: FLOOR - PH,
    velY: 0,
    grounded: true,
    obstacles: [] as { x: number; w: number; h: number }[],
    nextObs: 90,
    trackOff: 0,
    cloudOff: 0,
    frame: 0,
    // parallax stars / particles
    stars: Array.from({ length: 28 }, () => ({
      x: Math.random() * CW,
      y: 10 + Math.random() * 70,
      r: 0.5 + Math.random() * 1.5,
      spd: 0.4 + Math.random() * 0.8,
    })),
    // ground pebbles
    pebbles: Array.from({ length: 14 }, (_, i) => ({
      x: (i / 14) * CW + Math.random() * 20,
      y: FLOOR + 6 + Math.random() * 8,
      r: 1 + Math.random() * 2,
    })),
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = sRef.current;
    const pal = readPalette(canvas);
    // sharp on high-density screens: draw at device pixels, show at CSS size
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = CW * dpr;
    canvas.height = CH * dpr;

    function draw() {
      const c = ctx!;
      c.save();
      c.setTransform(dpr, 0, 0, dpr, 0, 0);

      // flat light background
      c.fillStyle = pal.surface;
      c.fillRect(0, 0, CW, CH);

      // drifting dot field (the "stars"), like the homepage's dots
      s.stars.forEach(st => {
        c.fillStyle = alpha(pal.ink, 0.08 + st.r * 0.04);
        c.beginPath();
        c.arc(st.x, st.y, 0.6 + st.r * 0.45, 0, Math.PI * 2);
        c.fill();
      });

      // distant skyline (static), very faint
      const buildings = [
        [20,  50, 18, 40], [42,  55, 14, 35], [60,  45, 22, 45],
        [86,  58, 12, 32], [102, 48, 20, 42], [126, 52, 16, 38],
        [146, 44, 24, 46], [174, 56, 14, 34], [192, 46, 18, 44],
        [480, 50, 18, 40], [502, 42, 24, 48], [528, 55, 15, 35],
      ];
      buildings.forEach(([bx, , bw, bh]) => {
        c.fillStyle = alpha(pal.ink, 0.045);
        c.fillRect(bx, FLOOR - bh, bw, bh);
        c.fillStyle = alpha(pal.bright, 0.18);
        for (let wx = bx + 3; wx < bx + bw - 3; wx += 5) {
          for (let wy = FLOOR - bh + 4; wy < FLOOR - 4; wy += 6) {
            c.fillRect(wx, wy, 2, 3);
          }
        }
      });

      // ground
      c.fillStyle = pal.page;
      c.fillRect(0, FLOOR, CW, CH - FLOOR);

      // floor line
      c.strokeStyle = alpha(pal.ink, 0.18);
      c.lineWidth = 1;
      c.setLineDash([]);
      c.beginPath();
      c.moveTo(0, FLOOR + 0.5); c.lineTo(CW, FLOOR + 0.5);
      c.stroke();

      // scrolling dashes
      c.strokeStyle = alpha(pal.bright, 0.35);
      c.lineWidth = 1;
      c.setLineDash([14, 10]);
      c.lineDashOffset = -s.trackOff;
      c.beginPath();
      c.moveTo(0, FLOOR + 12.5); c.lineTo(CW, FLOOR + 12.5);
      c.stroke();
      c.setLineDash([]);

      // scrolling pebbles
      s.pebbles.forEach(p => {
        c.fillStyle = alpha(pal.ink, 0.1);
        c.beginPath();
        c.ellipse(p.x, p.y, p.r * 1.5, p.r, 0, 0, Math.PI * 2);
        c.fill();
      });

      // obstacles
      s.obstacles.forEach(ob => drawObstacle(c, ob, pal));

      // cat
      drawCat(c, PX, s.playerY, s.phase !== 'dead', s.frame, pal);

      // HUD
      c.textBaseline = 'middle';
      if (s.phase === 'playing') {
        c.fillStyle = alpha(pal.ink, 0.55);
        c.font = `600 13px ${pal.mono}`;
        c.textAlign = 'right';
        c.fillText(String(Math.floor(s.score)).padStart(5, '0'), CW - 14, 18);
      }
      if (s.phase === 'idle') {
        // white pill with a faint border
        c.shadowColor = alpha(pal.ink, 0.08);
        c.shadowBlur = 12;
        c.shadowOffsetY = 2;
        c.fillStyle = pal.surface;
        rr(c, CW / 2 - 140, CH / 2 - 17, 280, 34, 17);
        c.fill();
        c.shadowColor = 'transparent';
        c.shadowBlur = 0;
        c.shadowOffsetY = 0;
        c.strokeStyle = alpha(pal.ink, 0.12);
        c.lineWidth = 1;
        c.stroke();
        c.fillStyle = alpha(pal.ink, 0.8);
        c.font = `500 13px ${pal.font}`;
        c.textAlign = 'center';
        c.fillText('Space / tap to start  •  help the cat dodge spam!', CW / 2, CH / 2 + 1);
      }
      if (s.phase === 'dead') {
        c.fillStyle = alpha(pal.surface, 0.82);
        c.fillRect(0, 0, CW, CH);
        c.fillStyle = pal.primary;
        c.font = `700 18px ${pal.font}`;
        c.textAlign = 'center';
        c.fillText('Game over', CW / 2, CH / 2 - 10);
        c.fillStyle = alpha(pal.ink, 0.65);
        c.font = `500 12px ${pal.font}`;
        c.fillText(`Score: ${Math.floor(s.score)}   •   tap or Space to retry`, CW / 2, CH / 2 + 13);
      }
      c.restore();
    }

    function loop() {
      s.frame++;
      if (s.phase === 'dead') { draw(); return; }

      s.velY += GRAVITY;
      s.playerY += s.velY;
      if (s.playerY >= FLOOR - PH) {
        s.playerY = FLOOR - PH;
        s.velY = 0;
        s.grounded = true;
      }

      s.trackOff = (s.trackOff + s.speed * 0.7) % 24;
      s.cloudOff = (s.cloudOff + s.speed * 0.15) % CW;

      // scroll stars
      s.stars.forEach(st => {
        st.x -= st.spd;
        if (st.x < -4) { st.x = CW + 4; st.y = 10 + Math.random() * 70; }
      });

      // scroll pebbles
      s.pebbles.forEach(p => {
        p.x -= s.speed * 0.9;
        if (p.x < -10) { p.x = CW + 10; p.y = FLOOR + 6 + Math.random() * 8; }
      });

      // spawn obstacles
      s.nextObs--;
      if (s.nextObs <= 0) {
        // occasionally double obstacle
        const n = Math.random() < 0.18 ? 2 : 1;
        for (let i = 0; i < n; i++) {
          s.obstacles.push({ x: CW + 10 + i * 28, w: 16 + Math.random() * 14, h: 22 + Math.random() * 36 });
        }
        s.nextObs = Math.max(45, 88 + Math.random() * 52 - s.score / 180);
      }
      s.obstacles.forEach(ob => { ob.x -= s.speed; });
      s.obstacles = s.obstacles.filter(ob => ob.x + ob.w > -6);

      s.speed = Math.min(11, 4.5 + s.score / 480);
      s.score += 0.16 * (s.speed / 4.5);

      // collision — 5 px forgiveness
      for (const ob of s.obstacles) {
        if (
          PX + 5         < ob.x + ob.w &&
          PX + PW - 5    > ob.x &&
          s.playerY + 5  < FLOOR &&
          s.playerY + PH - 5 > FLOOR - ob.h
        ) {
          s.phase = 'dead';
          draw();
          return;
        }
      }

      draw();
      s.raf = requestAnimationFrame(loop);
    }

    function act() {
      if (s.phase === 'dead') {
        s.phase = 'playing';
        s.score = 0; s.speed = 4.5;
        s.obstacles = []; s.nextObs = 90;
        s.playerY = FLOOR - PH; s.velY = 0;
        s.grounded = true; s.trackOff = 0; s.frame = 0;
        cancelAnimationFrame(s.raf);
        s.raf = requestAnimationFrame(loop);
        return;
      }
      if (s.phase === 'idle') {
        s.phase = 'playing';
        cancelAnimationFrame(s.raf);
        s.raf = requestAnimationFrame(loop);
      }
      if (s.grounded) {
        s.velY = JUMP_V;
        s.grounded = false;
      }
    }

    function onKey(e: KeyboardEvent) {
      if (e.code === 'Space' || e.code === 'ArrowUp') { e.preventDefault(); act(); }
    }
    function onTouch(e: TouchEvent) { e.preventDefault(); act(); }

    canvas.addEventListener('click', act);
    canvas.addEventListener('touchstart', onTouch, { passive: false });
    window.addEventListener('keydown', onKey);
    draw();

    return () => {
      canvas.removeEventListener('click', act);
      canvas.removeEventListener('touchstart', onTouch);
      window.removeEventListener('keydown', onKey);
      cancelAnimationFrame(s.raf);
    };
  }, []);

  return (
    <div style={{ width: '100%', maxWidth: CW, margin: '0 auto', textAlign: 'center' }}>
      <canvas
        ref={canvasRef}
        width={CW}
        height={CH}
        aria-label="Mini game: press Space or tap to help the cat jump over spam emails"
        style={{
          display: 'block',
          margin: '0 auto',
          width: CW,
          height: 'auto',
          aspectRatio: `${CW} / ${CH}`,
          borderRadius: 16,
          border: '1px solid color-mix(in srgb, var(--color-white) 10%, transparent)',
          boxShadow: '0 1px 2px color-mix(in srgb, var(--color-white) 6%, transparent), 0 12px 32px -16px color-mix(in srgb, var(--primary-bright) 35%, transparent)',
          cursor: 'pointer',
          maxWidth: '100%',
        }}
      />
    </div>
  );
}


// ─────────────────────────────────────────────
// Overlay
// ─────────────────────────────────────────────

const STEPS = [
  { icon: '🧠', text: 'Analysing your prompt...' },
  { icon: '✍️', text: 'Crafting compelling copy...' },
  { icon: '🎨', text: 'Designing layout & sections...' },
  { icon: '🖼️', text: 'Sourcing perfect images...' },
  { icon: '📐', text: 'Perfecting the structure...' },
  { icon: '✨', text: 'Adding finishing touches...' },
];

export default function EmailGeneratingOverlay() {
  const [stepIndex, setStepIndex] = useState(0);
  const [progress, setProgress] = useState(5);
  const [stepVisible, setStepVisible] = useState(true);

  // Slowly advance progress bar, capping at 90% until done
  useEffect(() => {
    const id = setInterval(() => {
      setProgress(p => {
        if (p >= 90) return 90;
        // Fast at start, slows down as it approaches 90
        const increment = Math.max(0.3, (90 - p) * 0.04);
        return Math.min(90, p + increment);
      });
    }, 350);
    return () => clearInterval(id);
  }, []);

  // Cycle through step labels with fade transition
  useEffect(() => {
    const id = setInterval(() => {
      setStepVisible(false);
      setTimeout(() => {
        setStepIndex(i => (i + 1) % STEPS.length);
        setStepVisible(true);
      }, 300);
    }, 2600);
    return () => clearInterval(id);
  }, []);

  const { icon, text } = STEPS[stepIndex];

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center overflow-y-auto px-4 py-6"
      style={{
        background: 'color-mix(in srgb, var(--color-black) 94%, transparent)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
      }}
    >
      <style>{`
        @keyframes cubeRotate {
          0%   { transform: rotateX(0deg)   rotateY(0deg); }
          100% { transform: rotateX(360deg) rotateY(360deg); }
        }
        @keyframes floatCube {
          0%, 100% { transform: translateY(0px);   }
          50%       { transform: translateY(-12px); }
        }
        @keyframes orbitA {
          from { transform: rotate(0deg)   translateX(88px) rotate(0deg);    }
          to   { transform: rotate(360deg) translateX(88px) rotate(-360deg); }
        }
        @keyframes orbitB {
          from { transform: rotate(120deg) translateX(88px) rotate(-120deg); }
          to   { transform: rotate(480deg) translateX(88px) rotate(-480deg); }
        }
        @keyframes orbitC {
          from { transform: rotate(240deg) translateX(88px) rotate(-240deg); }
          to   { transform: rotate(600deg) translateX(88px) rotate(-600deg); }
        }
        .gen-cube-scene {
          width: 92px;
          height: 92px;
          perspective: 420px;
        }
        .gen-cube {
          width: 100%;
          height: 100%;
          position: relative;
          transform-style: preserve-3d;
          animation: cubeRotate 6s linear infinite, floatCube 3.5s ease-in-out infinite;
        }
        .gen-face {
          position: absolute;
          width: 92px;
          height: 92px;
          border-radius: 14px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 26px;
          background: var(--surface);
          border: 1px solid color-mix(in srgb, var(--primary-bright) 35%, transparent);
          box-shadow: inset 0 0 0 4px color-mix(in srgb, var(--primary-bright) 6%, transparent);
        }
        .gen-face-front  { transform: rotateY(  0deg) translateZ(46px); background: color-mix(in srgb, var(--primary-bright) 12%, var(--surface)); }
        .gen-face-back   { transform: rotateY(180deg) translateZ(46px); background: color-mix(in srgb, var(--primary-bright) 12%, var(--surface)); }
        .gen-face-right  { transform: rotateY( 90deg) translateZ(46px); }
        .gen-face-left   { transform: rotateY(-90deg) translateZ(46px); }
        .gen-face-top    { transform: rotateX( 90deg) translateZ(46px); }
        .gen-face-bottom { transform: rotateX(-90deg) translateZ(46px); }
        .gen-orbit-dot {
          position: absolute;
          top: 50%; left: 50%;
          width: 8px; height: 8px;
          border-radius: 50%;
          margin: -4px;
        }
        .gen-dot-a { background: var(--primary-bright); animation: orbitA 3.2s linear infinite; }
        .gen-dot-b { background: var(--primary);        animation: orbitB 3.2s linear infinite; }
        .gen-dot-c { background: color-mix(in srgb, var(--color-white) 30%, transparent); animation: orbitC 3.2s linear infinite; }
        @media (prefers-reduced-motion: reduce) {
          .gen-cube, .gen-orbit-dot { animation: none; }
        }
      `}</style>

      {/* 3D cube + orbiting dots */}
      <div className="relative mb-4 flex h-[200px] w-[200px] items-center justify-center" aria-hidden="true">
        <div className="gen-orbit-dot gen-dot-a" />
        <div className="gen-orbit-dot gen-dot-b" />
        <div className="gen-orbit-dot gen-dot-c" />
        <div className="gen-cube-scene">
          <div className="gen-cube">
            <div className="gen-face gen-face-front">✉️</div>
            <div className="gen-face gen-face-back">📧</div>
            <div className="gen-face gen-face-right">⚡</div>
            <div className="gen-face gen-face-left">✨</div>
            <div className="gen-face gen-face-top">🧠</div>
            <div className="gen-face gen-face-bottom">🚀</div>
          </div>
        </div>
      </div>

      {/* Runner game, below the cube and above the heading */}
      <div className="mx-auto mb-6 w-full max-w-[560px]">
        <p className="mb-2 text-center text-[11px] font-medium uppercase tracking-[0.12em] text-white/60">
          🐱 Help the cat dodge spam while you wait
        </p>
        <RunnerGame />
      </div>

      {/* Heading */}
      <h2 className="font-heading mb-2 text-center text-2xl font-semibold tracking-tight text-white sm:text-[26px]">
        Generating your email...
      </h2>
      <p className="mb-5 text-center text-sm text-white/60">
        Grab a coffee ☕ while it&apos;s made. It takes about 15 to 25 seconds.
      </p>

      {/* Cycling step label */}
      <div
        className="mb-5 flex min-w-[290px] items-center justify-center gap-2.5 rounded-full border border-white/10 bg-surface px-5 py-2.5 shadow-sm"
        style={{
          opacity: stepVisible ? 1 : 0,
          transform: stepVisible ? 'translateY(0)' : 'translateY(8px)',
          transition: 'opacity 0.3s ease, transform 0.3s ease',
        }}
      >
        <span className="text-lg" aria-hidden="true">{icon}</span>
        <span className="text-sm font-medium text-white/80">{text}</span>
      </div>

      {/* Progress bar */}
      <div
        className="h-1 w-[290px] overflow-hidden rounded-full bg-white/10"
        role="progressbar"
        aria-label="Email generation progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress)}
      >
        <div
          className="h-full rounded-full bg-primary-bright"
          style={{ width: `${progress}%`, transition: 'width 0.5s ease' }}
        />
      </div>

      <p className="mt-3.5 text-center text-[11px] text-white/60">
        Please don&apos;t close or refresh. Your email is on its way.
      </p>
    </div>
  );
}
