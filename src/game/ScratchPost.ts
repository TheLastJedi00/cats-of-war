import Phaser from "phaser";
import { CLASSES, type Character } from "../data/characters";
import { fighterStats } from "../combat/formulas";
import { makeLabel, puff } from "./scene";
import { Bleed, TARGET_STATUSES, type Target, type TargetStatus } from "./targets";

export type PostStatus = TargetStatus;
export const POST_STATUSES = TARGET_STATUSES;
/** Derrubado, volta em 1,5 s. */
export const RESPAWN_S = 1.5;
const W = 20;
const H = 40;

/** Desenha o arranhador: base de tábua, poste de sisal, plataforma com fita na cor da classe. */
export function drawPost(ctx: CanvasRenderingContext2D, ribbon: string): void {
  const r = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  r(1, 35, 18, 5, "#5e3b22");
  r(1, 35, 18, 1, "#b07a4c");
  r(6, 8, 8, 27, "#c9a46a");
  for (let y = 9; y < 35; y += 3) r(6, y, 8, 1, "#9c7a44");
  r(6, 8, 1, 27, "#e2c48d");
  r(2, 3, 16, 5, "#5e3b22");
  r(2, 3, 16, 1, "#b07a4c");
  r(4, 8, 12, 2, ribbon);
  r(9, 10, 2, 6, ribbon);
}

/** Ícones de estado 7x7, lado a lado: atordoado, provocado, cego, revelado, sangrando, lento. */
export function drawStatusIcons(ctx: CanvasRenderingContext2D): void {
  const p = (f: number, x: number, y: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(f * 7 + x, y, 1, 1);
  };
  // atordoado: duas estrelinhas
  for (const [x, y] of [[1, 1], [0, 2], [1, 2], [2, 2], [1, 3], [5, 3], [4, 4], [5, 4], [6, 4], [5, 5]]) p(0, x, y, "#ffd166");
  // provocado: exclamação vermelha
  for (const y of [0, 1, 2, 3, 4]) p(1, 3, y, "#ff5d73");
  p(1, 3, 6, "#ff5d73");
  // cego: olho fechado
  for (const [x, y] of [[0, 3], [1, 4], [2, 4], [3, 4], [4, 4], [5, 4], [6, 3], [1, 5], [3, 6], [5, 5]]) p(2, x, y, "#c9c3e6");
  // revelado: olho aberto
  for (const [x, y] of [[1, 2], [2, 1], [3, 1], [4, 1], [5, 2], [0, 3], [6, 3], [1, 4], [5, 4], [2, 5], [3, 5], [4, 5]]) p(3, x, y, "#7fd8ff");
  p(3, 3, 3, "#7fd8ff");
  // sangrando: gota
  for (const [x, y] of [[3, 0], [3, 1], [2, 2], [3, 2], [4, 2], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [1, 4], [2, 4], [3, 4], [4, 4], [5, 4], [2, 5], [3, 5], [4, 5]])
    p(4, x, y, "#f26368");
  // lento (spec 027): caracol verde
  for (const [x, y] of [[2, 1], [3, 1], [4, 1], [1, 2], [5, 2], [1, 3], [3, 3], [5, 3], [1, 4], [4, 4], [5, 4], [0, 5], [1, 5], [2, 5], [3, 5], [4, 5], [5, 5], [6, 5]])
    p(5, x, y, "#9be36b");
}

/** Arranhador do campo de treino, com o HP e a Pelagem de um gato. Não ataca. */
export class ScratchPost implements Target {
  readonly id: string;
  readonly top = H + 4;
  readonly defeatText: string;
  readonly name: string;
  readonly max: number;
  readonly reduction: number;
  hp: number;
  x: number;
  y: number;
  readonly home: { x: number; y: number };
  private readonly until = new Map<PostStatus, number>();
  private readonly bleed = new Bleed();
  private deadAt = 0;
  private shake = 0;
  /** Imagens residuais acertam no máximo a cada 0,5 s. */
  ghostHitAt = 0;
  private readonly image: Phaser.GameObjects.Image;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly icons: Phaser.GameObjects.Image[];

  constructor(
    private readonly scene: Phaser.Scene,
    char: Character,
    x: number,
    y: number,
  ) {
    const st = fighterStats(char.stats);
    this.id = char.id;
    this.name = char.name;
    this.defeatText = `<b>${char.name}</b> derrubado. Volta em 1,5 s.`;
    this.max = st.hp;
    this.hp = st.hp;
    this.reduction = st.reduction;
    this.x = x;
    this.y = y;
    this.home = { x, y };
    const key = `post-${char.id}`;
    if (!scene.textures.exists(key)) {
      const t = scene.textures.createCanvas(key, W, H)!;
      drawPost(t.getContext(), CLASSES[char.class].color);
      t.refresh();
    }
    this.image = scene.add.image(x, y, key).setOrigin(0.5, 1);
    this.bar = scene.add.graphics();
    this.label = makeLabel(scene, char.name, CLASSES[char.class].color).setFontSize(12);
    this.icons = POST_STATUSES.map((_, i) => scene.add.image(0, 0, "status", i).setVisible(false));
    this.render(0);
  }

  get alive(): boolean {
    return this.hp > 0;
  }

  has(s: PostStatus, now: number): boolean {
    return (this.until.get(s) ?? 0) > now;
  }

  flag(s: PostStatus, secs: number, now: number): void {
    this.until.set(s, Math.max(this.until.get(s) ?? 0, now + secs));
  }

  startBleed(now: number): void {
    this.bleed.start(now);
    this.flag("bleed", 2, now);
  }

  /** Aplica dano; devolve true se derrubou. */
  damage(amount: number, now: number): boolean {
    if (!this.alive) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.shake = 0.15;
    if (this.hp > 0) return false;
    this.deadAt = now;
    this.until.clear();
    this.bleed.clear();
    return true;
  }

  push(dx: number, dy: number, px: number): void {
    const k = Math.hypot(dx, dy) || 1;
    this.x += (dx / k) * px;
    this.y += (dy / k) * px;
  }

  /** Volta ao lugar, sangra e reaparece. Devolve o dano de sangramento deste quadro (0 se nenhum). */
  update(now: number, dt: number): number {
    let bleedTick = 0;
    if (!this.alive && now - this.deadAt >= RESPAWN_S) {
      this.hp = this.max;
      this.x = this.home.x;
      this.y = this.home.y;
      puff(this.scene, this.x, this.y - 12);
    }
    const k = Math.min(1, dt * 1.5);
    this.x += (this.home.x - this.x) * k;
    this.y += (this.home.y - this.y) * k;
    this.shake = Math.max(0, this.shake - dt);
    if (this.alive) bleedTick = this.bleed.tick(now);
    this.render(now);
    return bleedTick;
  }

  private render(now: number): void {
    const sx = this.shake > 0 ? Math.round(Math.sin(now * 90) * 2) : 0;
    const x = Math.round(this.x) + sx;
    const y = Math.round(this.y);
    this.image
      .setPosition(x, y)
      .setDepth(y)
      .setAlpha(this.alive ? 1 : 0.25)
      .setAngle(this.alive ? 0 : 80);
    this.label.setPosition(x, y - H - 7);

    this.bar.clear().setDepth(10000);
    const bw = 26;
    const bx = x - bw / 2;
    const by = y - H - 5;
    this.bar.fillStyle(0x0b0a14, 0.9).fillRect(bx - 1, by - 1, bw + 2, 5);
    this.bar.fillStyle(0x3a3458).fillRect(bx, by, bw, 3);
    const p = this.hp / this.max;
    this.bar.fillStyle(p > 0.5 ? 0x5fd38d : p > 0.25 ? 0xffd166 : 0xf26368).fillRect(bx, by, Math.round(bw * p), 3);

    const active = POST_STATUSES.map((s, i) => [s, i] as const).filter(([s]) => this.has(s, now));
    this.icons.forEach((icon) => icon.setVisible(false));
    active.forEach(([, i], n) => {
      this.icons[i]
        .setVisible(true)
        .setPosition(x - ((active.length - 1) * 8) / 2 + n * 8, by - 14)
        .setDepth(10001);
    });
  }
}
