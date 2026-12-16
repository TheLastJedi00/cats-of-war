import type { Character, ClassId } from "../data/characters";
import { jumpStats, moveIn, movesFor, type FighterId, type Move, type Slot } from "../data/moves";
import { critMultiplier, damageDealt, embaloSpeedMul, EMBALO_MAX, fighterStats, type FighterStats } from "./formulas";
import { Jump, type JumpStep } from "./jump";
import { Cooldowns, FAST_RATE, holdProgress } from "./recharge";
import type { Point } from "./shapes";

/** Sem atacar nem apanhar por esse tempo, a Nezuko entra em Camuflagem. */
export const CAMO_AFTER_S = 2;
export const SUMICO_S = 3;
export const MURALHA_S = 10;
export const TRES_S = 10;
/** Speedster: +1 de Energia a cada tantos px. */
const PX_PER_ENERGY = 40;
/** Cabeça Dura (Cabral, spec 027): acúmulos de Fúria, quanto duram sem bater e o bônus de cada um. */
export const FURY_MAX = 5;
export const FURY_S = 4;
export const FURY_DMG = 0.04;
/** Com a Fúria no máximo, a patada cura essa fração do dano causado. */
export const FURY_LIFESTEAL = 0.15;
export const SURTO_S = 10;
export const NINHADA_S = 10;
/** Ronronar (Coraline): cura por segundo dentro da aura e o raio dela. */
export const RONRONAR_HPS = 3;
export const RONRONAR_R = 96;
/** Energia por golpe que acerta (conta por golpe, não por barata). */
const STRIKE_ENERGY: Partial<Record<ClassId, { patada: number; habilidade: number }>> = {
  allrounder: { patada: 2, habilidade: 5 },
  support: { patada: 0, habilidade: 2 },
};
/** Support: Energia quando um gato come uma caça ou um petisco dela. */
const FED_ENERGY = 4;

export type UseIntent =
  | { kind: "queued" }
  | { kind: "busy" }
  | { kind: "not_ready" }
  | { kind: "hold" }
  | { kind: "fire"; move: Move; held?: number };

export interface HitOptions {
  crit?: boolean;
  /** Unhada na Sombra: sempre crítico saindo da Camuflagem. */
  critFromCamo?: boolean;
  /** Dano fixo (sangramento). */
  flat?: boolean;
  /** Dano que não revela (nuvem, sangramento, imagens residuais). */
  keepCamo?: boolean;
}

export interface HitResult {
  damage: number;
  crit: boolean;
}

export interface HurtResult {
  /** Dano que chegou ao HP. */
  damage: number;
  /** Dano que o escudo segurou. */
  absorbed: number;
  /** Muralha de Pelos: dano devolvido a quem bateu. */
  reflect: number;
}

/**
 * Estado de um gato em combate: HP, escudo, Energia, Embalo, Camuflagem,
 * recargas e salto. Sem Phaser e sem relógio próprio: o tempo vem de fora.
 */
export class CatFighter {
  readonly id: FighterId;
  readonly cls: ClassId;
  readonly stats: FighterStats;
  readonly moves: Move[];
  readonly cd: Cooldowns;
  hp: number;
  /** HP mínimo depois de um golpe: 1 no treino (o gato não cai); 0 na partida (desmaia). */
  minHp = 1;
  shield = 0;
  embalo = 0;
  camo = false;
  /** Golpe com movimento em andamento (Barrigada, Arranque): a cena controla. */
  busy = false;
  private lastCombat = 0;
  private invisUntil = 0;
  private muralhaUntil = 0;
  private tresUntil = 0;
  private patadas = 0;
  private moveAcc = 0;
  private distAcc = 0;
  private hold: { move: Move; t0: number } | null = null;
  private jump: Jump | null = null;
  private jumpReadyAt = 0;
  private furyStacks = 0;
  private furyUntil = 0;
  private surtoUntil = 0;
  private ninhadaUntil = 0;
  private purrAcc = 0;

  constructor(character: Character) {
    this.id = character.id as FighterId;
    this.cls = character.class;
    this.stats = fighterStats(character.stats);
    this.moves = movesFor(this.id);
    this.cd = new Cooldowns(this.moves);
    this.hp = this.stats.hp;
  }

  /** Desmaiado (partida): HP chegou a 0. */
  get fainted(): boolean {
    return this.hp <= 0;
  }

  /** Volta do desmaio com o HP cheio. Escudo, Embalo e golpe guardado se perdem. */
  revive(): void {
    this.hp = this.stats.hp;
    this.shield = 0;
    this.embalo = 0;
    this.hold = null;
    this.busy = false;
    this.furyStacks = 0;
    this.furyUntil = 0;
  }

  get energy(): number {
    return this.cd.energy.value;
  }

  get holding(): Move | null {
    return this.hold?.move ?? null;
  }

  holdAmount(now: number): number {
    return this.hold ? holdProgress(this.hold.t0, now, this.hold.move.recharge.holdMs ?? 800) : 0;
  }

  get jumping(): boolean {
    return this.jump !== null;
  }

  get airborne(): boolean {
    return this.jump?.airborne ?? false;
  }

  /** Recargas 50% mais rápidas durante o Três da Manhã. */
  rate(now: number): number {
    return now < this.tresUntil ? FAST_RATE : 1;
  }

  invisible(now: number): boolean {
    return now < this.invisUntil;
  }

  fromCamo(now: number): boolean {
    return this.camo || this.invisible(now);
  }

  hyper(now: number): boolean {
    return now < this.tresUntil;
  }

  knockbackImmune(now: number): boolean {
    return now < this.muralhaUntil;
  }

  /** Mantém a invisibilidade por mais um pouco (dentro da Tempestade de Pelos). */
  stayHidden(until: number): void {
    this.invisUntil = Math.max(this.invisUntil, until);
  }

  /** Surto Laranja ativo. */
  surging(now: number): boolean {
    return now < this.surtoUntil;
  }

  /** Ninhada em Ação ativa (os filhotes estão em campo). */
  nesting(now: number): boolean {
    return now < this.ninhadaUntil;
  }

  /** Acúmulos de Fúria agora: travada no máximo durante o Surto; zera depois de 4 s sem bater. */
  fury(now: number): number {
    if (this.surging(now)) return FURY_MAX;
    return now < this.furyUntil ? this.furyStacks : 0;
  }

  /**
   * Um golpe acertou (uma vez por golpe, não por barata). Cabral ganha Fúria;
   * All-Rounder e Support ganham Energia (o Cabral não ganha durante o Surto).
   */
  landed(kind: "patada" | "habilidade", now: number): void {
    if (this.cls === "allrounder") {
      this.furyStacks = Math.min(FURY_MAX, this.fury(now) + 1);
      this.furyUntil = now + FURY_S;
    }
    const e = STRIKE_ENERGY[this.cls]?.[kind] ?? 0;
    if (e > 0 && !this.surging(now)) this.cd.energy.add(e);
  }

  /** Pouso do salto do Cabral: renova os 4 s da Fúria, sem somar acúmulo. */
  landedJump(now: number): void {
    if (this.cls === "allrounder" && this.fury(now) > 0) this.furyUntil = now + FURY_S;
  }

  /** Fúria no máximo: a patada cura 15% do dano causado. Devolve quanto curou. */
  lifesteal(damage: number, now: number): number {
    if (this.fury(now) < FURY_MAX) return 0;
    return this.heal(Math.round(damage * FURY_LIFESTEAL));
  }

  /** Support: um gato comeu uma caça ou um petisco dela. */
  fedAlly(): void {
    if (this.cls === "support") this.cd.energy.add(FED_ENERGY);
  }

  /** Recupera HP até o máximo (não levanta quem desmaiou). Devolve quanto curou. */
  heal(amount: number): number {
    if (this.fainted || amount <= 0) return 0;
    const before = this.hp;
    this.hp = Math.min(this.stats.hp, this.hp + amount);
    return this.hp - before;
  }

  /** Dentro do Ronronar neste quadro: 3 HP/s, em HP inteiro. */
  purr(dt: number): number {
    this.purrAcc += RONRONAR_HPS * dt;
    const whole = Math.floor(this.purrAcc + 1e-9);
    if (whole <= 0) return 0;
    this.purrAcc -= whole;
    return this.heal(whole);
  }

  speed(now: number): number {
    return this.stats.speed * embaloSpeedMul(this.embalo) * (this.invisible(now) ? 1.2 : 1) * (this.hold ? 0.5 : 1);
  }

  /** Passivas e fontes de Energia. `moved` = px andados neste quadro. */
  tick(now: number, dt: number, moved: number): void {
    if (!this.surging(now)) this.cd.energy.add(dt);
    if (this.id === "nezuko") {
      if (!this.camo && now - this.lastCombat >= CAMO_AFTER_S - 1e-9) this.camo = true;
      else if (this.fromCamo(now)) this.cd.energy.add(dt * 2);
    }
    if (this.id === "neskau") {
      if (this.hyper(now)) this.embalo = EMBALO_MAX;
      else if (moved > 0) {
        this.moveAcc += dt;
        while (this.moveAcc >= 1 - 1e-9) {
          this.moveAcc -= 1;
          this.embalo = Math.min(EMBALO_MAX, this.embalo + 1);
        }
      }
      this.distAcc += moved;
      while (this.distAcc >= PX_PER_ENERGY) {
        this.distAcc -= PX_PER_ENERGY;
        this.cd.energy.add(1);
      }
    }
    this.cd.tick(now, this.rate(now));
  }

  /** Tenta usar o golpe do slot. Não gasta nada: a cena executa e chama `confirm`. */
  use(slot: Slot, now: number): UseIntent {
    const move = moveIn(this.id, slot);
    if (this.jump) {
      this.jump.queue(slot);
      return { kind: "queued" };
    }
    if (this.busy || this.hold) return { kind: "busy" };
    if (!this.cd.ready(move.id, now)) return { kind: "not_ready" };
    if (move.recharge.type === "segurar") {
      this.hold = { move, t0: now };
      return { kind: "hold" };
    }
    return { kind: "fire", move };
  }

  /** Soltar a tecla de um golpe de segurar: dispara com a carga acumulada. */
  release(slot: Slot, now: number): UseIntent | null {
    if (!this.hold || this.hold.move.slot !== slot) return null;
    const held = this.holdAmount(now);
    const move = this.hold.move;
    this.hold = null;
    return { kind: "fire", move, held };
  }

  /** O golpe saiu: gasta a recarga e aplica os efeitos em si mesmo. */
  /** Patadas seguidas no combo atual: 1, 2 ou 3 (a 3ª é a potencializada). */
  get comboStep(): number {
    return ((this.patadas - 1) % 3) + 1;
  }

  confirm(move: Move, now: number): { boosted: boolean } {
    const rate = this.rate(now);
    switch (move.id) {
      case "patada": {
        this.cd.setAttack(now, this.stats.attackInterval);
        this.patadas++;
        const boosted = this.patadas % 3 === 0;
        if (boosted && this.id === "neskau") this.embalo = Math.min(EMBALO_MAX, this.embalo + 1);
        return { boosted };
      }
      case "sumico":
        this.invisUntil = now + SUMICO_S;
        this.camo = true;
        this.cd.startAfter(move.id, this.invisUntil, rate);
        return { boosted: false };
      case "miado-trovao":
        this.shield = Math.round(this.stats.hp * 0.15);
        break;
      case "muralha-de-pelos":
        this.muralhaUntil = now + MURALHA_S;
        break;
      case "tres-da-manha":
        this.tresUntil = now + TRES_S;
        this.embalo = EMBALO_MAX;
        break;
      case "surto-laranja":
        this.surtoUntil = now + SURTO_S;
        break;
      case "ninhada-em-acao":
        this.ninhadaUntil = now + NINHADA_S;
        break;
    }
    this.cd.spend(move.id, now, rate);
    return { boosted: false };
  }

  /** Dano causado num alvo. */
  hit(target: { reduction: number }, base: number, now: number, o: HitOptions = {}, rng: () => number = Math.random): HitResult {
    const fromCamo = this.fromCamo(now);
    let crit = o.flat ? false : (o.crit ?? rng() < this.stats.critChance);
    if (o.critFromCamo && fromCamo) crit = true;
    const fury = 1 + this.fury(now) * FURY_DMG;
    const damage = damageDealt({
      base: base * fury,
      damageMul: this.stats.damageMul,
      reduction: target.reduction,
      critMul: critMultiplier(crit, fromCamo, this.id === "nezuko"),
      embalo: this.embalo,
      flat: o.flat,
    });
    if (crit && this.cls === "stealth") this.cd.energy.add(6);
    if (!o.keepCamo) this.reveal(now);
    return { damage, crit };
  }

  /** Atacou (mesmo sem acertar) ou apanhou: sai da Camuflagem. */
  reveal(now: number): void {
    this.lastCombat = now;
    this.camo = false;
    this.invisUntil = Math.min(this.invisUntil, now);
  }

  /** Dano recebido. O HP para em `minHp` (1 no treino; 0 na partida). */
  takeHit(amount: number, now: number): HurtResult {
    let raw = amount;
    if (this.cls === "tank") {
      this.cd.energy.add(amount / 10);
      if (this.hp < this.stats.hp / 2) raw *= 0.85; // Couro de Rua
    }
    let damage = Math.round(raw * (1 - this.stats.reduction));
    const absorbed = Math.min(this.shield, damage);
    this.shield -= absorbed;
    damage -= absorbed;
    this.hp = Math.max(this.minHp, this.hp - damage);
    if (this.id === "neskau") this.embalo = Math.max(0, this.embalo - 2);
    this.reveal(now);
    const reflect = this.knockbackImmune(now) ? Math.round(amount * 0.3) : 0;
    return { damage, absorbed, reflect };
  }

  /** Salta. `scale` aumenta o salto (almofadas do sofá: distância, tempo no ar e altura). */
  startJump(dir: Point, now: number, scale?: { distance: number; air: number; height: number }): boolean {
    if (this.jump || this.busy || now < this.jumpReadyAt - 1e-9) return false;
    const base = jumpStats(this.id);
    const stats = scale ? { ...base, distance: base.distance * scale.distance, airMs: base.airMs * scale.air, height: base.height * scale.height } : base;
    this.jump = new Jump(stats, dir);
    this.jumpReadyAt = now + this.stats.jumpCooldown;
    this.hold = null;
    return true;
  }

  jumpView(now: number): { ready: boolean; left: number; total: number } {
    const left = Math.max(0, this.jumpReadyAt - now);
    return { ready: !this.jump && left <= 1e-9, left, total: this.stats.jumpCooldown };
  }

  /** Avança o salto. No fim, devolve o golpe guardado para sair no pouso. */
  stepJump(dt: number): { step: JumpStep | null; queued: Slot | null } {
    if (!this.jump) return { step: null, queued: null };
    const step = this.jump.step(dt);
    if (!this.jump.done) return { step, queued: null };
    const queued = this.jump.queued;
    this.jump = null;
    return { step, queued };
  }
}
