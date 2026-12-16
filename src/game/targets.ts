export type TargetStatus = "stun" | "taunt" | "blind" | "reveal" | "bleed" | "slow";
export const TARGET_STATUSES: TargetStatus[] = ["stun", "taunt", "blind", "reveal", "bleed", "slow"];
/** Status que mudam a IA da barata (o resto é só visual ou dano). */
export const AI_STATUSES = ["stun", "blind", "taunt", "slow"] as const;
export type AiStatus = (typeof AI_STATUSES)[number];
export const isAiStatus = (s: TargetStatus): s is AiStatus => (AI_STATUSES as readonly string[]).includes(s);

/** Dano do sangramento (Arranhão da Nezuko): 15 por segundo, por 2 s. */
export const BLEED_TICK = 15;

/** O que os golpes do gato acertam no campo de treino: arranhadores e mobs. */
export interface Target {
  readonly name: string;
  /** Redução de dano (Pelagem do arranhador, Carapaça do mob). */
  readonly reduction: number;
  readonly alive: boolean;
  x: number;
  y: number;
  /** Altura até o topo, para os números de dano. */
  readonly top: number;
  /** Altura na sala (0 chão, 1 móvel baixo, 2 móvel alto). Sem isso, chão. */
  readonly level?: 0 | 1 | 2;
  /** É um gato (outro jogador). Derrubar um gato zera a recarga da Unhada; um mob, não. */
  readonly isCat?: boolean;
  /** Texto do registro quando cai. */
  readonly defeatText: string;
  /** Imagens residuais acertam no máximo a cada 0,5 s. */
  ghostHitAt: number;
  /** Aplica dano; devolve true se derrubou. */
  damage(amount: number, now: number): boolean;
  push(dx: number, dy: number, px: number): void;
  flag(s: TargetStatus, secs: number, now: number): void;
  /** Status ativo agora (o Bote na Presa bate mais em quem está com Lentidão). */
  has(s: TargetStatus, now: number): boolean;
  startBleed(now: number): void;
}

/** Sangramento: um toque por segundo até `until`. Devolve o dano deste quadro (0 se nenhum). */
export class Bleed {
  private state: { until: number; next: number } | null = null;

  start(now: number): void {
    this.state = { until: now + 2, next: now + 1 };
  }

  clear(): void {
    this.state = null;
  }

  tick(now: number): number {
    if (!this.state) return 0;
    let dmg = 0;
    if (now >= this.state.next) {
      dmg = BLEED_TICK;
      this.state.next += 1;
    }
    if (now > this.state.until + 1e-6) this.state = null;
    return dmg;
  }
}
