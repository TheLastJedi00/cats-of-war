import type Phaser from "phaser";

/** Corpo físico pequeno, só nas patas, para o gato passar rente aos objetos. */
export function setupCatBody(sprite: Phaser.Physics.Arcade.Sprite): void {
  const body = sprite.body as Phaser.Physics.Arcade.Body;
  body.setSize(16, 8);
  body.setOffset(8, 23);
  body.setCollideWorldBounds(true);
}
