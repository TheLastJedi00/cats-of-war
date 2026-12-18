import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makePlan } from "../../src/match/night";
import { emptyCatStats, type ScoreJSON } from "../../src/match/score";
import type { RoachSnap, SimAction, Bite } from "../../src/match/sim";
import type { NetItem, NetMess, NetSfx } from "../../src/net/MatchChannel";
import { RtdbMatchChannel } from "../../src/net/RtdbMatchChannel";
import { RtdbMatchService } from "../../src/net/RtdbMatchService";
import { clearDatabase, verifiedClient, type EmulatorClient } from "../helpers/emulator-app";
import { createWith, joinWith } from "../helpers/match-helpers";

const clients: EmulatorClient[] = [];
const channels: RtdbMatchChannel[] = [];

async function player(name: string) {
  const c = await verifiedClient(name);
  clients.push(c);
  return { ...c, match: new RtdbMatchService(c.database, c.auth, { consolidatePasses: 0 }) };
}
type Player = Awaited<ReturnType<typeof player>>;

function channel(p: Player, roomId: string): RtdbMatchChannel {
  const ch = new RtdbMatchChannel(p.database, roomId, p.uid, () => 12.34);
  channels.push(ch);
  return ch;
}

/** Espera o próximo valor que satisfaz `ok`. */
function next<T>(subscribe: (cb: (v: T) => void) => () => void, ok: (v: T) => boolean = () => true, ms = 5000): Promise<T> {
  return new Promise((resolve, reject) => {
    let off = () => {};
    const timer = setTimeout(() => {
      off();
      reject(new Error("tempo esgotado"));
    }, ms);
    off = subscribe((v) => {
      if (!ok(v)) return;
      clearTimeout(timer);
      queueMicrotask(() => off());
      resolve(v);
    });
  });
}

const roach = (o: Partial<RoachSnap> = {}): RoachSnap => ({ x: 100, y: 200, l: 0, s: "wander", h: 60, f: 1, ...o });

async function room() {
  const alice = await player("Alice");
  const bob = await player("Bob");
  const r = await createWith(alice.match, "chico");
  await joinWith(bob.match, r.code, "nezuko");
  return { alice, bob, roomId: r.roomId, a: channel(alice, r.roomId), b: channel(bob, r.roomId) };
}

beforeEach(async () => {
  await clearDatabase();
});

afterEach(async () => {
  channels.splice(0).forEach((c) => c.close());
  await Promise.all(clients.splice(0).map((c) => c.close()));
});

describe("RtdbMatchChannel", () => {
  it("um anfitrião por vez; quem está na sala não perde a vaga", async () => {
    const { alice, bob, a, b } = await room();
    const members = [alice.uid, bob.uid];
    expect(await a.claimHost(members)).toBe(true);
    expect(await b.claimHost(members)).toBe(false);
    expect(await next<string | null>((cb) => b.onHost(cb), (h) => h !== null)).toBe(alice.uid);
  });

  it("se o anfitrião sai, outro assume", async () => {
    const { alice, bob, a, b, roomId } = await room();
    await a.claimHost([alice.uid, bob.uid]);
    await alice.match.leave({ roomId, code: "", character: "chico" });
    expect(await b.claimHost([bob.uid])).toBe(true);
  });

  it("plano, baratas e placar do anfitrião chegam aos outros", async () => {
    const { alice, bob, a, b } = await room();
    await a.claimHost([alice.uid, bob.uid]);
    const plan = makePlan(9);
    await a.setPlan(plan);
    expect(await next((cb) => b.onPlan(cb), (p) => p !== null)).toEqual(plan);

    const seen = next<[string, RoachSnap | null]>((cb) => b.onRoach((id, s) => cb([id, s])));
    await a.sendRoaches({ t: 11.2, set: { "h0-porta-0": roach({ s: "windup", ax: 1, ay: 2, bx: 3, by: 4 }) }, removed: [] });
    expect(await seen).toEqual(["h0-porta-0", roach({ s: "windup", ax: 1, ay: 2, bx: 3, by: 4 })]);

    const gone = next<[string, RoachSnap | null]>((cb) => b.onRoach((id, s) => cb([id, s])), ([, s]) => s === null);
    await a.sendRoaches({ t: 11.4, set: {}, removed: ["h0-porta-0"] });
    expect(await gone).toEqual(["h0-porta-0", null]);
    expect(await b.loadRoaches()).toEqual({ t: 11.4, roaches: {} });

    await a.sendScore({ killed: 1, byCat: { chico: { ...emptyCatStats(), killed: 1, damage: 60 }, nezuko: emptyCatStats(), neskau: emptyCatStats(), cabral: emptyCatStats(), coraline: emptyCatStats() } });
    expect((await next<ScoreJSON | null>((cb) => b.onScore(cb), (s) => s !== null))?.killed).toBe(1);
  });

  it("ação do jogador chega ao anfitrião uma vez; ataque chega ao gato certo", async () => {
    const { alice, bob, a, b } = await room();
    await a.claimHost([alice.uid, bob.uid]);
    const act = next<SimAction>((cb) => a.onActions(cb));
    b.sendAction({ type: "hit", uid: bob.uid, cat: "nezuko", roach: "h0-porta-0", dmg: 31.27 });
    expect(await act).toEqual({ type: "hit", uid: bob.uid, cat: "nezuko", roach: "h0-porta-0", dmg: 31.3, chinelo: false });

    const bite = next<Bite>((cb) => b.onBites(cb));
    a.sendBite({ to: bob.uid, roach: "h0-porta-0", kind: "charge", base: 18, dir: { x: 1, y: 0 }, knockback: 16 });
    expect(await bite).toEqual({ to: bob.uid, roach: "h0-porta-0", kind: "charge", base: 18, dir: { x: 1, y: 0 }, knockback: 16 });
  });

  it("spec 030: tier do plano, mariposa com o pó, Pó das Asas com tontura e pontos por mob", async () => {
    const { alice, bob, a, b } = await room();
    await a.claimHost([alice.uid, bob.uid]);
    const plan = makePlan(9, 3);
    await a.setPlan(plan);
    expect(await next((cb) => b.onPlan(cb), (p) => p !== null)).toEqual(plan);

    const moth = roach({ m: "mariposa", l: 2, s: "interrupted", h: 120, px: 10, py: 20, pl: 1, pt: 61.5 });
    const seen = next<[string, RoachSnap | null]>((cb) => b.onRoach((id, s) => cb([id, s])));
    await a.sendRoaches({ t: 61.6, set: { "h0-janela-m0": moth }, removed: [] });
    expect(await seen).toEqual(["h0-janela-m0", moth]);

    const bite = next<Bite>((cb) => b.onBites(cb));
    a.sendBite({ to: bob.uid, roach: "h0-janela-m0", kind: "dust", base: 0, stun: 1 });
    expect(await bite).toEqual({ to: bob.uid, roach: "h0-janela-m0", kind: "dust", base: 0, stun: 1 });

    await a.sendScore({ killed: 2, killPoints: 25, byMob: { barata: 1, mariposa: 1 }, byCat: {} as ScoreJSON["byCat"] });
    expect(await next<ScoreJSON | null>((cb) => b.onScore(cb), (s) => s !== null)).toMatchObject({ killPoints: 25, byMob: { barata: 1, mariposa: 1 } });
  });

  it("bagunça de um jogador chega aos outros (e não volta para quem fez)", async () => {
    const { a, b } = await room();
    const mine: NetMess[] = [];
    a.onMess((e) => mine.push(e));
    const got = next<NetMess>((cb) => b.onMess(cb));
    a.sendMess({ k: "tip", id: "cadeira-1", dir: -1, t: 20 });
    expect(await got).toMatchObject({ k: "tip", id: "cadeira-1", dir: -1, t: 20 });
    expect(mine).toEqual([]);
  });

  it("sons de um jogador chegam aos outros (e não voltam para quem disparou)", async () => {
    const { a, b } = await room();
    const mine: NetSfx[] = [];
    a.onSfx((e) => mine.push(e));
    const got = next<NetSfx>((cb) => b.onSfx(cb));
    a.sendSfx("atk_barrigada", 12.34);
    expect(await got).toMatchObject({ s: "atk_barrigada", t: 12.3 });
    expect(mine).toEqual([]);
  });

  it("itens da Coraline (spec 027): chegam a todos, só um come e quem largou tira do chão", async () => {
    const { a, b } = await room();
    const item = { id: "i1", k: "caca" as const, v: 2, x: 300, y: 200, l: 0 as const, t: 40 };
    const seenB = next<[string, NetItem | null]>((cb) => b.onItems((id, i) => cb([id, i])));
    const seenA = next<[string, NetItem | null]>((cb) => a.onItems((id, i) => cb([id, i])));
    a.sendItem(item);
    expect(await seenB).toEqual(["i1", { ...item, uid: a.uid }]);
    expect((await seenA)[1]).toMatchObject({ id: "i1" });
    const eaten = next<[string, NetItem | null]>((cb) => a.onItems((id, i) => cb([id, i])), ([, i]) => !!i?.by);
    expect(await b.takeItem("i1")).toBe(true);
    expect(await a.takeItem("i1")).toBe(false);
    expect((await eaten)[1]?.by).toBe(b.uid);
    const gone = next<[string, NetItem | null]>((cb) => b.onItems((id, i) => cb([id, i])), ([, i]) => i === null);
    a.removeItem("i1");
    expect(await gone).toEqual(["i1", null]);
  });

  it("fim da noite", async () => {
    const { alice, bob, a, b } = await room();
    await a.claimHost([alice.uid, bob.uid]);
    const ended = next<boolean>((cb) => b.onEnded(cb), (e) => e);
    await a.end();
    expect(await ended).toBe(true);
  });
});
