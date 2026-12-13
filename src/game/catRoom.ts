import { playSfx } from "../audio/sounds";
import { furniture, HAZARDS, ITEM_KINDS, pxRect, distRect, type Point } from "../data/house";
import { floatText } from "./effects";
import { doorPush, inSun, SUN } from "./houseEvents";
import type { HouseMap } from "./HouseMap";
import type { PlayerCat } from "./PlayerCat";
import type { FollowCamera } from "./scene";
import { hideState, type HideState } from "./terrain";

/** Empurrão da porta, s. */
const DOOR_PUSH_S = 0.15;
const TOCA = furniture("toca").mechanic as unknown as { healPctPerS: number; zoomStep: number };
const RACK_FALLEN = pxRect(furniture("rack").tip!.fallen!);

export interface CatRoomState extends HideState {
  /** Parado no sol por tempo bastante. */
  basking: boolean;
  wet: boolean;
  /** Em cima da toca: a câmera se afasta. */
  mirante: boolean;
}

/** O que a sala fez com o gato neste quadro (o Treino aplica; o Lobby ignora). */
export type CatRoomEvent = { type: "heal"; pct: number } | { type: "hurt"; amount: number; stunMs?: number; why: string };

/**
 * O gato do jogador dentro da sala: porta que empurra, esconderijos, luz, sol, mirante,
 * poça que escorrega, pegadas, cacos e faíscas. Comum ao Lobby e ao Treino.
 */
export class CatRoom {
  /** Revelado (atacou ou tomou dano) até este tempo. */
  revealUntil = 0;
  /** Chamado ao entrar numa poça e escorregar (para sincronizar o som na partida). */
  onSlip?: () => void;
  private knock: { vx: number; vy: number; until: number } | null = null;
  private doorCycle = -1;
  private vel = { x: 0, y: 0 };
  private inPuddle = false;
  private wetUntil = 0;
  private pawDirt = 0;
  private pawWet = 0;
  private printDist = 0;
  private printSide = 1;
  private still = 0;
  private zapReadyAt = 0;
  private hurtSaid = 0;
  private last: Point;
  state: CatRoomState;

  constructor(
    private readonly map: HouseMap,
    private readonly cat: PlayerCat,
    private readonly cam: FollowCamera,
  ) {
    this.last = { x: cat.x, y: cat.y };
    this.state = { hidden: false, cover: "", shade: false, lit: false, toca: false, plant: false, basking: false, wet: false, mirante: false };
  }

  reveal(now: number, secs = 1): void {
    this.revealUntil = Math.max(this.revealUntil, now + secs);
  }

  /** Multiplicador de velocidade (Molhado). */
  speedMul(now: number): number {
    return now < this.wetUntil ? ITEM_KINDS.copo.wetSpeed : 1;
  }

  /**
   * Velocidade deste quadro a partir da pedida: empurrão da porta, e na poça escorrega
   * (aderência baixa). Devolve null se não há mudança.
   */
  velocity(vx: number, vy: number, dt: number, now: number): { vx: number; vy: number } {
    const c = this.cat;
    const d = this.map.door();
    if (d.phase === "warn") this.doorCycle = -1;
    if (d.phase === "sweep" && this.doorCycle !== 1 && c.level === 0 && c.grounded) {
      const p = doorPush(d, c.x, c.y);
      if (p) {
        this.doorCycle = 1;
        this.knock = { vx: p.x / DOOR_PUSH_S, vy: p.y / DOOR_PUSH_S, until: now + DOOR_PUSH_S };
        playSfx("collision");
        floatText(c.sprite.scene, c.x, c.y - 36, "Porta!", "#b8860b");
      }
    }
    if (this.knock && now < this.knock.until && !c.fighter.jumping) return { vx: this.knock.vx, vy: this.knock.vy };
    this.knock = null;

    const onPuddle = this.map.messEnabled && c.level === 0 && c.grounded && this.map.mess.inPuddle(c.x, c.y, now);
    if (onPuddle) {
      const g = 1 - Math.pow(1 - ITEM_KINDS.copo.grip, dt * 60);
      this.vel.x += (vx - this.vel.x) * g;
      this.vel.y += (vy - this.vel.y) * g;
      if (!this.inPuddle) {
        playSfx("slip");
        this.onSlip?.();
        floatText(c.sprite.scene, c.x, c.y - 40, "Escorregando!", "#3a7bd5");
      }
    } else this.vel = { x: vx, y: vy };
    if (this.inPuddle && !onPuddle) {
      this.wetUntil = now + ITEM_KINDS.copo.wetS;
      this.pawWet = HAZARDS.agua.pawS;
      this.pawDirt = 0;
      floatText(c.sprite.scene, c.x, c.y - 40, "Molhado", "#3a7bd5");
    }
    this.inPuddle = onPuddle;
    return { vx: this.vel.x, vy: this.vel.y };
  }

  /** Depois de mover: esconder, mirante, folhas, pegadas, cacos, faíscas, sol e toca. */
  after(now: number, dt: number): CatRoomEvent[] {
    const c = this.cat;
    const map = this.map;
    const ev: CatRoomEvent[] = [];
    const moved = Math.hypot(c.x - this.last.x, c.y - this.last.y);
    this.last = { x: c.x, y: c.y };
    this.still = moved > 0.2 || c.fighter.jumping ? 0 : this.still + dt;
    const f = c.fighter;
    const h = hideState(map.terrain, {
      x: c.x,
      y: c.y,
      level: c.level,
      grounded: !f.jumping,
      tvOn: map.tvOn,
      revealed: now < this.revealUntil,
      invisible: f.invisible(now),
      who: c.char.id,
    });
    const onFloor = c.level === 0 && !f.jumping;
    const sun = onFloor && map.sunOn && inSun(map.eventTime(), c.x, c.y);
    const mirante = c.level === 2 && !f.jumping && map.terrain.supportAt(c.x, c.y, 2).id === "toca";
    this.state = { ...h, basking: sun && this.still >= SUN.stillS, wet: now < this.wetUntil, mirante };
    this.cam.zoomOut(mirante ? -TOCA.zoomStep : 0);
    c.hidden = h.hidden;
    if (h.plant && moved > 0.2) map.shakeUntil = now + 0.3;

    if (h.toca) ev.push({ type: "heal", pct: TOCA.healPctPerS * dt });
    if (this.state.basking) ev.push({ type: "heal", pct: SUN.healPctPerS * dt });
    if (!map.messEnabled) return ev;

    // Pegadas: terra (fica) e água (seca).
    if (moved > 0.1) {
      this.pawDirt = Math.max(0, this.pawDirt - dt);
      this.pawWet = Math.max(0, this.pawWet - dt);
    }
    if (onFloor && map.mess.inHazard("terra", c.x, c.y)) {
      this.pawDirt = HAZARDS.terra.pawS;
      this.pawWet = 0;
    }
    if (onFloor && (this.pawDirt > 0 || this.pawWet > 0)) {
      this.printDist += moved;
      if (this.printDist >= 12) {
        this.printDist = 0;
        this.printSide *= -1;
        const ox = -c.face.y * 3 * this.printSide;
        const oy = c.face.x * 3 * this.printSide;
        if (this.pawDirt > 0) map.fx.dirt.paw(c.x + ox, c.y + oy, "#6a4a32");
        else map.wetPrint(c.x + ox, c.y + oy, now);
      }
    }
    // Cacos: andando no chão em cima deles, perde HP.
    if (onFloor && moved > 0.3 && map.mess.inHazard("cacos", c.x, c.y)) {
      ev.push({ type: "hurt", amount: HAZARDS.cacos.damagePerS * dt, why: "cacos" });
      if (now > this.hurtSaid) {
        floatText(c.sprite.scene, c.x, c.y - 40, "Ai! Cacos", "#e8423a");
        this.hurtSaid = now + 1.2;
      }
    }
    // Faíscas da TV caída.
    if (map.mess.tvBroken && onFloor && now >= this.zapReadyAt && distRect(RACK_FALLEN, c.x, c.y) <= HAZARDS.faisca.radius) {
      this.zapReadyAt = now + HAZARDS.faisca.everyS;
      map.fx.burst(c.x, c.y, 12, 8, ["#ffd166", "#ffffff"], { speed: 40, up: 60, life: 0.35, glow: true });
      floatText(c.sprite.scene, c.x, c.y - 48, "Choque!", "#b8860b");
      ev.push({ type: "hurt", amount: HAZARDS.faisca.damage, stunMs: HAZARDS.faisca.stunMs, why: "faisca" });
    }
    return ev;
  }
}
