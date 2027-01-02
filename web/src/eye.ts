const SEQ = ['U', 'U', 'D', 'D', 'L', 'R', 'L', 'R', 'B', 'A'];
const TAU = Math.PI * 2;

const T_OPEN = 420;
const T_FULL = 1700;
const T_GLITCH = 2550;
const T_END = 4000;

let buf: string[] = [];
let active = false;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smooth(v: number): number {
  return v * v * (3 - 2 * v);
}

function easeOutBack(v: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const m = v - 1;
  return 1 + c3 * m * m * m + c1 * m * m;
}

// Konami

function token(t: string): void {
  if (active) return;
  buf.push(t);
  let keep = 0;
  for (let k = Math.min(buf.length, SEQ.length); k > 0; k--) {
    let ok = true;
    for (let i = 0; i < k; i++) {
      if (buf[buf.length - k + i] !== SEQ[i]) { ok = false; break; }
    }
    if (ok) { keep = k; break; }
  }
  buf = buf.slice(buf.length - keep);
  if (keep === SEQ.length) {
    buf = [];
    trigger();
  }
}

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key;
  const m: Record<string, string> = {
    ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R',
    Up: 'U', Down: 'D', Left: 'L', Right: 'R',
    b: 'B', B: 'B', a: 'A', A: 'A'
  };
  const hit = m[k];
  if (hit) {
    if (k.length > 1) e.preventDefault();
    token(hit);
  }
});

const ts = { t: 0, max: 0, fired: false, moves: {} as Record<number, { x0: number; y0: number; x: number; y: number }> };

function touchMoveDist(): number {
  let worst = 0;
  for (const m of Object.values(ts.moves)) {
    const dx = m.x - m.x0;
    const dy = m.y - m.y0;
    const d = Math.hypot(dx, dy);
    if (d > worst) worst = d;
  }
  return worst;
}

document.addEventListener('touchstart', (e) => {
  if (active) return;
  if (e.touches.length === 1) {
    ts.t = performance.now();
    ts.moves = {};
    ts.fired = false;
  }
  ts.max = Math.max(ts.max, e.touches.length);
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i];
    ts.moves[t.identifier] = { x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY };
  }
}, { passive: true });

document.addEventListener('touchmove', (e) => {
  if (active) return;
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i];
    const m = ts.moves[t.identifier];
    if (!m) continue;
    m.x = t.clientX;
    m.y = t.clientY;
    if (e.touches.length === 1 && ts.max === 1 && !ts.fired) {
      const dx = m.x - m.x0;
      const dy = m.y - m.y0;
      if (dx * dx + dy * dy > 2500) {
        ts.fired = true;
        if (Math.abs(dx) > Math.abs(dy)) token(dx > 0 ? 'R' : 'L');
        else token(dy > 0 ? 'D' : 'U');
      }
    }
  }
}, { passive: true });

document.addEventListener('touchend', (e) => {
  if (e.touches.length) return;
  if (!active && !ts.fired) {
    const dt = performance.now() - ts.t;
    const dist = touchMoveDist();
    if (ts.max >= 2) {
      if (dt < 620 && dist < 54) token('B');
    } else if (ts.max === 1) {
      if (dist < 20 && dt < 380) token('A');
    }
  }
  ts.max = 0;
  ts.moves = {};
}, { passive: true });

document.addEventListener('touchcancel', () => { ts.max = 0; ts.moves = {}; }, { passive: true });

// Lid shape: two cubic beziers that meet at the eye corners

function aperturePath(c: CanvasRenderingContext2D, ex: number, ey: number, r: number, open: number): void {
  const b = r * 0.66 * open;
  const k = r * 0.46;
  c.beginPath();
  c.moveTo(ex - r, ey);
  c.bezierCurveTo(ex - k, ey - b * 1.34, ex + k, ey - b * 1.34, ex + r, ey);
  c.bezierCurveTo(ex + k, ey + b * 1.06, ex - k, ey + b * 1.06, ex - r, ey);
  c.closePath();
}

function holePath(ex: number, ey: number, r: number, open: number): string {
  const b = r * 0.66 * open;
  const k = r * 0.46;
  return `M${ex + r} ${ey} C${ex + k} ${ey - b * 1.34} ${ex - k} ${ey - b * 1.34} ${ex - r} ${ey} C${ex - k} ${ey + b * 1.06} ${ex + k} ${ey + b * 1.06} ${ex + r} ${ey} Z`;
}

function drawSkin(c: CanvasRenderingContext2D, ex: number, ey: number, r: number, open: number): void {
  if (open <= 0.02) return;
  const n = 8;
  c.save();
  c.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const k = (i >> 1) / 3;
    const spread = (k - 0.35) * 1.5;
    const x0 = ex + side * r * 0.94;
    const y0 = ey + spread * r * 0.4 * open;
    const len = r * (0.5 + 0.55 * k);
    const bend = spread * r * 0.55;
    const x1 = ex + side * (r * 0.94 + len);
    const y1 = y0 + bend;
    c.beginPath();
    c.moveTo(x0, y0);
    c.bezierCurveTo(
      ex + side * (r * 0.94 + len * 0.42), y0 + bend * 0.35,
      ex + side * (r * 0.94 + len * 0.74), y0 + bend * 0.82,
      x1, y1
    );
    c.strokeStyle = `rgba(3,7,14,${(0.3 - 0.05 * k).toFixed(3)})`;
    c.lineWidth = Math.max(1, r * 0.016);
    c.stroke();
    c.beginPath();
    c.moveTo(x0, y0 - r * 0.02);
    c.bezierCurveTo(
      ex + side * (r * 0.94 + len * 0.42), y0 + bend * 0.3 - r * 0.02,
      ex + side * (r * 0.94 + len * 0.7), y0 + bend * 0.78 - r * 0.02,
      x1, y1 - r * 0.02
    );
    c.strokeStyle = `rgba(255,255,255,${(0.05 - 0.01 * k).toFixed(3)})`;
    c.lineWidth = Math.max(1, r * 0.01);
    c.stroke();
  }
  c.restore();
}

function drawVeins(c: CanvasRenderingContext2D, ex: number, ey: number, r: number): void {
  c.save();
  c.lineCap = 'round';
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU + (i % 2 ? 0.3 : -0.2);
    const px = ex + Math.cos(a) * r * 1.05;
    const py = ey + Math.sin(a) * r * 0.72;
    const tx = ex + Math.cos(a) * r * 0.26;
    const ty = ey + Math.sin(a) * r * 0.2;
    const mx = ex + Math.cos(a + 0.35) * r * 0.7;
    const my = ey + Math.sin(a + 0.35) * r * 0.5;
    c.beginPath();
    c.moveTo(px, py);
    c.quadraticCurveTo(mx, my, tx, ty);
    c.strokeStyle = `rgba(142,22,22,${(0.34 + (i % 3) * 0.06).toFixed(2)})`;
    c.lineWidth = Math.max(1, r * (0.012 - (i % 3) * 0.002));
    c.stroke();
  }
  c.restore();
}

function drawEyeball(c: CanvasRenderingContext2D, ex: number, ey: number, r: number, open: number, t: number, gx: number, gy: number, glitch: boolean): void {
  if (open <= 0.02) {
    c.save();
    c.beginPath();
    c.moveTo(ex - r, ey);
    c.bezierCurveTo(ex - r * 0.4, ey - r * 0.035, ex + r * 0.4, ey - r * 0.035, ex + r, ey);
    c.strokeStyle = 'rgba(3,6,12,0.8)';
    c.lineWidth = Math.max(1.5, r * 0.018);
    c.lineCap = 'round';
    c.stroke();
    c.restore();
    return;
  }

  c.save();
  aperturePath(c, ex, ey, r, open);
  c.clip();

  const scl = c.createRadialGradient(ex - r * 0.22, ey - r * 0.16, r * 0.05, ex, ey, r * 1.2);
  scl.addColorStop(0, '#f8f1e6');
  scl.addColorStop(0.58, '#dfd2c0');
  scl.addColorStop(1, '#6f4c46');
  c.fillStyle = scl;
  c.fillRect(ex - r * 1.1, ey - r * 1.5, r * 2.2, r * 3);

  drawVeins(c, ex, ey, r);

  const ix = ex + gx * r * 0.3;
  const iy = ey + gy * r * 0.22;
  const ir = r * 0.36;

  const iris = c.createRadialGradient(ix + ir * 0.1, iy - ir * 0.14, ir * 0.06, ix, iy, ir);
  iris.addColorStop(0, '#b8c6bb');
  iris.addColorStop(0.4, '#5d746c');
  iris.addColorStop(0.78, '#33453f');
  iris.addColorStop(1, '#0d1513');
  c.fillStyle = iris;
  c.beginPath();
  c.arc(ix, iy, ir, 0, TAU);
  c.fill();

  c.save();
  c.strokeStyle = 'rgba(0,0,0,0.24)';
  c.lineWidth = Math.max(1, ir * 0.03);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU + t * 0.00002;
    c.beginPath();
    c.moveTo(ix + Math.cos(a) * ir * 0.42, iy + Math.sin(a) * ir * 0.42);
    c.lineTo(ix + Math.cos(a) * ir * 0.88, iy + Math.sin(a) * ir * 0.88);
    c.stroke();
  }
  c.restore();

  c.strokeStyle = 'rgba(3,6,8,0.85)';
  c.lineWidth = Math.max(1.5, ir * 0.1);
  c.beginPath();
  c.arc(ix, iy, ir * 0.97, 0, TAU);
  c.stroke();

  const pr = ir * (glitch ? 0.2 + Math.random() * 0.12 : 0.26 + 0.05 * Math.sin(t * 0.003));
  c.fillStyle = '#010102';
  c.beginPath();
  c.arc(ix, iy, pr, 0, TAU);
  c.fill();

  c.fillStyle = 'rgba(245,248,242,0.86)';
  c.beginPath();
  c.ellipse(ix - ir * 0.34, iy - ir * 0.38, ir * 0.19, ir * 0.13, -0.5, 0, TAU);
  c.fill();
  c.fillStyle = 'rgba(245,248,242,0.34)';
  c.beginPath();
  c.arc(ix + ir * 0.3, iy + ir * 0.33, ir * 0.075, 0, TAU);
  c.fill();

  c.restore();

  aperturePath(c, ex, ey, r, open);
  c.strokeStyle = 'rgba(6,3,5,0.92)';
  c.lineWidth = Math.max(2, r * 0.028);
  c.lineJoin = 'round';
  c.stroke();

  c.save();
  c.beginPath();
  c.moveTo(ex - r, ey);
  c.bezierCurveTo(ex - r * 0.46, ey - r * 0.66 * open * 1.34, ex + r * 0.46, ey - r * 0.66 * open * 1.34, ex + r, ey);
  c.strokeStyle = 'rgba(255,214,200,0.12)';
  c.lineWidth = Math.max(1, r * 0.012);
  c.stroke();
  c.restore();
}

// Run

function trigger(): void {
  if (active) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  active = true;
  buf = [];
  run();
}

function run(): void {
  const app = document.getElementById('app');
  if (!app) { active = false; return; }

  const canvas = document.createElement('canvas');
  canvas.className = 'eye-canvas';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) { canvas.remove(); active = false; return; }

  const snap = document.createElement('canvas');
  const sctx = snap.getContext('2d');
  const tintR = document.createElement('canvas');
  const rctx = tintR.getContext('2d');
  const tintC = document.createElement('canvas');
  const cctx = tintC.getContext('2d');
  if (!sctx || !rctx || !cctx) { canvas.remove(); active = false; return; }

  const APP = app!;
  const CTX = ctx!;
  const SCTX = sctx!;
  const RCTX = rctx!;
  const CCTX = cctx!;

  document.body.classList.add('eye-active');

  let W = 0, H = 0, dpr = 1, ex = 0, ey = 0, R = 0;
  let box = { left: 0, top: 0, width: 0, height: 0 };

  function measure(): void {
    const r = APP.getBoundingClientRect();
    box = { left: r.left, top: r.top, width: r.width, height: r.height };
  }

  function resize(): void {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    for (const c of [canvas, snap, tintR, tintC]) {
      c.width = Math.max(1, Math.round(W * dpr));
      c.height = Math.max(1, Math.round(H * dpr));
    }
    CTX.setTransform(dpr, 0, 0, dpr, 0, 0);
    ex = W / 2;
    ey = H / 2;
    R = Math.min(W, H) * 0.33;
    measure();
  }

  resize();
  window.addEventListener('resize', resize);

  let gx = 0, gy = 0, tgx = 0, tgy = 0, nextGaze = 0;
  let snapped = false;
  const t0 = performance.now();

  function snapshot(): void {
    SCTX.setTransform(1, 0, 0, 1, 0, 0);
    SCTX.clearRect(0, 0, snap.width, snap.height);
    SCTX.drawImage(canvas, 0, 0);
    snapped = true;
  }

  function glitch(p: number): void {
    const pw = canvas.width;
    const ph = canvas.height;

    RCTX.setTransform(1, 0, 0, 1, 0, 0);
    CCTX.setTransform(1, 0, 0, 1, 0, 0);
    RCTX.clearRect(0, 0, pw, ph);
    CCTX.clearRect(0, 0, pw, ph);
    RCTX.drawImage(snap, 0, 0);
    CCTX.drawImage(snap, 0, 0);
    RCTX.globalCompositeOperation = 'multiply';
    RCTX.fillStyle = '#ff2a12';
    RCTX.fillRect(0, 0, pw, ph);
    RCTX.globalCompositeOperation = 'source-over';
    CCTX.globalCompositeOperation = 'multiply';
    CCTX.fillStyle = '#00dcff';
    CCTX.fillRect(0, 0, pw, ph);
    CCTX.globalCompositeOperation = 'source-over';

    CTX.setTransform(1, 0, 0, 1, 0, 0);
    const dx = (5 + 18 * p) * dpr * (0.6 + Math.random() * 0.9);
    CTX.globalCompositeOperation = 'lighter';
    CTX.drawImage(tintR, dx, 0);
    CTX.drawImage(tintC, -dx, 0);
    CTX.globalCompositeOperation = 'source-over';

    const slices = 4 + ((Math.random() * 6) | 0);
    for (let s = 0; s < slices; s++) {
      const sy = Math.random() * ph;
      const sh = (0.02 + Math.random() * 0.1) * ph;
      const off = (Math.random() - 0.5) * pw * 0.24;
      CTX.drawImage(snap, 0, sy, pw, sh, off, sy, pw, sh);
    }

    const bars = 5 + ((Math.random() * 7) | 0);
    for (let b = 0; b < bars; b++) {
      const by = Math.random() * ph;
      const bh = (1 + Math.random() * 9) * dpr;
      const roll = Math.random();
      CTX.fillStyle = roll < 0.35
        ? 'rgba(255,255,255,0.14)'
        : roll < 0.65
          ? 'rgba(255,40,20,0.2)'
          : roll < 0.85 ? 'rgba(0,220,255,0.18)' : 'rgba(0,0,0,0.5)';
      CTX.fillRect(0, by, pw, bh);
    }

    CTX.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function finish(): void {
    window.removeEventListener('resize', resize);
    APP.style.clipPath = '';
    APP.style.transform = '';
    const card = APP.querySelector('.container');
    if (card instanceof HTMLElement) {
      card.style.transform = '';
      card.style.transformOrigin = '';
    }
    document.body.style.filter = '';
    document.body.classList.remove('eye-active');
    canvas.remove();
    window.location.reload();
  }

  function frame(now: number): void {
    const t = now - t0;
    if (t >= T_END) { finish(); return; }

    const glitching = t >= T_GLITCH;
    let open = 0;
    if (t >= T_OPEN) open = easeOutBack(clamp01((t - T_OPEN) / (T_FULL - T_OPEN)));

    if (t > T_FULL && t < T_GLITCH) {
      if (t > nextGaze) {
        tgx = (Math.random() - 0.5) * 1.8;
        tgy = (Math.random() - 0.5) * 1.4;
        nextGaze = t + 200 + Math.random() * 420;
      }
      gx += (tgx - gx) * 0.14;
      gy += (tgy - gy) * 0.14;
    }
    if (glitching) {
      gx += (Math.random() - 0.5) * 0.3;
      gy += (Math.random() - 0.5) * 0.2;
    }

    const jx = glitching ? (Math.random() - 0.5) * 14 : 0;
    const jy = glitching ? (Math.random() - 0.5) * 10 : 0;

    // Page skin: hole under the lids, content stretched around the eye
    const lx = ex - box.left - jx;
    const ly = ey - box.top - jy;
    APP.style.clipPath = `path("M0 0 H${box.width} V${box.height} H0 Z ${holePath(lx, ly, R, open)}")`;

    const card = APP.querySelector('.container');
    if (card instanceof HTMLElement) {
      const stretch = 1 + 0.11 * smooth(clamp01(open));
      const tilt = glitching ? (Math.random() - 0.5) * 9 : Math.sin(t * 0.0016) * 0.7;
      card.style.transformOrigin = `${lx}px ${ly}px`;
      card.style.transform = `scale(${stretch.toFixed(4)}) rotate(${tilt.toFixed(2)}deg)`;
    }
    if (glitching) {
      document.body.style.filter = `hue-rotate(${((Math.random() - 0.5) * 90).toFixed(0)}deg) contrast(${(1.4 + Math.random() * 0.9).toFixed(2)}) saturate(${(1.2 + Math.random()).toFixed(2)})`;
    }

    CTX.setTransform(dpr, 0, 0, dpr, 0, 0);
    CTX.clearRect(0, 0, W, H);

    // Shadow the lid casts on the page
    if (open > 0.02) {
      const shade = CTX.createRadialGradient(ex, ey, R * 0.84, ex, ey, R * 1.55);
      shade.addColorStop(0, `rgba(2,4,8,${(0.62 * clamp01(open)).toFixed(3)})`);
      shade.addColorStop(0.4, `rgba(2,4,8,${(0.26 * clamp01(open)).toFixed(3)})`);
      shade.addColorStop(1, 'rgba(2,4,8,0)');
      CTX.fillStyle = shade;
      CTX.beginPath();
      CTX.arc(ex, ey, R * 1.55, 0, TAU);
      CTX.fill();
    }

    drawSkin(CTX, ex, ey, R, open);
    drawEyeball(CTX, ex + jx, ey + jy, R, open, t, gx, gy, glitching);

    if (glitching) {
      if (!snapped) snapshot();
      glitch(clamp01((t - T_GLITCH) / (T_END - T_GLITCH)));
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}
