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
  ROOM_SEATS,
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
  // O RTDB devolve vagas numéricas como array (com buracos) ou objeto.
  const rawSeats = (v.seats ?? {}) as Record<string, unknown> | unknown[];
  const seatMap: Record<string, string> = {};
  for (const [i, uid] of Object.entries(rawSeats)) if (typeof uid === "string") seatMap[i] = uid;
  return {
    id,
    code: String(v.code ?? ""),
    visibility: v.visibility === "private" ? "private" : "public",
    status: (v.status as RoomStatus) ?? "open",
    createdAt: Number(v.createdAt ?? 0),
    startsAt: typeof v.startsAt === "number" ? v.startsAt : undefined,
    slots,
    seats: Object.values(seatMap),
    seatMap,
  } as RoomSummary;
}

type RoomWithSeats = RoomSummary & { seatMap?: Record<string, string> };

/** Primeira vaga livre (0, 1 ou 2), ou null com a sala cheia. */
export function freeSeat(room: RoomSummary): string | null {
  const map = (room as RoomWithSeats).seatMap ?? {};
  for (let i = 0; i < ROOM_SEATS; i++) if (!map[String(i)]) return String(i);
  return null;
}

/** A vaga do jogador `uid` na sala, ou null. */
export function seatOf(room: RoomSummary, uid: string): string | null {
  const map = (room as RoomWithSeats).seatMap ?? {};
  return Object.keys(map).find((k) => map[k] === uid) ?? null;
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

  async quickMatch(): Promise<JoinedRoom> {
    try {
      await this.leaveCurrent();
      const joined = (await this.joinOldestOpen()) ?? (await this.create("public"));
      return await this.consolidate(joined);
    } catch (e) {
      throw wrap(e);
    }
  }

  async createRoom(): Promise<JoinedRoom> {
    try {
      await this.leaveCurrent();
      return await this.create("private");
    } catch (e) {
      throw wrap(e);
    }
  }

  async joinByCode(input: string): Promise<JoinedRoom> {
    const code = normalizeCode(input);
    if (!code) throw new MatchError("invalid_code");
    try {
      const roomId = (await get(ref(this.db, `codes/${code}`))).val() as string | null;
      const room = roomId ? await this.room(roomId) : null;
      if (!room) throw new MatchError("room_not_found");

      const current = await this.currentRoom();
      if (current?.roomId === room.id) return current;
      this.assertJoinable(room);

      await this.leaveCurrent();
      return await this.enter(room.id);
    } catch (e) {
      throw wrap(e);
    }
  }

  async currentRoom(): Promise<JoinedRoom | null> {
    const uid = this.uid();
    const roomId = (await get(ref(this.db, `userRoom/${uid}`))).val() as string | null;
    if (!roomId) return null;
    const room = await this.room(roomId);
    if (!room || !room.seats.includes(uid)) {
      await update(ref(this.db), { [`userRoom/${uid}`]: null }).catch(() => {});
      return null;
    }
    return { roomId, code: room.code, character: CATS.find((c) => room.slots[c] === uid) ?? null };
  }

  async rejoin(roomId: string, character: CatId | null): Promise<JoinedRoom> {
    try {
      const current = await this.currentRoom();
      if (current?.roomId === roomId) {
        await this.armDisconnect(current); // a página nova precisa registrar a limpeza de novo
        return current;
      }
      const room = await this.room(roomId);
      if (!room) throw new MatchError("room_not_found");
      this.assertJoinable(room);
      await this.leaveCurrent();
      const joined = await this.enter(roomId);
      // Volta com o gato de antes se ainda estiver livre; senão, vai escolher de novo.
      if (character && !room.slots[character]) {
        try {
          return await this.pickCharacter(joined, character);
        } catch (e) {
          if (!(e instanceof MatchError && e.code === "character_taken")) throw e;
        }
      }
      return joined;
    } catch (e) {
      throw wrap(e);
    }
  }

  // ---------- dentro da sala ----------

  async pickCharacter(current: JoinedRoom, to: CatId): Promise<JoinedRoom> {
    if (to === current.character) return current;
    const uid = this.uid();
    const base = `rooms/${current.roomId}`;
    try {
      await update(ref(this.db), {
        [`${base}/slots/${to}`]: uid,
        ...(current.character ? { [`${base}/slots/${current.character}`]: null } : {}),
        [`roomPlayers/${current.roomId}/${uid}/character`]: to,
        [`roomPlayers/${current.roomId}/${uid}/ready`]: false,
      });
    } catch (e) {
      if (isPermissionDenied(e)) {
        const room = await this.room(current.roomId);
        if (!room) throw new MatchError("room_not_found");
        if (room.status !== "open") throw new MatchError("room_started");
        throw new MatchError("character_taken", freeCats(room));
      }
      throw wrap(e);
    }
    if (current.character) await onDisconnect(ref(this.db, `${base}/slots/${current.character}`)).cancel();
    const next = { ...current, character: to };
    await onDisconnect(ref(this.db, `${base}/slots/${to}`)).remove();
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

  private assertJoinable(room: RoomSummary): void {
    if (room.status !== "open") throw new MatchError("room_started");
    if (freeSeat(room) === null) throw new MatchError("room_full");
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

  /** Tenta as salas públicas abertas com vaga, da mais antiga para a mais nova. */
  private async joinOldestOpen(olderThan?: RoomSummary): Promise<JoinedRoom | null> {
    for (const room of await this.openPublicRooms()) {
      if (olderThan && olderFirst(room, olderThan) >= 0) break;
      if (freeSeat(room) === null || room.seats.includes(this.uid())) continue;
      try {
        return await this.enter(room.id);
      } catch (e) {
        if (!(e instanceof MatchError)) throw e; // sala encheu ou começou no meio: tenta a próxima
      }
    }
    return null;
  }

  /**
   * Entra na sala sem gato, pegando a primeira vaga livre. Se outro pegou a mesma vaga
   * no mesmo instante (as regras recusam), relê a sala e tenta a próxima.
   */
  private async enter(roomId: string): Promise<JoinedRoom> {
    const uid = this.uid();
    for (let attempt = 0; attempt < ROOM_SEATS; attempt++) {
      const room = await this.room(roomId);
      if (!room) throw new MatchError("room_not_found");
      const mine = seatOf(room, uid);
      if (mine !== null) return { roomId, code: room.code, character: CATS.find((c) => room.slots[c] === uid) ?? null };
      this.assertJoinable(room);
      const seat = freeSeat(room)!;
      try {
        await update(ref(this.db), {
          [`rooms/${roomId}/seats/${seat}`]: uid,
          [`roomPlayers/${roomId}/${uid}`]: { username: this.username(), ready: false, joinedAt: serverTimestamp() },
          [`userRoom/${uid}`]: roomId,
        });
      } catch (e) {
        if (!isPermissionDenied(e)) throw e;
        continue;
      }
      const joined = { roomId, code: room.code, character: null };
      await this.armDisconnect(joined, seat);
      return joined;
    }
    const fresh = await this.room(roomId);
    if (!fresh) throw new MatchError("room_not_found");
    this.assertJoinable(fresh);
    throw new MatchError("unknown");
  }

  private async create(visibility: RoomVisibility): Promise<JoinedRoom> {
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
            seats: { 0: uid },
          },
          [`codes/${code}`]: roomId,
          [`roomPlayers/${roomId}/${uid}`]: { username: this.username(), ready: false, joinedAt: serverTimestamp() },
          [`userRoom/${uid}`]: roomId,
        });
        const joined = { roomId, code, character: null };
        await this.armDisconnect(joined, "0");
        return joined;
      } catch (e) {
        if (!isPermissionDenied(e)) throw e; // código em uso: sorteia outro
      }
    }
    throw new MatchError("unknown");
  }

  /**
   * Duas buscas ao mesmo tempo podem criar duas salas. Enquanto estiver sozinho,
   * o jogador se muda para uma sala pública mais antiga com vaga:
   * todo mundo converge para a mais antiga.
   */
  private async consolidate(joined: JoinedRoom): Promise<JoinedRoom> {
    let current = joined;
    for (let pass = 0; pass < this.passes; pass++) {
      await new Promise((r) => setTimeout(r, this.delay(pass)));
      const mine = await this.room(current.roomId);
      if (!mine || mine.visibility !== "public" || mine.status !== "open") return current;
      if (mine.seats.some((u) => u !== this.uid())) return current; // já tem companhia: fica

      const moved = await this.joinOldestOpen(mine);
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
    const room = await this.room(current.roomId);
    const seat = room ? seatOf(room, uid) : null;
    const character = room ? (CATS.find((c) => room.slots[c] === uid) ?? null) : current.character;
    // userRoom só sai se ainda apontar para esta sala (pode já ser a sala nova, ao trocar de sala).
    const userRoom = (await get(ref(this.db, `userRoom/${uid}`))).val();
    await update(ref(this.db), {
      ...(seat !== null ? { [`rooms/${current.roomId}/seats/${seat}`]: null } : {}),
      ...(character ? { [`rooms/${current.roomId}/slots/${character}`]: null } : {}),
      [`roomPlayers/${current.roomId}/${uid}`]: null,
      [`roomPos/${current.roomId}/${uid}`]: null,
      ...(userRoom === current.roomId ? { [`userRoom/${uid}`]: null } : {}),
    });
    await this.disarmDisconnect({ ...current, character }, seat, userRoom === current.roomId);
  }

  /** Último a sair apaga a sala e o código. Devolve true se apagou. */
  private async deleteRoomIfAlone(current: JoinedRoom): Promise<boolean> {
    const uid = this.uid();
    const room = await this.room(current.roomId);
    if (room && (room.seats.some((u) => u !== uid) || CATS.some((c) => room.slots[c] && room.slots[c] !== uid))) return false;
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
    const seat = room ? seatOf(room, uid) : null;
    await this.disarmDisconnect(current, seat, userRoom === current.roomId);
    return true;
  }

  /** Se a conexão cair, o servidor libera a vaga e o gato sozinho. Sem `seat`, procura a vaga na sala. */
  private async armDisconnect(j: JoinedRoom, seat?: string | null): Promise<void> {
    const uid = this.uid();
    const s = seat !== undefined ? seat : await this.room(j.roomId).then((r) => (r ? seatOf(r, uid) : null));
    await Promise.all(this.disconnectPaths(j, uid, s).map((p) => onDisconnect(ref(this.db, p)).remove()));
  }

  /** Cancela a limpeza automática da sala `j`. userRoom só é cancelado ao sair de vez (não ao mudar de sala). */
  private async disarmDisconnect(j: JoinedRoom, seat: string | null, includeUserRoom = false): Promise<void> {
    const uid = this.uid();
    const paths = this.disconnectPaths(j, uid, seat).filter((p) => includeUserRoom || !p.startsWith("userRoom/"));
    await Promise.all(paths.map((p) => onDisconnect(ref(this.db, p)).cancel()));
  }

  private disconnectPaths(j: JoinedRoom, uid: string, seat: string | null): string[] {
    return [
      ...(seat !== null ? [`rooms/${j.roomId}/seats/${seat}`] : []),
      ...(j.character ? [`rooms/${j.roomId}/slots/${j.character}`] : []),
      `roomPlayers/${j.roomId}/${uid}`,
      `roomPos/${j.roomId}/${uid}`,
      `userRoom/${uid}`,
    ];
  }
}
