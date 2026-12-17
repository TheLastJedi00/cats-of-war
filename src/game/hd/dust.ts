import Phaser from "phaser";
import type { Point } from "../../data/house";
import { sunPoly } from "../houseEvents";
import { inPoly, TV_CONE_PX } from "../terrain";
import type { HouseMap } from "../HouseMap";

/** Partículas de poeira (spec 028): no máximo 60, flutuando dentro do raio de sol (dia) e do cone da TV ligada. */
export const MAX_DUST = 60;

function dotTexture(scene: Phaser.Scene): string {
  const key = "hd:dot";
  if (!scene.textures.exists(key)) {
    const t = scene.textures.createCanvas(key, 2, 2)!;
    const g = t.getContext();
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, 2, 2);
    t.refresh();
  }
  return key;
}

/** Ponto aleatório dentro de um dos polígonos (sorteio na caixa até cair dentro). */
function randomIn(polys: Point[][], out: Phaser.Types.Math.Vector2Like): void {
  const poly = polys[Math.floor(Math.random() * polys.length)];
  const xs = poly.map((p) => p.x);
  const ys = poly.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  for (let k = 0; k < 12; k++) {
    const x = x0 + Math.random() * (x1 - x0);
    const y = y0 + Math.random() * (y1 - y0);
    if (inPoly(poly, x, y)) {
      out.x = x;
      out.y = y;
      return;
    }
  }
  out.x = poly[0].x;
  out.y = poly[0].y;
}

export class Dust {
  private readonly emitter: Phaser.GameObjects.Particles.ParticleEmitter;
  private polys: Point[][] = [];

  constructor(
    scene: Phaser.Scene,
    private readonly map: HouseMap,
  ) {
    const night = map.night;
    this.emitter = scene.add.particles(0, 0, dotTexture(scene), {
      lifespan: { min: 4000, max: 9000 },
      speedX: { min: -3, max: 3 },
      speedY: { min: -7, max: -1 },
      scale: { min: 0.5, max: 1 },
      // Acende e apaga devagar ao longo da vida.
      alpha: { onEmit: () => 0, onUpdate: (_p: unknown, _k: string, t: number) => Math.sin(Math.PI * t) * 0.75 },
      tint: night ? 0xaad2ff : 0xffecbe,
      blendMode: Phaser.BlendModes.ADD,
      frequency: 140,
      maxAliveParticles: MAX_DUST,
      emitZone: { type: "random", source: { getRandomPoint: (p: Phaser.Types.Math.Vector2Like) => randomIn(this.polys, p) } } as unknown as Phaser.Types.GameObjects.Particles.EmitZoneData,
    });
    // Emissiva: brilha por conta própria (HD_UNLIT, em HdLighting).
    this.emitter.setDepth(9040).setData("hdUnlit", true);
  }

  update(on: boolean): void {
    const m = this.map;
    this.polys = [];
    if (m.sunOn) this.polys.push(sunPoly(m.eventTime()));
    if (m.tvOn) this.polys.push(TV_CONE_PX as Point[]);
    const emit = on && this.polys.length > 0;
    if (emit !== this.emitter.emitting) {
      if (emit) this.emitter.start();
      else this.emitter.stop();
    }
    this.emitter.setVisible(on);
  }

  destroy(): void {
    this.emitter.destroy();
  }
}
