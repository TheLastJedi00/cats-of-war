import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ANIM_FRAMES, ANIM_IDS, CHARACTERS } from "./characters";

/** Largura de um PNG, lida do cabeçalho IHDR. */
const pngWidth = (file: string) => readFileSync(file).readUInt32BE(16);

describe("spritesheets exportadas", () => {
  it("o salto tem 5 quadros, os outros 4", () => {
    expect(ANIM_FRAMES.jump_right).toBe(5);
    expect(ANIM_FRAMES.jump_left).toBe(5);
    expect(ANIM_FRAMES.stand).toBe(4);
  });

  it.each(CHARACTERS.map((c) => c.id))("%s tem uma spritesheet de 32 px por quadro para cada animação", (id) => {
    for (const anim of ANIM_IDS) {
      const file = join(process.cwd(), "public/assets/sprites", `${id}_${anim}.png`);
      expect(pngWidth(file), `${id}_${anim}`).toBe(ANIM_FRAMES[anim] * 32);
    }
  });
});
