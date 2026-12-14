import type { Keys } from "./movement";

/**
 * Joystick virtual (spec 014), sem DOM: da base (onde o polegar encostou) e do dedo, sai a
 * posição do pino e as 8 direções no mesmo formato das teclas, para o `velocityFor`.
 * A velocidade continua sendo a da Agilidade: o joystick só escolhe a direção.
 */

/** Raio do joystick: até onde o pino vai, px. */
export const JOY_RADIUS = 56;
/** Zona morta, em fração do raio: abaixo disso o gato fica parado. */
export const DEAD_ZONE = 0.12;

export const NO_KEYS: Readonly<Keys> = Object.freeze({ up: false, down: false, left: false, right: false });

/** Setores de 45°, a partir da direita, girando para cima. */
const SECTORS: Keys[] = [
  { up: false, down: false, left: false, right: true },
  { up: true, down: false, left: false, right: true },
  { up: true, down: false, left: false, right: false },
  { up: true, down: false, left: true, right: false },
  { up: false, down: false, left: true, right: false },
  { up: false, down: true, left: true, right: false },
  { up: false, down: true, left: false, right: false },
  { up: false, down: true, left: false, right: true },
];

export interface Point {
  x: number;
  y: number;
}

export interface StickState {
  /** Deslocamento do pino a partir da base, limitado ao raio, px. */
  knob: Point;
  /** Deslocamento de -1 a 1 em cada eixo (y para baixo, como a tela). */
  vector: Point;
  keys: Keys;
}

export function readStick(base: Point, finger: Point, radius = JOY_RADIUS, deadZone = DEAD_ZONE): StickState {
  const dx = finger.x - base.x;
  const dy = finger.y - base.y;
  const dist = Math.hypot(dx, dy);
  // Além do raio, o pino para na borda (na direção do dedo).
  const knob = dist > radius ? { x: (dx / dist) * radius + 0, y: (dy / dist) * radius + 0 } : { x: dx + 0, y: dy + 0 };
  const vector = { x: knob.x / radius + 0, y: knob.y / radius + 0 };
  if (dist < radius * deadZone) return { knob, vector, keys: { ...NO_KEYS } };
  const angle = Math.atan2(-dy, dx);
  const sector = (Math.round(angle / (Math.PI / 4)) + 8) % 8;
  return { knob, vector, keys: { ...SECTORS[sector] } };
}

/** Teclado e joystick juntos: cada direção vale se qualquer um dos dois pedir. */
export function mergeKeys(a: Keys, b: Keys): Keys {
  return { up: a.up || b.up, down: a.down || b.down, left: a.left || b.left, right: a.right || b.right };
}

/** Direção atual do joystick na tela, lida pelas cenas a cada quadro. */
export const stick: { keys: Keys } = { keys: { ...NO_KEYS } };
