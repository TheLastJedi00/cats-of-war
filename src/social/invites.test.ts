import { describe, expect, it } from "vitest";
import { INVITE_TTL_MS, activeInvites, expiredInvites, inviteText, isInviteValid } from "./invites";
import type { RoomInvite } from "./FriendsService";

const inv = (from: string, createdAt: number, code = "KTZQ"): RoomInvite => ({ from, fromName: from, to: "me", roomId: `r-${code}`, code, createdAt });

describe("convites (spec 022)", () => {
  it("valem 2 minutos", () => {
    expect(INVITE_TTL_MS).toBe(120_000);
    expect(isInviteValid(inv("a", 0), 119_999)).toBe(true);
    expect(isInviteValid(inv("a", 0), 120_000)).toBe(false);
  });

  it("ativos: só os válidos, o mais recente primeiro", () => {
    const now = 200_000;
    const list = [inv("a", 100_000), inv("b", 150_000), inv("c", 10_000)];
    expect(activeInvites(list, now).map((i) => i.from)).toEqual(["b", "a"]);
    expect(expiredInvites(list, now).map((i) => i.from)).toEqual(["c"]);
  });

  it("um novo do mesmo amigo substitui o anterior", () => {
    const list = [inv("a", 100_000, "KTZQ"), inv("a", 150_000, "WXYZ")];
    expect(activeInvites(list, 160_000).map((i) => i.code)).toEqual(["WXYZ"]);
  });

  it("texto do aviso", () => {
    expect(inviteText(inv("gato2", 0))).toBe("gato2 chamou você para a sala KTZQ");
  });
});
