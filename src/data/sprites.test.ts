import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ANIM_FRAMES, ANIM_IDS, CHARACTERS } from "./characters";
import { MOB_ANIM_IDS, MOB_ANIMS, MOBS } from "./mobs";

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

describe("filhote e itens da Coraline (spec 027)", () => {
  it("filhote frajola: 16 px por quadro, 4 andando + 2 de patada", () => {
    expect(pngWidth(join(process.cwd(), "public/assets/sprites/kitten_frajola.png"))).toBe(6 * 16);
  });

  it("caças (lagartixa, mariposa, ratinho) e petisco em 16 px", () => {
    expect(pngWidth(join(process.cwd(), "public/assets/sprites/item_caca.png"))).toBe(3 * 16);
    expect(pngWidth(join(process.cwd(), "public/assets/sprites/item_petisco.png"))).toBe(16);
  });
});

describe("spritesheets dos mobs", () => {
  it.each(MOBS.map((m) => m.id))("%s tem as 7 animações, para os dois lados", (id) => {
    for (const anim of MOB_ANIM_IDS)
      for (const side of ["right", "left"]) {
        const file = join(process.cwd(), "public/assets/sprites", `${id}_${anim}_${side}.png`);
        expect(pngWidth(file), `${id}_${anim}_${side}`).toBe(MOB_ANIMS[anim].frames * 32);
      }
  });
});
