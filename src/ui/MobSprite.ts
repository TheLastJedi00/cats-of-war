import { MOB_ANIMS, mobSpriteUrl, type MobAnim, type MobSide } from "../data/mobs";
import { FRAME } from "./SpriteAnimator";

export interface MobSprite {
  el: HTMLCanvasElement;
  play(anim: MobAnim, side?: MobSide): void;
  /** Troca o mob desenhado (Dex: o palco é um só para a lista toda). */
  setMob(id: string): void;
  readonly anim: MobAnim;
  readonly side: MobSide;
  destroy(): void;
}

/** Sprite animado de um mob nas telas DOM (Dex). Com movimento reduzido, mostra só o primeiro quadro. */
export function MobSprite(mobId: string, anim: MobAnim, scale = 3, side: MobSide = "right"): MobSprite {
  const el = document.createElement("canvas");
  el.width = FRAME;
  el.height = FRAME;
  el.className = "sprite";
  el.style.width = `${FRAME * scale}px`;
  el.style.height = `${FRAME * scale}px`;
  el.setAttribute("aria-hidden", "true");
  const ctx = el.getContext("2d")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let id = mobId;
  let cur = anim;
  let curSide = side;
  let img: HTMLImageElement | null = null;
  let frame = 0;
  let last = 0;
  let raf = 0;
  let token = 0;

  const draw = () => {
    if (!img) return;
    ctx.clearRect(0, 0, FRAME, FRAME);
    ctx.drawImage(img, frame * FRAME, 0, FRAME, FRAME, 0, 0, FRAME, FRAME);
  };
  const load = () => {
    const my = ++token;
    const next = new Image();
    next.onload = () => {
      if (my !== token) return;
      img = next;
      frame = 0;
      draw();
    };
    next.src = mobSpriteUrl(id, cur, curSide);
  };
  const tick = (t: number) => {
    raf = requestAnimationFrame(tick);
    if (!img || reduced) return;
    if (t - last >= 1000 / MOB_ANIMS[cur].fps) {
      last = t;
      const n = MOB_ANIMS[cur].frames;
      // "Derrotada" para no último quadro mexendo as pernas: repete os 2 últimos.
      frame = cur === "dead" ? (frame + 1 < n ? frame + 1 : n - 2) : (frame + 1) % n;
      draw();
    }
  };
  load();
  raf = requestAnimationFrame(tick);

  return {
    el,
    get anim() {
      return cur;
    },
    get side() {
      return curSide;
    },
    play(a, s = curSide) {
      if (a === cur && s === curSide) return;
      cur = a;
      curSide = s;
      load();
    },
    setMob(next) {
      if (next === id) return;
      id = next;
      load();
    },
    destroy() {
      cancelAnimationFrame(raf);
      token++;
    },
  };
}
