/**
 * Itens no chão da Coraline (spec 027): a caça do Presente da Rua e o petisco da
 * Patada Protetora. Qualquer gato come passando por cima; cada item só é comido uma vez.
 * Sem Phaser: a cena desenha, a rede sincroniza.
 */
export type ItemKind = "caca" | "petisco";

export interface FloorItem {
  id: string;
  /** uid de quem largou (a Coraline). */
  owner: string;
  kind: ItemKind;
  /** Desenho da caça: 0 lagartixa, 1 mariposa, 2 ratinho. */
  v: number;
  x: number;
  y: number;
  level: number;
  /** Quando caiu (s, relógio da partida ou do treino). */
  t: number;
  /** uid de quem comeu; vazio enquanto está no chão. */
  by?: string | null;
}

export const ITEM_MAX = 3;
export const ITEM_PICK_R = 16;
export const ITEM_LIFE_S: Record<ItemKind, number> = { caca: 8, petisco: 6 };
/** Caça: 12% do HP máximo; petisco: 25 HP. */
const CACA_HEAL = 0.12;
const PETISCO_HEAL = 25;
export const CACA_VARIANTS = 3;

export function itemHeal(kind: ItemKind, maxHp: number): number {
  return kind === "caca" ? Math.round(maxHp * CACA_HEAL) : PETISCO_HEAL;
}

export class ItemField {
  private readonly items = new Map<string, FloorItem>();

  list(): FloorItem[] {
    return [...this.items.values()].sort((a, b) => a.t - b.t);
  }

  get(id: string): FloorItem | undefined {
    return this.items.get(id);
  }

  /** Põe (ou atualiza) um item. Passando de 3 no chão, devolve os mais antigos, que somem. */
  add(item: FloorItem): FloorItem[] {
    const old = this.items.get(item.id);
    this.items.set(item.id, { ...old, ...item, by: item.by ?? old?.by ?? null });
    const out: FloorItem[] = [];
    const onFloor = this.list().filter((i) => !i.by);
    while (onFloor.length > ITEM_MAX) {
      const gone = onFloor.shift()!;
      this.items.delete(gone.id);
      out.push(gone);
    }
    return out;
  }

  remove(id: string): void {
    this.items.delete(id);
  }

  /** Tira os que passaram da vida útil (e os já comidos). Devolve os que venceram no chão. */
  expire(now: number): FloorItem[] {
    const out: FloorItem[] = [];
    for (const i of this.list()) {
      if (i.by) this.items.delete(i.id);
      else if (now - i.t >= ITEM_LIFE_S[i.kind] - 1e-9) {
        this.items.delete(i.id);
        out.push(i);
      }
    }
    return out;
  }

  /** O item ainda no chão em que o gato está pisando (mesma altura, até 16 px). */
  under(x: number, y: number, level: number, now: number): FloorItem | null {
    for (const i of this.list())
      if (!i.by && i.level === level && now - i.t < ITEM_LIFE_S[i.kind] && Math.hypot(i.x - x, i.y - y) <= ITEM_PICK_R) return i;
    return null;
  }

  /** Marca quem comeu; falso se alguém comeu antes. */
  take(id: string, uid: string): boolean {
    const i = this.items.get(id);
    if (!i || i.by) return false;
    i.by = uid;
    return true;
  }
}
