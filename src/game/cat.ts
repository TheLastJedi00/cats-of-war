import type Phaser from "phaser";
import type { AnimId } from "../data/characters";

/** Chave da animação de um gato (criada na cena). */
export const animKey = (id: string, anim: AnimId) => `${id}:${anim}`;
/** Chave da spritesheet de uma animação. */
export const sheetKey = (id: string, anim: AnimId) => `sheet:${id}:${anim}`;

/** Corpo físico pequeno, só nas patas, para o gato passar rente aos objetos. */
export function setupCatBody(sprite: Phaser.Physics.Arcade.Sprite): void {
  const body = sprite.body as Phaser.Physics.Arcade.Body;
  body.setSize(16, 8);
  body.setOffset(8, 23);
  body.setCollideWorldBounds(true);
}
