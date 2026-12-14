import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { CatId } from "../../src/net/MatchService";
import { RtdbMatchService } from "../../src/net/RtdbMatchService";
import { clearDatabase, readAsAdmin, verifiedClient, type EmulatorClient } from "../helpers/emulator-app";

const clients: EmulatorClient[] = [];

async function matcher(name: string): Promise<RtdbMatchService> {
  const c = await verifiedClient(name);
  clients.push(c);
  // Passadas curtas para o teste não demorar; no app são ~0,7–1,2 s.
  return new RtdbMatchService(c.database, c.auth, { consolidatePasses: 4, consolidateDelay: () => 150 + Math.random() * 250 });
}

beforeEach(async () => {
  await clearDatabase();
});

afterEach(async () => {
  await Promise.all(clients.splice(0).map((c) => c.close()));
});

describe("busca rápida simultânea", () => {
  it("3 jogadores buscando ao mesmo tempo terminam na mesma sala e travam 3 gatos diferentes", async () => {
    const cats: CatId[] = ["chico", "nezuko", "neskau"];
    const matchers = await Promise.all(["Alice", "Bob", "Carol"].map(matcher));

    const entered = await Promise.all(matchers.map((m) => m.quickMatch()));
    const rooms = await Promise.all(matchers.map((m, i) => m.pickCharacter(entered[i], cats[i])));

    const ids = new Set(rooms.map((r) => r.roomId));
    expect(ids.size).toBe(1);
    const [roomId] = ids;
    const slots = await readAsAdmin<Record<string, string>>(`rooms/${roomId}/slots`);
    expect(Object.keys(slots).sort()).toEqual([...cats].sort());
    // As salas criadas no meio do caminho foram apagadas.
    expect(Object.keys((await readAsAdmin<Record<string, unknown>>("rooms")) ?? {})).toEqual([roomId]);
  });

  it("repete a disputa várias vezes sem deixar sala duplicada", async () => {
    for (let round = 0; round < 5; round++) {
      await clearDatabase();
      const matchers = await Promise.all([`A${round}x`, `B${round}x`, `C${round}x`].map(matcher));
      const rooms = await Promise.all(matchers.map((m) => m.quickMatch()));
      expect(new Set(rooms.map((r) => r.roomId)).size).toBe(1);
      expect(Object.keys(await readAsAdmin<Record<string, string>>(`rooms/${rooms[0].roomId}/seats`))).toHaveLength(3);
      await Promise.all(clients.splice(0).map((c) => c.close()));
    }
  }, 60_000);
});
