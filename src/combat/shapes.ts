import type { Shape } from "../data/moves";

export interface Point {
  x: number;
  y: number;
}

/** Folga para o corpo do alvo (o golpe acerta a borda, não só o centro). */
export const HIT_PAD = 8;

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function inMelee(origin: Point, target: Point, range: number): boolean {
  return dist(origin, target) <= range + HIT_PAD;
}

export function inCircle(center: Point, target: Point, radius: number): boolean {
  return dist(center, target) <= radius + HIT_PAD;
}

/** Perto do segmento a→b, até metade da largura (mais a folga). */
export function inLine(a: Point, b: Point, width: number, target: Point): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? ((target.x - a.x) * dx + (target.y - a.y) * dy) / len2 : 0;
  if (t < 0 || t > 1) return false;
  const p = { x: a.x + dx * t, y: a.y + dy * t };
  return dist(p, target) <= width / 2 + HIT_PAD;
}

/** Cone à frente: alcance e abertura em graus. Encostado no gato sempre acerta. */
export function inCone(origin: Point, face: Point, range: number, angleDeg: number, target: Point): boolean {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const k = Math.hypot(dx, dy);
  if (k > range + HIT_PAD) return false;
  if (k < 10) return true;
  const fk = Math.hypot(face.x, face.y) || 1;
  const cos = (dx * face.x + dy * face.y) / (k * fk);
  return cos >= Math.cos(((angleDeg / 2) * Math.PI) / 180);
}

/** O alvo mais próximo no alcance que passa no filtro. */
export function nearestInRange<T extends Point>(origin: Point, targets: T[], range: number, ok: (t: T) => boolean = () => true): T | null {
  let best: T | null = null;
  let bd = Infinity;
  for (const t of targets) {
    if (!ok(t)) continue;
    const d = dist(origin, t);
    if (d <= range + HIT_PAD && d < bd) {
      best = t;
      bd = d;
    }
  }
  return best;
}

/** Ponto do outro lado do alvo, a `gap` px dele (Unhada na Sombra). */
export function behind(origin: Point, target: Point, gap: number): Point {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const k = Math.hypot(dx, dy) || 1;
  return { x: target.x + (dx / k) * gap, y: target.y + (dy / k) * gap };
}

export function pointAhead(origin: Point, face: Point, distance: number): Point {
  const k = Math.hypot(face.x, face.y) || 1;
  return { x: origin.x + (face.x / k) * distance, y: origin.y + (face.y / k) * distance };
}

/** No ar, só golpes com alvo acertam; área no chão, linha e cone passam por baixo. */
export function hitsAirborne(shape: Shape): boolean {
  return shape === "melee" || shape === "target_blink";
}
