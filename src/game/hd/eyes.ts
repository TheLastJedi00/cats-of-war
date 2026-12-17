/**
 * Olhos acesos à noite (spec 028): os pixels da cor do olho (`pal.e` do gerador da spec 001)
 * viram uma spritesheet à parte, desenhada sem luz por cima do gato, com glow no Alto.
 */
export const EYE_COLOR: Record<string, string> = {
  chico: "#8bd14a",
  nezuko: "#ffa630",
  neskau: "#47a8ff",
  cabral: "#f5b324",
  coraline: "#b6e04a",
};

/** RGBA só com os pixels opacos da cor `hex`; o resto, transparente. */
export function eyeMask(src: Uint8ClampedArray, hex: string): Uint8ClampedArray {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < src.length; i += 4)
    if (src[i + 3] > 0 && src[i] === r && src[i + 1] === g && src[i + 2] === b) {
      out[i] = r;
      out[i + 1] = g;
      out[i + 2] = b;
      out[i + 3] = 255;
    }
  return out;
}
