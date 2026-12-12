import { animFps, getCharacter, type AnimId } from "../data/characters";

export const FRAME = 32;
export const spriteUrl = (id: string, anim: AnimId) => `/assets/sprites/${id}_${anim}.png`;

const cache = new Map<string, Promise<HTMLImageElement>>();
function load(url: string): Promise<HTMLImageElement> {
  let p = cache.get(url);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Sprite não encontrado: ${url}`));
      img.src = url;
    });
    cache.set(url, p);
  }
  return p;
}

export interface SpriteAnimator {
  el: HTMLCanvasElement;
  play(anim: AnimId): void;
  setCharacter(id: string, anim?: AnimId): void;
  destroy(): void;
}

/**
 * Sprite animado em canvas para as telas DOM. O FPS segue o ritmo da classe
 * (spec 001). Com movimento reduzido, mostra só o primeiro frame.
 */
export function SpriteAnimator(id: string, anim: AnimId, scale = 3): SpriteAnimator {
  const el = document.createElement("canvas");
  el.width = FRAME;
  el.height = FRAME;
  el.className = "sprite";
  el.style.width = `${FRAME * scale}px`;
  el.style.height = `${FRAME * scale}px`;
  el.setAttribute("aria-hidden", "true");
  const ctx = el.getContext("2d")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let charId = id;
  let current = anim;
  let img: HTMLImageElement | null = null;
  let frame = 0;
  let last = 0;
  let raf = 0;
  let token = 0;

  function draw(): void {
    if (!img) return;
    ctx.clearRect(0, 0, FRAME, FRAME);
    ctx.drawImage(img, frame * FRAME, 0, FRAME, FRAME, 0, 0, FRAME, FRAME);
  }

  function tick(t: number): void {
    raf = requestAnimationFrame(tick);
    if (!img || reduced) return;
    const interval = 1000 / animFps(getCharacter(charId).class, current);
    if (t - last >= interval) {
      last = t;
      frame = (frame + 1) % Math.max(1, img.width / FRAME);
      draw();
    }
  }

  async function load_(): Promise<void> {
    const my = ++token;
    const next = await load(spriteUrl(charId, current));
    if (my !== token) return;
    img = next;
    frame = 0;
    draw();
  }

  void load_();
  raf = requestAnimationFrame(tick);

  return {
    el,
    play(a) {
      if (a === current) return;
      current = a;
      void load_();
    },
    setCharacter(newId, a = current) {
      charId = newId;
      current = a;
      void load_();
    },
    destroy() {
      cancelAnimationFrame(raf);
      token++;
    },
  };
}
