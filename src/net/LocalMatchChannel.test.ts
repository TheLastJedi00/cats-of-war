import { describe, expect, it } from "vitest";
import { makePlan } from "../match/night";
import { LocalMatchChannel } from "./LocalMatchChannel";

describe("partida sem rede (noite solo)", () => {
  it("itens da Coraline (spec 027): aparecem, são comidos uma vez e saem do chão", async () => {
    const ch = new LocalMatchChannel();
    const seen: [string, string | null | undefined][] = [];
    ch.onItems((id, i) => seen.push([id, i ? (i.by ?? "chão") : null]));
    ch.sendItem({ id: "i1", k: "petisco", v: 0, x: 1, y: 2, l: 0, t: 3 });
    expect(await ch.takeItem("i1")).toBe(true);
    expect(await ch.takeItem("i1")).toBe(false);
    ch.removeItem("i1");
    expect(seen).toEqual([
      ["i1", "chão"],
      ["i1", "local"],
      ["i1", null],
    ]);
  });

  it("o jogador vira o anfitrião e o plano é gravado uma vez", async () => {
    const ch = new LocalMatchChannel();
    const hosts: (string | null)[] = [];
    ch.onHost((h) => hosts.push(h));
    expect(await ch.claimHost()).toBe(true);
    expect(hosts).toEqual([null, "local"]);
    await ch.setPlan(makePlan(1));
    await ch.setPlan(makePlan(2));
    let seed = 0;
    ch.onPlan((p) => (seed = p?.seed ?? 0));
    expect(seed).toBe(1);
  });

  it("baratas publicadas chegam ao desenho e ficam para retomar", async () => {
    const ch = new LocalMatchChannel();
    const seen: [string, boolean][] = [];
    ch.onRoach((id, s) => seen.push([id, !!s]));
    const snap = { x: 1, y: 2, l: 0 as const, s: "wander" as const, h: 60, f: 1 as const };
    await ch.sendRoaches({ t: 11, set: { a: snap, b: snap }, removed: [] });
    await ch.sendRoaches({ t: 12, set: {}, removed: ["a"] });
    expect(seen).toEqual([
      ["a", true],
      ["b", true],
      ["a", false],
    ]);
    expect(await ch.loadRoaches()).toEqual({ t: 12, roaches: { b: snap } });
  });

  it("ações vão para o anfitrião e ataques no próprio gato voltam", () => {
    const ch = new LocalMatchChannel();
    const acts: string[] = [];
    const bites: string[] = [];
    ch.onActions((a) => acts.push(a.type));
    ch.onBites((b) => bites.push(b.kind));
    ch.sendAction({ type: "faint", uid: "local", cat: "chico" });
    ch.sendBite({ to: "local", roach: "r", kind: "bite", base: 10 });
    ch.sendBite({ to: "outro", roach: "r", kind: "bite", base: 10 });
    expect(acts).toEqual(["faint"]);
    expect(bites).toEqual(["bite"]);
  });

  it("fim da noite avisa quem escuta", async () => {
    const ch = new LocalMatchChannel();
    const ends: boolean[] = [];
    ch.onEnded((e) => ends.push(e));
    await ch.end();
    expect(ends).toEqual([false, true]);
  });

  it("sendSfx/onSfx são no-op no modo solo", () => {
    const ch = new LocalMatchChannel();
    const got: string[] = [];
    const off = ch.onSfx((e) => got.push(e.s));
    ch.sendSfx("atk_patada", 1);
    off();
    expect(got).toEqual([]);
  });
});
