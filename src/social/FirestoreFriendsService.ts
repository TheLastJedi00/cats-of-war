import type { Auth } from "firebase/auth";
import type { Database } from "firebase/database";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type DocumentData,
  type Firestore,
  type QuerySnapshot,
} from "firebase/firestore";
import { watchPresence } from "../net/presence";
import { decideSend } from "./friendRules";
import {
  FriendError,
  type Friend,
  type FriendRequest,
  type FriendsService,
  type RoomInvite,
  type SendResult,
} from "./FriendsService";

function isPermissionDenied(e: unknown): boolean {
  return /permission[-_ ]denied/i.test(String((e as { code?: string })?.code ?? "") + String((e as Error)?.message ?? ""));
}

function wrap(e: unknown): FriendError {
  if (e instanceof FriendError) return e;
  if (/unavailable|network|offline/i.test(String((e as { code?: string })?.code ?? "") + String((e as Error)?.message ?? ""))) {
    return new FriendError("network");
  }
  return new FriendError("unknown");
}

/** Data do servidor em ms (pendente = estimativa local). */
const millis = (v: unknown): number => (v && typeof (v as { toMillis?: unknown }).toMillis === "function" ? (v as { toMillis(): number }).toMillis() : Date.now());

const rows = <T>(snap: QuerySnapshot<DocumentData>, map: (id: string, d: DocumentData) => T): T[] =>
  snap.docs.map((d) => map(d.id, d.data({ serverTimestamps: "estimate" })));

const toRequest = (_: string, d: DocumentData): FriendRequest => ({
  from: String(d.from),
  fromName: String(d.fromName),
  to: String(d.to),
  toName: String(d.toName),
  createdAt: millis(d.createdAt),
});

const toInvite = (_: string, d: DocumentData): RoomInvite => ({
  from: String(d.from),
  fromName: String(d.fromName),
  to: String(d.to),
  roomId: String(d.roomId),
  code: String(d.code),
  createdAt: millis(d.createdAt),
});

/**
 * Amigos e convites no Firestore (spec 022):
 * - friendRequests/{from}_{to}; aceitar grava users/{a}/friends/{b} e o espelho e apaga o pedido num batch;
 * - invites/{to}_{from}, só entre amigos;
 * - presença no Realtime Database (net/presence).
 */
export class FirestoreFriendsService implements FriendsService {
  private myName: string | null = null;

  constructor(
    private readonly fs: Firestore,
    private readonly db: Database,
    private readonly auth: Auth,
  ) {}

  async sendRequest(nickname: string): Promise<SendResult> {
    try {
      const nick = nickname.trim();
      const me = { uid: this.uid(), username: await this.username() };
      for (let attempt = 0; attempt < 2; attempt++) {
        const [target, friends, outgoing, incoming] = await Promise.all([
          this.uidOf(nick),
          getDocs(collection(this.fs, "users", me.uid, "friends")),
          getDocs(query(collection(this.fs, "friendRequests"), where("from", "==", me.uid))),
          getDocs(query(collection(this.fs, "friendRequests"), where("to", "==", me.uid))),
        ]);
        const incomingReqs = rows(incoming, toRequest);
        const decision = decideSend({
          nickname: nick,
          me,
          target,
          friends: friends.docs.map((d) => d.id),
          outgoing: rows(outgoing, toRequest).map((r) => r.to),
          incoming: incomingReqs.map((r) => r.from),
        });
        if ("error" in decision) throw new FriendError(decision.error, decision.detail);
        if (decision.action === "accept") {
          await this.accept(incomingReqs.find((r) => r.from === target)!);
          return { kind: "accepted", username: nick };
        }
        try {
          await setDoc(doc(this.fs, "friendRequests", `${me.uid}_${target}`), {
            from: me.uid,
            fromName: me.username,
            to: target,
            toName: nick,
            createdAt: serverTimestamp(),
          });
          return { kind: "sent", username: nick };
        } catch (e) {
          // O outro pediu no mesmo instante (ou viraram amigos): decide de novo com os dados novos.
          if (!isPermissionDenied(e) || attempt > 0) throw e;
        }
      }
      throw new FriendError("unknown");
    } catch (e) {
      throw wrap(e);
    }
  }

  async accept(req: FriendRequest): Promise<void> {
    try {
      const batch = writeBatch(this.fs);
      batch.set(doc(this.fs, "users", req.to, "friends", req.from), { username: req.fromName, since: serverTimestamp() });
      batch.set(doc(this.fs, "users", req.from, "friends", req.to), { username: req.toName, since: serverTimestamp() });
      batch.delete(doc(this.fs, "friendRequests", `${req.from}_${req.to}`));
      await batch.commit();
    } catch (e) {
      throw wrap(e);
    }
  }

  async dismissRequest(req: FriendRequest): Promise<void> {
    await deleteDoc(doc(this.fs, "friendRequests", `${req.from}_${req.to}`)).catch((e) => {
      throw wrap(e);
    });
  }

  async remove(friendUid: string): Promise<void> {
    const me = this.uid();
    const batch = writeBatch(this.fs);
    batch.delete(doc(this.fs, "users", me, "friends", friendUid));
    batch.delete(doc(this.fs, "users", friendUid, "friends", me));
    await batch.commit().catch((e) => {
      throw wrap(e);
    });
  }

  onFriends(cb: (friends: Friend[]) => void): () => void {
    return onSnapshot(
      collection(this.fs, "users", this.uid(), "friends"),
      (snap) => cb(rows(snap, (id, d) => ({ uid: id, username: String(d.username) }))),
      () => cb([]),
    );
  }

  onIncoming(cb: (reqs: FriendRequest[]) => void): () => void {
    return this.watch("friendRequests", "to", toRequest, cb);
  }

  onOutgoing(cb: (reqs: FriendRequest[]) => void): () => void {
    return this.watch("friendRequests", "from", toRequest, cb);
  }

  onInvites(cb: (invites: RoomInvite[]) => void): () => void {
    return this.watch("invites", "to", toInvite, cb);
  }

  async invite(friendUid: string, room: { roomId: string; code: string }): Promise<void> {
    const me = this.uid();
    await setDoc(doc(this.fs, "invites", `${friendUid}_${me}`), {
      from: me,
      fromName: await this.username(),
      to: friendUid,
      roomId: room.roomId,
      code: room.code,
      createdAt: serverTimestamp(),
    }).catch((e) => {
      throw wrap(e);
    });
  }

  async dismissInvite(inv: RoomInvite): Promise<void> {
    await deleteDoc(doc(this.fs, "invites", `${inv.to}_${inv.from}`)).catch(() => {});
  }

  onPresence(uid: string, cb: Parameters<FriendsService["onPresence"]>[1]): () => void {
    return watchPresence(this.db, uid, cb);
  }

  // ---------- internos ----------

  private uid(): string {
    const uid = this.auth.currentUser?.uid;
    if (!uid) throw new FriendError("unknown");
    return uid;
  }

  /** O próprio nickname (do perfil, que é fixo). */
  private async username(): Promise<string> {
    if (this.myName) return this.myName;
    const snap = await getDoc(doc(this.fs, "users", this.uid()));
    this.myName = String(snap.data()?.username ?? this.auth.currentUser?.displayName ?? "");
    return this.myName;
  }

  /** Dono do nickname (exato), ou null. */
  private async uidOf(nickname: string): Promise<string | null> {
    if (!/^[a-zA-Z0-9_]{3,16}$/.test(nickname)) return null;
    const snap = await getDoc(doc(this.fs, "usernames", nickname));
    return snap.exists() ? String(snap.data().uid) : null;
  }

  private watch<T>(col: string, field: "to" | "from", map: (id: string, d: DocumentData) => T, cb: (v: T[]) => void): () => void {
    return onSnapshot(
      query(collection(this.fs, col), where(field, "==", this.uid())),
      (snap) => cb(rows(snap, map)),
      () => cb([]),
    );
  }
}
