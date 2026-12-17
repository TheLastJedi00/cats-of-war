/**
 * Normal maps gerados por código (spec 028): sem asset novo, a partir da própria textura.
 * Altura = alfa borrado × wA + luminância × wL; a normal sai do gradiente (diferença central).
 * Convenção do Phaser/OpenGL: R = direita, G = cima na tela, B = para a câmera.
 * Puro (sem Phaser e sem DOM): recebe e devolve RGBA.
 */
export interface NormalOptions {
  /** Raio do borrão do alfa (volume arredondado dos sprites). */
  blur: number;
  /** Peso do alfa borrado na altura. */
  wA: number;
  /** Peso da luminância na altura. */
  wL: number;
  /** Quanto o gradiente inclina a normal. */
  strength: number;
}

/** Sala (opaca): o relevo vem do desenho (rejunte, bordas dos móveis). */
export const ROOM_NORMALS: NormalOptions = { blur: 0, wA: 0, wL: 1, strength: 2.5 };
/** Sprites (gatos, baratas, móveis, itens): volume pelo contorno + um pouco do desenho. */
export const SPRITE_NORMALS: NormalOptions = { blur: 2, wA: 1, wL: 0.3, strength: 3 };

function boxBlur(a: Float32Array, w: number, h: number, r: number): void {
  if (r <= 0) return;
  const t = new Float32Array(a.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0;
      let n = 0;
      for (let k = -r; k <= r; k++) {
        const xx = x + k;
        if (xx >= 0 && xx < w) {
          s += a[y * w + xx];
          n++;
        }
      }
      t[y * w + x] = s / n;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0;
      let n = 0;
      for (let k = -r; k <= r; k++) {
        const yy = y + k;
        if (yy >= 0 && yy < h) {
          s += t[yy * w + x];
          n++;
        }
      }
      a[y * w + x] = s / n;
    }
}

export function normalMap(src: Uint8ClampedArray, w: number, h: number, o: NormalOptions = SPRITE_NORMALS): Uint8ClampedArray {
  const n = w * h;
  const height = new Float32Array(n);
  if (o.wA) {
    for (let i = 0; i < n; i++) height[i] = src[i * 4 + 3] / 255;
    boxBlur(height, w, h, o.blur);
    for (let i = 0; i < n; i++) height[i] *= o.wA;
  }
  if (o.wL)
    for (let i = 0; i < n; i++) {
      const lum = (0.3 * src[i * 4] + 0.59 * src[i * 4 + 1] + 0.11 * src[i * 4 + 2]) / 255;
      height[i] += o.wL * lum * (src[i * 4 + 3] / 255);
    }

  const out = new Uint8ClampedArray(n * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      out[i * 4 + 3] = 255;
      if (!src[i * 4 + 3]) {
        out[i * 4] = 128;
        out[i * 4 + 1] = 128;
        out[i * 4 + 2] = 255;
        continue;
      }
      // Normal = (-dH/dx, -dH/dy, 1); na imagem o y cresce para baixo, no normal map o verde é "cima".
      const nx = (height[y * w + Math.max(0, x - 1)] - height[y * w + Math.min(w - 1, x + 1)]) * o.strength;
      const nyDown = (height[Math.max(0, y - 1) * w + x] - height[Math.min(h - 1, y + 1) * w + x]) * o.strength;
      const len = Math.hypot(nx, nyDown, 1);
      out[i * 4] = Math.round((nx / len) * 127.5 + 127.5);
      out[i * 4 + 1] = Math.round((-nyDown / len) * 127.5 + 127.5);
      out[i * 4 + 2] = Math.round((1 / len) * 127.5 + 127.5);
    }
  return out;
}
