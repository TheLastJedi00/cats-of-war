import { afterEach, describe, expect, it, vi } from "vitest";
import type { Friend, FriendsService, PresenceState } from "../social/FriendsService";
import { emptyStats, type PlayerStats } from "../stats/PlayerStatsService";

const FRIENDS: Friend[] = [
  { uid: "bia", username: "bia_nezuko" },
  { uid: "rafa", username: "novato_rafa" },
];
const PRESENCE: Record<string, PresenceState> = { bia: "match", rafa: "offline" };
const STATS: Record<string, PlayerStats> = { bia: { ...emptyStats(), soloPoints: 300, multiPoints: 2950 } };

const noop = () => () => {};
const fakeFriends = {
  onFriends: (cb: (f: Friend[]) => void) => (cb(FRIENDS), () => {}),
  onPresence: (uid: string, cb: (s: PresenceState) => void) => (cb(PRESENCE[uid]), () => {}),
  onIncoming: noop,
  onOutgoing: noop,
  onInvites: noop,
} as unknown as FriendsService;

const opened: unknown[] = [];
vi.mock("../auth", () => ({ auth: { user: () => ({ id: "eu", username: "theo_gato" }) } }));
vi.mock("../social", async (orig) => ({ ...(await orig<typeof import("../social")>()), friends: fakeFriends }));
vi.mock("../stats", async (orig) => ({
  ...(await orig<typeof import("../stats")>()),
  playerStats: {
    current: () => emptyStats(),
    watch: (uid: string, cb: (s: PlayerStats | null) => void) => (cb(STATS[uid] ?? emptyStats()), () => {}),
    recordMatch: async () => emptyStats(),
  },
}));
vi.mock("../ui/PlayerProfileModal", () => ({
  openPlayerProfile: (target: unknown) => (opened.push(target), { close: () => {} }),
}));

const { friendsScreen } = await import("./friends");

afterEach(() => {
  opened.length = 0;
  document.body.innerHTML = "";
});

function mount(): HTMLElement {
  const root = document.body.appendChild(document.createElement("div"));
  friendsScreen(root, { path: "/friends", params: {} } as never);
  return root;
}

describe("Amigos: card com patente (spec 025)", () => {
  it("cada amigo vira um botão com patente em destaque e presença", () => {
    const root = mount();
    const cards = [...root.querySelectorAll<HTMLButtonElement>("button.friends__card-btn")];
    expect(cards).toHaveLength(2);
    const bia = cards.find((c) => c.textContent?.includes("bia_nezuko"))!;
    expect(bia.querySelector(".friends__rank")?.textContent).toBe("Terror das 3 da Manhã");
    expect(bia.querySelector(".friends__state")?.textContent).toBe("Em partida");
    expect(bia.querySelector("svg")).not.toBeNull();
    const rafa = cards.find((c) => c.textContent?.includes("novato_rafa"))!;
    expect(rafa.querySelector(".friends__rank")?.textContent).toBe("Filhote de Caixa");
  });

  it("Remover fica fora do card, como irmão dentro da linha", () => {
    const root = mount();
    const row = root.querySelector<HTMLElement>("li.friends__row--card")!;
    const remove = [...row.querySelectorAll("button")].find((b) => b.textContent === "Remover")!;
    expect(remove.closest(".friends__card-btn")).toBeNull();
    expect(remove.closest("li")).toBe(row);
    remove.click();
    expect(opened).toEqual([]);
  });

  it("clicar no card abre o perfil daquele amigo", () => {
    const root = mount();
    const bia = [...root.querySelectorAll<HTMLButtonElement>("button.friends__card-btn")].find((c) => c.textContent?.includes("bia_nezuko"))!;
    bia.click();
    expect(opened).toEqual([{ uid: "bia", username: "bia_nezuko", presence: "match" }]);
  });
});
