// Preview da spec 015: os três especiais com 10 s, lado a lado com como eram.
// Usa o motor de som do jogo (src/audio) e as partituras novas de preview-sounds.ts.
import { sfx, unlockAudio, type SfxVoice } from "../../src/audio/sfx";
import { playSfx, soundDuration, type SoundId } from "../../src/audio/sounds";
import { PROPOSED } from "./preview-sounds";

declare global {
  interface Window {
    SPRITES: Record<string, string>;
  }
}

const W = 260;
const H = 120;
const SCALE = 2;
const FLOOR = 100;

type Mode = "antes" | "depois";

interface Spec {
  id: "muralha" | "tempestade" | "tres";
  title: string;
  cat: string;
  open: SoundId;
  loop?: string;
  end?: string;
  before: number;
  after: number;
  notes: { antes: string; depois: string };
}

const SPECS: Spec[] = [
  {
    id: "muralha",
    title: "Muralha de Pelos",
    cat: "Chico",
    open: "atk_muralha_de_pelos",
    loop: "atk_muralha_de_pelos_loop",
    end: "atk_muralha_de_pelos_fim",
    before: 4,
    after: 10,
    notes: {
      antes: "4 s piscando dourado: imune a empurrão e devolve 30% do dano. Som só na abertura.",
      depois: "10 s. Abertura, zumbido grave baixinho enquanto dura e um som de fim quando o pelo assenta.",
    },
  },
  {
    id: "tempestade",
    title: "Tempestade de Pelos",
    cat: "Nezuko",
    open: "atk_tempestade_de_pelos",
    loop: "atk_tempestade_de_pelos_loop",
    end: "atk_tempestade_de_pelos_fim",
    before: 3,
    after: 10,
    notes: {
      antes: "Nuvem por 3 s: cega e dá 20 de dano por segundo (60 no total).",
      depois: "Nuvem por 10 s: cega o tempo todo e dá 6 por segundo (os mesmos 60). Abertura, redemoinho em loop e fim.",
    },
  },
  {
    id: "tres",
    title: "Três da Manhã",
    cat: "Neskau",
    open: "atk_tres_da_manha",
    loop: "atk_tres_da_manha_loop",
    end: "atk_tres_da_manha_fim",
    before: 5,
    after: 10,
    notes: {
      antes: "5 s hiperativa: mais rápida, rastro laranja e recargas 50% mais rápidas.",
      depois: "10 s. Abertura, um arpejo de Dó correndo baixinho com patinhas enquanto dura e um fim com bocejo quando ela cansa.",
    },
  },
];

// ---------- Sprites ----------
const images: Record<string, HTMLImageElement> = {};
function img(name: string): HTMLImageElement {
  if (!images[name]) {
    const i = new Image();
    i.src = window.SPRITES[name];
    images[name] = i;
  }
  return images[name];
}

const tintCache = new Map<string, HTMLCanvasElement>();
/** Quadro tingido (como o setTint do Phaser: multiplica a cor). */
function tinted(name: string, frame: number, color: string): HTMLCanvasElement | null {
  const key = `${name}:${frame}:${color}`;
  const hit = tintCache.get(key);
  if (hit) return hit;
  const src = img(name);
  if (!src.complete || !src.naturalWidth) return null;
  const c = document.createElement("canvas");
  c.width = 32;
  c.height = 32;
  const g = c.getContext("2d")!;
  g.drawImage(src, frame * 32, 0, 32, 32, 0, 0, 32, 32);
  g.globalCompositeOperation = "multiply";
  g.fillStyle = color;
  g.fillRect(0, 0, 32, 32);
  g.globalCompositeOperation = "destination-in";
  g.drawImage(src, frame * 32, 0, 32, 32, 0, 0, 32, 32);
  tintCache.set(key, c);
  return c;
}

function frames(name: string): number {
  const i = img(name);
  return i.naturalWidth ? Math.max(1, Math.round(i.naturalWidth / 32)) : 1;
}

/** Desenha um quadro com os pés em (x, y). */
function sprite(g: CanvasRenderingContext2D, name: string, frame: number, x: number, y: number, opts: { tint?: string; alpha?: number } = {}): void {
  const f = frame % frames(name);
  g.save();
  g.globalAlpha = opts.alpha ?? 1;
  const src = opts.tint ? tinted(name, f, opts.tint) : img(name);
  if (src && (!(src instanceof HTMLImageElement) || src.complete)) {
    if (src instanceof HTMLCanvasElement) g.drawImage(src, Math.round(x - 16), Math.round(y - 30));
    else g.drawImage(src, f * 32, 0, 32, 32, Math.round(x - 16), Math.round(y - 30), 32, 32);
  }
  g.restore();
}

// ---------- Números subindo ----------
interface Float {
  x: number;
  y: number;
  text: string;
  color: string;
  t0: number;
}

function drawFloats(g: CanvasRenderingContext2D, list: Float[], now: number): Float[] {
  const alive = list.filter((f) => now - f.t0 < 0.8);
  for (const f of alive) {
    const k = (now - f.t0) / 0.8;
    g.globalAlpha = 1 - Math.floor(k * 4) / 4;
    g.font = "bold 9px monospace";
    g.textAlign = "center";
    g.fillStyle = "#2a2540";
    g.fillText(f.text, f.x + 1, f.y - k * 16 + 1);
    g.fillStyle = f.color;
    g.fillText(f.text, f.x, f.y - k * 16);
  }
  g.globalAlpha = 1;
  return alive;
}

// ---------- Cartão de cada especial ----------
class Card {
  mode: Mode = "depois";
  start: number | null = null;
  voices: SfxVoice[] = [];
  timers: number[] = [];
  floats: Float[] = [];
  lastTick = -1;
  ghosts: { x: number; frame: number; name: string; t0: number }[] = [];
  lastGhost = 0;
  runX = 40;
  runDir = 1;
  lastNow = 0;
  g: CanvasRenderingContext2D;
  bar: HTMLElement;
  time: HTMLElement;
  phase: HTMLElement;
  note: HTMLElement;
  buttons: Record<Mode, HTMLButtonElement>;

  constructor(readonly spec: Spec, root: HTMLElement) {
    const el = document.createElement("section");
    el.className = "card";
    el.innerHTML = `
      <header><h2>${spec.title}</h2><span class="cat">${spec.cat}</span><span class="dur">${spec.before} s → <b>${spec.after} s</b></span></header>
      <canvas width="${W * SCALE}" height="${H * SCALE}"></canvas>
      <div class="timeline"><div class="bar"></div><span class="time">0,0 s</span><span class="phase"></span></div>
      <div class="row">
        <button data-mode="depois" class="primary">▶ Como fica (${spec.after} s)</button>
        <button data-mode="antes">▶ Como era (${spec.before} s)</button>
        <button data-stop>■ Parar</button>
      </div>
      <div class="row sounds">
        <span>Só o som:</span>
        <button data-snd="open">Abertura</button>
        ${spec.loop ? `<button data-snd="loop">Zumbido (3 s)</button><button data-snd="end">Fim</button>` : `<em>sem zumbido nem fim</em>`}
      </div>
      <p class="note"></p>`;
    root.append(el);
    const canvas = el.querySelector("canvas")!;
    this.g = canvas.getContext("2d")!;
    this.g.imageSmoothingEnabled = false;
    this.bar = el.querySelector(".bar")!;
    this.time = el.querySelector(".time")!;
    this.phase = el.querySelector(".phase")!;
    this.note = el.querySelector(".note")!;
    this.buttons = {
      depois: el.querySelector('[data-mode="depois"]')!,
      antes: el.querySelector('[data-mode="antes"]')!,
    };
    this.buttons.depois.onclick = () => this.play("depois");
    this.buttons.antes.onclick = () => this.play("antes");
    el.querySelector<HTMLButtonElement>("[data-stop]")!.onclick = () => this.stop();
    el.querySelectorAll<HTMLButtonElement>("[data-snd]").forEach((b) => (b.onclick = () => this.soundOnly(b.dataset.snd as "open" | "loop" | "end")));
    this.note.textContent = spec.notes.depois;
  }

  get dur(): number {
    return this.mode === "antes" ? this.spec.before : this.spec.after;
  }

  play(mode: Mode): void {
    unlockAudio();
    this.stop();
    this.mode = mode;
    this.note.textContent = this.spec.notes[mode];
    this.start = performance.now() / 1000;
    this.lastTick = -1;
    this.floats = [];
    this.voices.push(...[playSfx(this.spec.open)].filter((v): v is SfxVoice => !!v));
    const s = this.spec;
    if (mode === "depois" && s.loop && s.end) {
      const openS = soundDuration(s.open);
      this.timers.push(
        window.setTimeout(() => {
          const v = sfx.play(s.loop!, PROPOSED[s.loop!]);
          if (v) this.voices.push(v);
        }, openS * 1000),
        window.setTimeout(() => {
          this.voices.forEach((v) => v.stop());
          this.voices = [];
          const v = sfx.play(s.end!, PROPOSED[s.end!]);
          if (v) this.voices.push(v);
        }, s.after * 1000),
      );
    }
  }

  stop(): void {
    this.timers.forEach((t) => clearTimeout(t));
    this.timers = [];
    this.voices.forEach((v) => v.stop());
    this.voices = [];
    this.start = null;
  }

  soundOnly(part: "open" | "loop" | "end"): void {
    unlockAudio();
    this.stop();
    const s = this.spec;
    if (part === "open") {
      const v = playSfx(s.open);
      if (v) this.voices.push(v);
    } else if (part === "end") {
      const v = sfx.play(s.end!, PROPOSED[s.end!]);
      if (v) this.voices.push(v);
    } else {
      const v = sfx.play(s.loop!, PROPOSED[s.loop!]);
      if (v) {
        this.voices.push(v);
        this.timers.push(window.setTimeout(() => this.stop(), 3000));
      }
    }
  }

  /** Segundos desde o início, ou null parado. A demo segue 1,5 s depois do fim. */
  elapsed(now: number): number | null {
    if (this.start === null) return null;
    const t = now - this.start;
    if (t > this.dur + 1.5) {
      this.start = null;
      return null;
    }
    return t;
  }

  draw(now: number): void {
    const g = this.g;
    const t = this.elapsed(now);
    const active = t !== null && t < this.dur;
    const dt = Math.min(0.05, now - (this.lastNow || now));
    this.lastNow = now;

    g.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    // Piso da sala: azulejos claros, como no jogo.
    g.fillStyle = "#e9e6f2";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#dcd8ea";
    for (let x = 0; x < W; x += 20) for (let y = 0; y < H; y += 20) if (((x + y) / 20) % 2) g.fillRect(x, y, 20, 20);

    if (this.spec.id === "muralha") this.drawMuralha(g, now, t, active);
    else if (this.spec.id === "tempestade") this.drawTempestade(g, now, t, active);
    else this.drawTres(g, now, t, active, dt);

    this.floats = drawFloats(g, this.floats, now);

    // Linha do tempo e fase do som.
    const k = t === null ? 0 : Math.min(1, t / this.dur);
    this.bar.style.width = `${k * 100}%`;
    this.bar.classList.toggle("is-on", active);
    this.time.textContent = t === null ? "parado" : `${Math.min(t, this.dur).toFixed(1).replace(".", ",")} s de ${this.dur} s`;
    const openS = soundDuration(this.spec.open);
    let phase = "";
    if (t !== null) {
      if (t < openS) phase = "som: abertura";
      else if (active) phase = this.mode === "depois" && this.spec.loop ? "som: zumbido" : "som: silêncio";
      else phase = this.mode === "depois" && this.spec.loop ? "som: fim" : "efeito acabou";
    }
    this.phase.textContent = phase;
  }

  /** Chico parado; uma barata morde a cada 1,2 s. Com a Muralha, pisca dourado e devolve 30%. */
  drawMuralha(g: CanvasRenderingContext2D, now: number, t: number | null, active: boolean): void {
    const cx = 110;
    const rx = 150;
    const bite = t !== null ? Math.floor(t / 1.2) : -1;
    const biting = t !== null && t % 1.2 < 0.25;
    if (bite !== this.lastTick && t !== null) {
      this.lastTick = bite;
      this.floats.push({ x: cx, y: FLOOR - 32, text: "-20", color: "#ef476f", t0: now });
      if (active) this.floats.push({ x: rx, y: FLOOR - 26, text: "-6", color: "#ffd166", t0: now });
    }
    const push = t !== null && !active && biting ? -4 : 0;
    const frame = Math.floor(now * 4);
    const flash = active && Math.floor(now * 8) % 2 === 0;
    sprite(g, "chico_stand", frame, cx + push, FLOOR, flash ? { tint: "#ffd166" } : {});
    sprite(g, biting ? "barata_bite_left" : "barata_idle_left", Math.floor(now * 10), rx, FLOOR);
    label(g, active ? "imune a empurrão · devolve 30%" : t !== null ? "sem Muralha: é empurrado" : "", W / 2, 14);
  }

  /** Nezuko lança a nuvem na barata: cega e fere em acertos de 1 s. */
  drawTempestade(g: CanvasRenderingContext2D, now: number, t: number | null, active: boolean): void {
    const x = 170;
    const y = 66;
    const r = 72;
    sprite(g, "nezuko_stand", Math.floor(now * 4), 40, FLOOR);
    const hits = this.mode === "antes" ? 3 : 10;
    const dmg = this.mode === "antes" ? 20 : 6;
    if (active && t !== null) {
      const tick = Math.floor(t);
      if (tick !== this.lastTick && tick < hits) {
        this.lastTick = tick;
        this.floats.push({ x, y: FLOOR - 28, text: `-${dmg}`, color: "#b98cff", t0: now });
      }
      // A nuvem redesenha 10 vezes por segundo, como no jogo.
      const ts = Math.floor(now * 10) / 10;
      g.fillStyle = "rgba(155,107,223,0.18)";
      g.beginPath();
      g.ellipse(x, y, r, r * 0.65, 0, 0, Math.PI * 2);
      g.fill();
      for (let i = 0; i < 70; i++) {
        const a = i * 2.39996 + ts * 0.6;
        const d = Math.sqrt((i + 0.5) / 70) * r;
        g.fillStyle = i % 3 ? "rgba(138,131,168,0.7)" : "rgba(116,64,208,0.7)";
        g.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d * 0.65), 2, 2);
      }
    }
    sprite(g, "barata_idle_left", Math.floor(now * (active ? 3 : 10)), x, FLOOR);
    if (active) label(g, "?", x, FLOOR - 36, "#7440d0");
    label(g, active ? `cega · ${dmg} por segundo · ${hits * dmg} no total` : "", W / 2, 14);
  }

  /** Neskau correndo de um lado para o outro; hiperativa, mais rápida e com rastro. */
  drawTres(g: CanvasRenderingContext2D, now: number, t: number | null, active: boolean, dt: number): void {
    const speed = active ? 150 : 90;
    this.runX += this.runDir * speed * dt;
    if (this.runX > W - 24) this.runDir = -1;
    if (this.runX < 24) this.runDir = 1;
    const name = this.runDir > 0 ? "neskau_run_right" : "neskau_run_left";
    const frame = Math.floor(now * (active ? 13 : 10));
    if (active && now - this.lastGhost > 0.06) {
      this.lastGhost = now;
      this.ghosts.push({ x: this.runX, frame, name, t0: now });
    }
    this.ghosts = this.ghosts.filter((gh) => now - gh.t0 < 0.4);
    for (const gh of this.ghosts) {
      const k = Math.floor(((now - gh.t0) / 0.4) * 4) / 4;
      sprite(g, gh.name, gh.frame, gh.x, FLOOR, { tint: "#f5a623", alpha: 0.55 * (1 - k) });
    }
    sprite(g, name, frame, this.runX, FLOOR);
    label(g, active ? "hiperativa · Embalo máximo · recargas 50% mais rápidas" : t !== null ? "acabou: volta ao normal" : "", W / 2, 14);
  }
}

function label(g: CanvasRenderingContext2D, text: string, x: number, y: number, color = "#2a2540"): void {
  if (!text) return;
  g.font = "bold 8px monospace";
  g.textAlign = "center";
  g.fillStyle = color;
  g.fillText(text, x, y);
}

const root = document.getElementById("cards")!;
const cards = SPECS.map((s) => new Card(s, root));
document.getElementById("stopall")!.onclick = () => cards.forEach((c) => c.stop());
const loop = () => {
  const now = performance.now() / 1000;
  for (const c of cards) c.draw(now);
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);
