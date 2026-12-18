import type { Mob } from "../data/mobs";
import type { MobAI } from "./mobAI";
import { MothAI } from "./moth";
import { RoachAI, type RoachOptions } from "./roach";
import type { Point } from "./shapes";

/** IA certa para cada mob (spec 030): voadores usam a da mariposa; o resto, a da barata. */
export function createMobAI(mob: Mob, home: Point, rng: () => number = Math.random, entry: Point = home, opts: RoachOptions = {}): MobAI {
  return mob.id === "mariposa" ? new MothAI(mob, home, rng, entry, opts) : new RoachAI(mob, home, rng, entry, opts);
}
