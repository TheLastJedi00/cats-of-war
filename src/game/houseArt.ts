import code from "../../scripts/sprites/house.js?raw";
import { HOUSE, type Furniture } from "../data/house";

/** Um canvas desenhado e onde ele vai em relação ao ponto de origem. */
export interface Sprite {
  c: HTMLCanvasElement;
  ox?: number;
  oy: number;
}

export interface FurnitureSprite extends Sprite {
  /** Rack: a TV é um sprite à parte (desenhada na frente de quem está em cima do rack). */
  tv?: { c: HTMLCanvasElement; x: number; y: number; sortY: number };
}

type ItemDraw = (ctx: CanvasRenderingContext2D, x: number, y: number, down: boolean, dirOrRot?: number) => void;

/** O que o gerador (scripts/sprites/house.js) entrega. */
export interface HouseArt {
  drawRoom(ctx: CanvasRenderingContext2D): void;
  drawDoor(ctx: CanvasRenderingContext2D, a: number, leaf?: boolean): void;
  drawSideWall(side: "left" | "right", h?: number): HTMLCanvasElement;
  furnitureSprite(f: Furniture, back?: "n" | "s" | null): FurnitureSprite;
  chairTippedSprite(dir: number): Sprite & { ox: number };
  plantFallenSprite(dir: number): { c: HTMLCanvasElement; bx: number; by: number };
  tvFallenSprite(rect: number[]): Sprite;
  ITEM_DRAW: Record<"copo" | "controle" | "chinelo", ItemDraw>;
  paintDirt(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, seed: number): void;
  paintShards(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, colors: string[], seed: number): void;
  paintPaw(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void;
  GLASS: string[];
  CLAY: string[];
  SH: number;
}

const EXPORTS = "drawRoom, drawDoor, drawSideWall, furnitureSprite, chairTippedSprite, plantFallenSprite, tvFallenSprite, ITEM_DRAW, paintDirt, paintShards, paintPaw, GLASS, CLAY, SH";

let art: HouseArt | null = null;

/** Roda o gerador da sala (uma vez) com os dados do house.json. */
export function houseArt(): HouseArt {
  art ??= new Function("HOUSE", `${code}\nreturn { ${EXPORTS} };`)(HOUSE) as HouseArt;
  return art;
}
