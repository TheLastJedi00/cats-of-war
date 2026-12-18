import Phaser from "phaser";
import { normalMap, ROOM_NORMALS, SPRITE_NORMALS, type NormalOptions } from "./normals";

/** Texturas que mudam todo quadro (porta, sujeira) ou que não são do mundo: ficam com a normal plana. */
const SKIP = new Set(["house:door", "house:dirt", "status", "shadow", "puff", "__DEFAULT", "__MISSING", "__WHITE", "__NORMAL"]);
/** As pilhas e as paredes do falso 3D (spec 029) já nascem com normal map próprio. */
const skip = (key: string) => SKIP.has(key) || key.startsWith("__") || key.startsWith("hd:") || key.startsWith("house:stack:") || key.startsWith("house:wall") || key.endsWith(":eyes");

/** Normal map de uma textura (spec 028), lido da imagem dela e ligado com `setDataSource`. */
export function applyNormalMap(tex: Phaser.Textures.Texture, o: NormalOptions): boolean {
  const img = tex.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const w = img.width;
  const h = img.height;
  if (!w || !h) return false;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return false;
  ctx.drawImage(img, 0, 0);
  const data = normalMap(ctx.getImageData(0, 0, w, h).data, w, h, o);
  ctx.putImageData(new ImageData(new Uint8ClampedArray(data), w, h), 0, 0);
  tex.setDataSource(c);
  return true;
}

/**
 * Gera o relevo de toda textura do mundo, uma vez cada (as texturas são do jogo, não da cena).
 * As que nascem depois (itens, móveis tombados, filhotes) entram no quadro seguinte: dá tempo
 * de o canvas ser desenhado.
 */
export class NormalQueue {
  private static readonly done = new WeakSet<Phaser.Textures.Texture>();
  private pending = true;
  private readonly onAdd = () => (this.pending = true);

  constructor(private readonly scene: Phaser.Scene) {
    scene.textures.on(Phaser.Textures.Events.ADD, this.onAdd);
  }

  /** Processa o que faltar; no máximo `budget` texturas por quadro, para não engasgar. */
  run(budget = 24): void {
    if (!this.pending) return;
    const tm = this.scene.textures;
    let left = budget;
    for (const key of tm.getTextureKeys()) {
      if (skip(key)) continue;
      const tex = tm.get(key);
      if (NormalQueue.done.has(tex)) continue;
      if (left-- <= 0) return;
      NormalQueue.done.add(tex);
      applyNormalMap(tex, key === "house:room" ? ROOM_NORMALS : SPRITE_NORMALS);
    }
    this.pending = false;
  }

  destroy(): void {
    this.scene.textures.off(Phaser.Textures.Events.ADD, this.onAdd);
  }
}
