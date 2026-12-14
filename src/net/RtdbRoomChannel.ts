import { onChildAdded, onChildChanged, onChildRemoved, onValue, ref, set, type Database } from "firebase/database";
import { ANIM_IDS, type AnimId } from "../data/characters";
import { isCat } from "./MatchService";
import type { PosUpdate, RoomChannel, RoomMember, RoomPlayer } from "./RoomChannel";
import { toRoomSummary } from "./RtdbMatchService";

function toPos(v: Record<string, unknown> | null): PosUpdate | null {
  if (!v) return null;
  const anim = ANIM_IDS.includes(v.anim as AnimId) ? (v.anim as AnimId) : "stand";
  const level = v.level === 1 || v.level === 2 ? v.level : 0;
  const pos: PosUpdate = { x: Number(v.x), y: Number(v.y), vx: Number(v.vx), vy: Number(v.vy), z: Number(v.z) || 0, anim, seq: Number(v.seq), level, hidden: v.hidden === true };
  if (typeof v.hp === "number") pos.hp = v.hp;
  return pos;
}

/** RoomChannel no Realtime Database: rooms/{id}, roomPlayers/{id} e roomPos/{id}. */
export class RtdbRoomChannel implements RoomChannel {
  private unsubs: (() => void)[] = [];

  constructor(
    private readonly db: Database,
    readonly roomId: string,
    private readonly myUid: string,
  ) {}

  onRoom(cb: Parameters<RoomChannel["onRoom"]>[0]): () => void {
    return this.track(
      onValue(
        ref(this.db, `rooms/${this.roomId}`),
        (snap) => cb(toRoomSummary(this.roomId, snap.val())),
        () => cb(null),
      ),
    );
  }

  onPlayers(cb: Parameters<RoomChannel["onPlayers"]>[0]): () => void {
    return this.onMembers((members) => cb(members.filter((m): m is RoomPlayer => m.character !== null)));
  }

  onMembers(cb: Parameters<RoomChannel["onMembers"]>[0]): () => void {
    return this.track(
      onValue(
        ref(this.db, `roomPlayers/${this.roomId}`),
        (snap) => {
          const members: RoomMember[] = [];
          snap.forEach((child) => {
            const v = child.val() as Record<string, unknown>;
            members.push({
              uid: child.key!,
              username: String(v.username ?? ""),
              character: isCat(v.character) ? v.character : null,
              ready: v.ready === true,
              joinedAt: Number(v.joinedAt ?? 0),
            });
          });
          cb(members.sort((a, b) => a.joinedAt - b.joinedAt));
        },
        // Sem permissão = o jogador não está mais na sala.
        () => cb([]),
      ),
    );
  }

  onPosition(cb: Parameters<RoomChannel["onPosition"]>[0]): () => void {
    const posRef = ref(this.db, `roomPos/${this.roomId}`);
    const emit = (key: string | null, v: unknown) => {
      if (key && key !== this.myUid) cb(key, toPos(v as Record<string, unknown> | null));
    };
    const offs = [
      onChildAdded(posRef, (s) => emit(s.key, s.val()), () => {}),
      onChildChanged(posRef, (s) => emit(s.key, s.val()), () => {}),
      onChildRemoved(posRef, (s) => emit(s.key, null), () => {}),
    ];
    return this.track(() => offs.forEach((off) => off()));
  }

  async sendPosition(pos: PosUpdate): Promise<void> {
    await set(ref(this.db, `roomPos/${this.roomId}/${this.myUid}`), {
      x: Math.round(pos.x * 10) / 10,
      y: Math.round(pos.y * 10) / 10,
      vx: Math.round(pos.vx),
      vy: Math.round(pos.vy),
      z: Math.min(32, Math.max(0, Math.round((pos.z ?? 0) * 10) / 10)),
      anim: pos.anim,
      seq: pos.seq,
      level: pos.level ?? 0,
      hidden: pos.hidden ?? false,
      ...(pos.hp !== undefined ? { hp: Math.max(0, Math.ceil(pos.hp)) } : {}),
    });
  }

  close(): void {
    this.unsubs.splice(0).forEach((off) => off());
  }

  private track(off: () => void): () => void {
    this.unsubs.push(off);
    return () => {
      off();
      this.unsubs = this.unsubs.filter((o) => o !== off);
    };
  }
}
