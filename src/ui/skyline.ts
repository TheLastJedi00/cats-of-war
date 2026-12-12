/**
 * Cenário de fundo: telhados da cidade à noite, desenhados em baixa resolução
 * e ampliados sem suavização. Caixas d'água, antenas e janelas acesas.
 * Expõe `--ledge` (altura do parapeito em px CSS) para as telas apoiarem o gato nele.
 */

const SKY = ["#0b0a14", "#0f0d1a", "#141221", "#191630", "#1f1b36"];
const FAR = "#1a1730";
const FAR_WINDOW = "#2a2542";
const NEAR = "#0d0c17";
const TANK = "#1d2a44";
const TANK_TOP = "#27385a";
const WINDOW_ON = "#ffd166";
const WINDOW_WARM = "#c98a2e";
const LEDGE = "#141221";
const LEDGE_TOP = "#2a2542";
const MOON = "#f2ecff";
const MOON_SHADE = "#c9c2e6";
const HALO = "#211d38";
const STAR = "#9a93b8";

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Blinker {
  x: number;
  y: number;
  w: number;
  h: number;
  on: string;
  off: string;
  lit: boolean;
}

export function mountSkyline(): { setVisible(v: boolean): void } {
  const canvas = document.createElement("canvas");
  canvas.className = "skyline";
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);
  const ctx = canvas.getContext("2d")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let blinkers: Blinker[] = [];
  let scale = 4;

  const px = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };

  function draw(): void {
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    scale = vw < 640 ? 3 : 4;
    const w = Math.ceil(vw / scale);
    const h = Math.ceil(vh / scale);
    canvas.width = w;
    canvas.height = h;
    const r = rng(7);
    blinkers = [];

    // Céu em faixas com pontilhado nas transições
    const band = h / SKY.length;
    for (let i = 0; i < SKY.length; i++) {
      px(0, i * band, w, band + 1, SKY[i]);
      if (i > 0) {
        const y0 = Math.round(i * band);
        for (let y = y0 - 2; y < y0 + 2; y++)
          for (let x = (y & 1); x < w; x += 2) px(x, y, 1, 1, y < y0 ? SKY[i] : SKY[i - 1]);
      }
    }

    // Estrelas
    const stars = Math.round((w * h) / 380);
    for (let i = 0; i < stars; i++) {
      const x = r() * w;
      const y = r() * h * 0.55;
      const big = r() > 0.93;
      px(x, y, 1, 1, big ? MOON : STAR);
      if (big && r() > 0.4) blinkers.push({ x, y, w: 1, h: 1, on: MOON, off: SKY[Math.min(SKY.length - 1, Math.floor(y / band))], lit: true });
    }

    // Lua com halo pontilhado
    const mx = Math.round(w * 0.8);
    const my = Math.round(h * 0.2);
    const mr = Math.max(7, Math.round(Math.min(w, h) * 0.045));
    for (let y = -mr * 2; y <= mr * 2; y++)
      for (let x = -mr * 2; x <= mr * 2; x++) {
        const d = Math.hypot(x, y);
        if (d <= mr) px(mx + x, my + y, 1, 1, MOON);
        else if (d <= mr * 1.6 && (x + y) % 2 === 0) px(mx + x, my + y, 1, 1, HALO);
      }
    px(mx - mr * 0.4, my - mr * 0.2, 2, 2, MOON_SHADE);
    px(mx + mr * 0.3, my + mr * 0.35, 3, 2, MOON_SHADE);
    px(mx + mr * 0.1, my - mr * 0.55, 1, 1, MOON_SHADE);

    const ledgeH = Math.max(10, Math.round(h * 0.12));
    const ground = h - ledgeH;

    // Prédios ao fundo
    for (let x = -4; x < w; ) {
      const bw = 10 + Math.floor(r() * 22);
      const bh = Math.round(h * (0.28 + r() * 0.3));
      px(x, ground - bh, bw, bh + ledgeH, FAR);
      for (let wy = ground - bh + 4; wy < ground - 4; wy += 5)
        for (let wx = x + 3; wx < x + bw - 3; wx += 4) if (r() > 0.82) px(wx, wy, 2, 2, FAR_WINDOW);
      x += bw + (r() > 0.7 ? 2 : 0);
    }

    // Telhados da frente: caixas d'água, antenas e janelas acesas
    for (let x = -6; x < w; ) {
      const bw = 18 + Math.floor(r() * 30);
      const bh = Math.round(h * (0.1 + r() * 0.17));
      const top = ground - bh;
      px(x, top, bw, bh + ledgeH, NEAR);
      px(x, top, bw, 1, LEDGE_TOP);

      const feature = r();
      if (feature < 0.45 && bw > 22) {
        const tx = x + 4 + Math.floor(r() * (bw - 16));
        px(tx, top - 8, 10, 7, TANK);
        px(tx - 1, top - 9, 12, 2, TANK_TOP);
        px(tx + 2, top - 1, 1, 1, NEAR);
        px(tx + 7, top - 1, 1, 1, NEAR);
      } else if (feature < 0.75) {
        const ax = x + 3 + Math.floor(r() * (bw - 6));
        const ah = 6 + Math.floor(r() * 8);
        px(ax, top - ah, 1, ah, NEAR);
        px(ax - 3, top - ah + 2, 7, 1, NEAR);
        px(ax - 2, top - ah + 5, 5, 1, NEAR);
      }

      for (let wy = top + 4; wy < ground - 3; wy += 6)
        for (let wx = x + 3; wx < x + bw - 4; wx += 6) {
          const v = r();
          if (v > 0.86) {
            const warm = r() > 0.5;
            const c = warm ? WINDOW_WARM : WINDOW_ON;
            px(wx, wy, 3, 3, c);
            if (r() > 0.75) blinkers.push({ x: wx, y: wy, w: 3, h: 3, on: c, off: NEAR, lit: true });
          }
        }
      x += bw;
    }

    // Parapeito onde os gatos sentam
    px(0, ground, w, ledgeH, LEDGE);
    px(0, ground, w, 1, LEDGE_TOP);
    for (let x = 0; x < w; x += 12) px(x, ground + 1, 1, ledgeH, NEAR);

    document.documentElement.style.setProperty("--ledge", `${ledgeH * scale}px`);
    document.documentElement.style.setProperty("--sky-px", `${scale}px`);
  }

  function twinkle(): void {
    if (!blinkers.length || document.hidden) return;
    const b = blinkers[Math.floor(Math.random() * blinkers.length)];
    b.lit = !b.lit;
    px(b.x, b.y, b.w, b.h, b.lit ? b.on : b.off);
  }

  draw();
  let resizeTimer = 0;
  addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(draw, 120);
  });
  if (!reduced) setInterval(twinkle, 900);

  return {
    setVisible(v: boolean) {
      canvas.style.display = v ? "block" : "none";
    },
  };
}
