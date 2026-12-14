import type { Auth } from "firebase/auth";
import {
  equalTo,
  get,
  limitToFirst,
  onDisconnect,
  orderByChild,
  push,
  query,
  ref,
  serverTimestamp,
  update,
  type Database,
} from "firebase/database";
import { generateCode, normalizeCode } from "./codes";
import {
  CATS,
  MatchError,
  isCat,
  type CatId,
  type JoinedRoom,
  type MatchService,
  type RoomStatus,
  type RoomSummary,
  type RoomVisibility,
} from "./MatchService";
import { serverNow, trackServerTime } from "./serverTime";
import { COUNTDOWN_MS } from "../match/countdown";

export { COUNTDOWN_MS };
const QUICK_MATCH_LIMIT = 20;
const CODE_ATTEMPTS = 6;

export interface RtdbMatchOptions {
  /** Passadas de "mudar para a sala mais antiga" depois de criar uma sala na busca rápida. */
  consolidatePasses?: number;
  /** Espera entre as passadas, em ms (recebe o número da passada). */
  consolidateDelay?: (pass: number) => number;
}

/** Converte o resumo do banco para RoomSummary. */
export function toRoomSummary(id: string, v: Record<string, unknown> | null): RoomSummary | null {
  if (!v) return null;
  const slots: Partial<Record<CatId, string>> = {};
  for (const [cat, uid] of Object.entries((v.slots as Record<string, string>) ?? {})) if (isCat(cat)) slots[cat] = uid;
  return {
    id,
    code: String(v.code ?? ""),
    visibility: v.visibility === "private" ? "private" : "public",
    status: (v.status as RoomStatus) ?? "open",
    createdAt: Number(v.createdAt ?? 0),
    startsAt: typeof v.startsAt === "number" ? v.startsAt : undefined,
    slots,
  };
}

export const freeCats = (room: RoomSummary): CatId[] => CATS.filter((c) => !room.slots[c]);

/** Sala mais antiga primeiro (empate: id menor). */
const olderFirst = (a: RoomSummary, b: RoomSummary) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1);

function isPermissionDenied(e: unknown): boolean {
  return /permission[_ ]denied/i.test(String((e as { code?: string; message?: string })?.code ?? "") + String((e as Error)?.message ?? ""));
}

function wrap(e: unknown): MatchError {
  if (e instanceof MatchError) return e;
  if (/network|offline|disconnected/i.test(String((e as Error)?.message ?? ""))) return new MatchError("network");
  return new MatchError("unknown");
}

/**
 * Matchmaking no Realtime Database, sem servidor próprio: cada entrada é uma escrita
 * em vários caminhos que as regras só aceitam se a vaga do gato estiver livre.
 */
export class RtdbMatchService implements MatchService {
  private readonly passes: number;
  private readonly delay: (pass: number) => number;

  constructor(
    private readonly db: Database,
    private readonly auth: Auth,
    options: RtdbMatchOptions = {},
  ) {
    this.passes = options.consolidatePasses ?? 3;
    this.delay = options.consolidateDelay ?? (() => 700 + Math.random() * 500);
    trackServerTime(db);
  }

  // ---------- entrar ----------

  async quickMatch(character: CatId): Promise<JoinedRoom> {
    try {
      await this.leaveCurrent();
      const joined = (await this.joinOldestOpen(character)) ?? (await this.create(character, "public"));
      return await this.consolidate(joined);
    } catch (e) {
      throw wrap(e);
    }
  }

  async createRoom(character: CatId): Promise<JoinedRoom> {
    try {
      await this.leaveCurrent();
      return await this.create(character, "private");
    } catch (e) {
      throw wrap(e);
    }
  }

  async joinByCode(input: string, character: CatId): Promise<JoinedRoom> {
    const code = normalizeCode(input);
    if (!code) throw new MatchError("invalid_code");
    try {
      const roomId = (await get(ref(this.db, `codes/${code}`))).val() as string | null;
      const room = roomId ? await this.room(roomId) : null;
      if (!room) throw new MatchError("room_not_found");

      const current = await this.currentRoom();
      if (current?.roomId === room.id) return current;
      this.assertJoinable(room, character);

      await this.leaveCurrent();
      try {
        return await this.join(room, character);
      } catch (e) {
        if (!isPermissionDenied(e)) throw e;
        // Alguém entrou no meio: relê a sala para dizer o motivo certo.
        const fresh = await this.room(room.id);
        if (!fresh) throw new MatchError("room_not_found");
        this.assertJoinable(fresh, character);
        throw new MatchError("unknown");
      }
    } catch (e) {
      throw wrap(e);
    }
  }

  async currentRoom(): Promise<JoinedRoom | null> {
    const uid = this.uid();
    const roomId = (await get(ref(this.db, `userRoom/${uid}`))).val() as string | null;
    if (!roomId) return null;
    const room = await this.room(roomId);
    const character = room ? CATS.find((c) => room.slots[c] === uid) : undefined;
    if (!room || !character) {
      await update(ref(this.db), { [`userRoom/${uid}`]: null }).catch(() => {});
      return null;
    }
    return { roomId, code: room.code, character };
  }

  async rejoin(roomId: string, character: CatId): Promise<JoinedRoom> {
    try {
      const current = await this.currentRoom();
      if (current?.roomId === roomId) {
        await this.armDisconnect(current); // a página nova precisa registrar a limpeza de novo
        return current;
      }
      const room = await this.room(roomId);
      if (!room) throw new MatchError("room_not_found");
      // Se o gato de antes foi pego, entra com um livre.
      const free = freeCats(room);
      const cat = free.includes(character) ? character : free[0];
      this.assertJoinable(room, cat ?? character);
      await this.leaveCurrent();
      return await this.join(room, cat);
    } catch (e) {
      throw wrap(e);
    }
  }

  // ---------- dentro da sala ----------

  async changeCharacter(current: JoinedRoom, to: CatId): Promise<JoinedRoom> {
    if (to === current.character) return current;
    const uid = this.uid();
    const base = `rooms/${current.roomId}`;
    try {
      await update(ref(this.db), {
        [`${base}/slots/${to}`]: uid,
        [`${base}/slots/${current.character}`]: null,
        [`roomPlayers/${current.roomId}/${uid}/character`]: to,
        [`roomPlayers/${current.roomId}/${uid}/ready`]: false,
      });
    } catch (e) {
      if (isPermissionDenied(e)) {
        const room = await this.room(current.roomId);
        throw new MatchError("character_taken", room ? freeCats(room) : []);
      }
      throw wrap(e);
    }
    await onDisconnect(ref(this.db, `${base}/slots/${current.character}`)).cancel();
    const next = { ...current, character: to };
    await this.armDisconnect(next);
    return next;
  }

  async setReady(roomId: string, ready: boolean): Promise<void> {
    const uid = this.uid();
    const changes: Record<string, unknown> = { [`roomPlayers/${roomId}/${uid}/ready`]: ready };
    if (!ready) {
      const room = await this.room(roomId);
      if (room?.status === "starting") Object.assign(changes, this.statusChanges(room, "open"));
    }
    await update(ref(this.db), changes).catch((e) => {
      throw wrap(e);
    });
  }

  async startCountdown(roomId: string): Promise<void> {
    const room = await this.room(roomId);
    if (!room || room.status !== "open") return;
    await update(ref(this.db), {
      ...this.statusChanges(room, "starting"),
      [`rooms/${roomId}/startsAt`]: Math.round(serverNow(this.db) + COUNTDOWN_MS),
    });
  }

  async cancelCountdown(roomId: string): Promise<void> {
    const room = await this.room(roomId);
    if (room?.status !== "starting") return;
    await update(ref(this.db), this.statusChanges(room, "open"));
  }

  async markStarted(roomId: string): Promise<void> {
    const room = await this.room(roomId);
    if (room?.status !== "starting") return;
    await update(ref(this.db), this.statusChanges(room, "started"));
  }

  async leave(current: JoinedRoom): Promise<void> {
    try {
      await this.leaveRoom(current);
    } catch (e) {
      throw wrap(e);
    }
  }

  // ---------- internos ----------

  private uid(): string {
    const uid = this.auth.currentUser?.uid;
    if (!uid) throw new MatchError("no_session");
    return uid;
  }

  private username(): string {
    const u = this.auth.currentUser!;
    const raw = u.displayName || u.email?.split("@")[0] || "Gato";
    const clean = raw.replace(/[^a-zA-Z0-9_]/g, "_").slice(0, 16);
    return clean.length >= 3 ? clean : clean.padEnd(3, "_");
  }

  private async room(roomId: string): Promise<RoomSummary | null> {
    return toRoomSummary(roomId, (await get(ref(this.db, `rooms/${roomId}`))).val());
  }

  private assertJoinable(room: RoomSummary, character: CatId): void {
    if (room.status !== "open") throw new MatchError("room_started");
    const free = freeCats(room);
    if (free.length === 0) throw new MatchError("room_full");
    if (!free.includes(character)) throw new MatchError("character_taken", free);
  }

  private statusChanges(room: RoomSummary, status: RoomStatus): Record<string, unknown> {
    return {
      [`rooms/${room.id}/status`]: status,
      [`rooms/${room.id}/lobby`]: `${room.visibility}:${status}`,
      ...(status === "open" ? { [`rooms/${room.id}/startsAt`]: null } : {}),
    };
  }

  private async openPublicRooms(): Promise<RoomSummary[]> {
    const q = query(ref(this.db, "rooms"), orderByChild("lobby"), equalTo("public:open"), limitToFirst(QUICK_MATCH_LIMIT));
    const rooms: RoomSummary[] = [];
    (await get(q)).forEach((child) => {
      const r = toRoomSummary(child.key!, child.val());
      if (r) rooms.push(r);
    });
    return rooms.sort(olderFirst);
  }

  /** Tenta as salas públicas abertas da mais antiga para a mais nova. */
  private async joinOldestOpen(character: CatId, olderThan?: RoomSummary): Promise<JoinedRoom | null> {
    for (const room of await this.openPublicRooms()) {
      if (olderThan && olderFirst(room, olderThan) >= 0) break;
      if (room.slots[character]) continue;
      try {
        return await this.join(room, character);
      } catch (e) {
        if (!isPermissionDenied(e)) throw e; // outro jogador pegou a vaga: tenta a próxima
      }
    }
    return null;
  }

  private async join(room: RoomSummary, character: CatId): Promise<JoinedRoom> {
    const uid = this.uid();
    await update(ref(this.db), {
      [`rooms/${room.id}/slots/${character}`]: uid,
      [`roomPlayers/${room.id}/${uid}`]: { username: this.username(), character, ready: false, joinedAt: serverTimestamp() },
      [`userRoom/${uid}`]: room.id,
    });
    const joined = { roomId: room.id, code: room.code, character };
    await this.armDisconnect(joined);
    return joined;
  }

  private async create(character: CatId, visibility: RoomVisibility): Promise<JoinedRoom> {
    const uid = this.uid();
    const roomId = push(ref(this.db, "rooms")).key!;
    for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
      const code = generateCode();
      try {
        await update(ref(this.db), {
          [`rooms/${roomId}`]: {
            code,
            visibility,
            status: "open",
            lobby: `${visibility}:open`,
            createdAt: serverTimestamp(),
            slots: { [character]: uid },
          },
          [`codes/${code}`]: roomId,
          [`roomPlayers/${roomId}/${uid}`]: { username: this.username(), character, ready: false, joinedAt: serverTimestamp() },
          [`userRoom/${uid}`]: roomId,
        });
        const joined = { roomId, code, character };
        await this.armDisconnect(joined);
        return joined;
      } catch (e) {
        if (!isPermissionDenied(e)) throw e; // código em uso: sorteia outro
      }
    }
    throw new MatchError("unknown");
  }

  /**
   * Duas buscas ao mesmo tempo podem criar duas salas. Enquanto estiver sozinho,
   * o jogador se muda para uma sala pública mais antiga com o gato livre:
   * todo mundo converge para a mais antiga.
   */
  private async consolidate(joined: JoinedRoom): Promise<JoinedRoom> {
    let current = joined;
    for (let pass = 0; pass < this.passes; pass++) {
      await new Promise((r) => setTimeout(r, this.delay(pass)));
      const mine = await this.room(current.roomId);
      if (!mine || mine.visibility !== "public" || mine.status !== "open") return current;
      const others = CATS.filter((c) => mine.slots[c] && mine.slots[c] !== this.uid());
      if (others.length > 0) return current; // já tem companhia: fica

      const moved = await this.joinOldestOpen(current.character, mine);
      if (moved) {
        await this.deleteRoomIfAlone(current);
        current = moved;
      }
    }
    return current;
  }

  private async leaveCurrent(): Promise<void> {
    const current = await this.currentRoom();
    if (current) await this.leaveRoom(current);
  }

  private async leaveRoom(current: JoinedRoom): Promise<void> {
    if (await this.deleteRoomIfAlone(current)) return;
    const uid = this.uid();
    await update(ref(this.db), {
      [`rooms/${current.roomId}/slots/${current.character}`]: null,
      [`roomPlayers/${current.roomId}/${uid}`]: null,
      [`roomPos/${current.roomId}/${uid}`]: null,
      [`userRoom/${uid}`]: null,
    });
    await this.disarmDisconnect(current, true);
  }

  /** Último a sair apaga a sala e o código. Devolve true se apagou. */
  private async deleteRoomIfAlone(current: JoinedRoom): Promise<boolean> {
    const uid = this.uid();
    const room = await this.room(current.roomId);
    if (room && CATS.some((c) => room.slots[c] && room.slots[c] !== uid)) return false;
    const userRoom = (await get(ref(this.db, `userRoom/${uid}`))).val();
    await update(ref(this.db), {
      [`rooms/${current.roomId}`]: null,
      // A partida (spec 009) sai junto com a sala.
      [`roomMatch/${current.roomId}`]: null,
      ...(room ? { [`codes/${room.code}`]: null } : {}),
      [`roomPlayers/${current.roomId}/${uid}`]: null,
      [`roomPos/${current.roomId}/${uid}`]: null,
      ...(userRoom === current.roomId ? { [`userRoom/${uid}`]: null } : {}),
    });
    await this.disarmDisconnect(current, userRoom === current.roomId);
    return true;
  }

  /** Se a conexão cair, o servidor libera a vaga sozinho. */
  private async armDisconnect(j: JoinedRoom): Promise<void> {
    const uid = this.uid();
    await Promise.all(
      this.disconnectPaths(j, uid).map((p) => onDisconnect(ref(this.db, p)).remove()),
    );
  }

  /** Cancela a limpeza automática da sala `j`. userRoom só é cancelado ao sair de vez (não ao mudar de sala). */
  private async disarmDisconnect(j: JoinedRoom, includeUserRoom = false): Promise<void> {
    const uid = this.uid();
    const paths = this.disconnectPaths(j, uid).filter((p) => includeUserRoom || !p.startsWith("userRoom/"));
    await Promise.all(paths.map((p) => onDisconnect(ref(this.db, p)).cancel()));
  }

  private disconnectPaths(j: JoinedRoom, uid: string): string[] {
    return [
      `rooms/${j.roomId}/slots/${j.character}`,
      `roomPlayers/${j.roomId}/${uid}`,
      `roomPos/${j.roomId}/${uid}`,
      `userRoom/${uid}`,
    ];
  }
}
