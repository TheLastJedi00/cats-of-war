import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyStats, type PlayerStats, type PlayerStatsService } from "../stats/PlayerStatsService";

const played: string[] = [];
vi.mock("./uiSound", async (orig) => ({
  ...(await orig<typeof import("./uiSound")>()),
  playUiSound: (id: string) => (played.push(id), null),
}));
const { openPlayerProfile } = await import("./PlayerProfileModal");

const ME: PlayerStats = {
  soloPoints: 420,
  multiPoints: 1240,
  kills: 812,
  faints: 37,
  medals: { alpha: 5, muralha: 3, acrobata: 0, chinelo: 7, intocavel: 1, critico: 2, caos: 0 },
};

/** Serviço de mentira: guarda o callback para o teste empurrar valores. */
function fakeService(initial: PlayerStats | null) {
  let push: (s: PlayerStats | null) => void = () => {};
  const off = vi.fn();
  const svc: PlayerStatsService = {
    current: () => initial ?? emptyStats(),
    watch: (_uid, cb) => {
      push = cb;
      cb(initial);
      return off;
    },
    recordMatch: async () => emptyStats(),
  };
  return { svc, off, push: (s: PlayerStats | null) => push(s) };
}

const panel = () => document.querySelector<HTMLElement>(".overlay__panel.profile");
const press = (key: string) => document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));

afterEach(() => {
  played.length = 0;
  document.body.innerHTML = "";
});

describe("PlayerProfileModal (spec 025)", () => {
  it("mostra as duas patentes, com a de mais pontos em destaque", () => {
    const { svc } = fakeService(ME);
    openPlayerProfile({ uid: "eu", username: "theo_gato" }, svc);
    const tracks = [...panel()!.querySelectorAll(".profile__track")];
    expect(tracks.map((t) => t.querySelector(".profile__queue")?.firstChild?.textContent)).toEqual(["MULTIPLAYER", "SOLO"]);
    expect(tracks[0].classList.contains("is-featured")).toBe(true);
    expect(tracks[1].classList.contains("is-featured")).toBe(false);
    expect(tracks[0].textContent).toContain("Sentinela da Janela");
    expect(tracks[0].textContent).toContain("1.240 / 1.600 pts");
    expect(tracks[1].textContent).toContain("Gato de Apartamento");
    expect(panel()!.textContent).toContain("SEU PERFIL");
  });

  it("mostra baratas derrotadas e desmaios", () => {
    const { svc } = fakeService(ME);
    openPlayerProfile({ uid: "eu", username: "theo_gato" }, svc);
    const stats = panel()!.querySelectorAll(".profile__stat");
    expect(stats[0].textContent).toContain("812");
    expect(stats[0].textContent).toContain("Baratas derrotadas");
    expect(stats[1].textContent).toContain("37");
    expect(stats[1].textContent).toContain("Desmaios");
  });

  it("lista as 7 medalhas com contador e apaga as zeradas", () => {
    const { svc } = fakeService(ME);
    openPlayerProfile({ uid: "eu", username: "theo_gato" }, svc);
    const medals = [...panel()!.querySelectorAll<HTMLElement>(".profile__medal")];
    expect(medals).toHaveLength(7);
    expect(medals[0].textContent).toContain("Gato Alfa");
    expect(medals[0].querySelector(".profile__medal-n")?.textContent).toBe("×5");
    expect(medals[0].title).toContain("1º lugar no pódio Multiplayer");
    expect(medals.filter((m) => m.classList.contains("is-empty")).map((m) => m.querySelector(".profile__medal-name")?.textContent)).toEqual([
      "Acrobata da Sala",
      "Agente do Caos",
    ]);
  });

  it("amigo mostra a presença", () => {
    const { svc } = fakeService(ME);
    openPlayerProfile({ uid: "bia", username: "bia_nezuko", presence: "match" }, svc);
    expect(panel()!.textContent).toContain("PERFIL DO AMIGO");
    expect(panel()!.querySelector(".profile__presence")?.textContent).toBe("Em partida");
  });

  it("mostra carregando até os dados chegarem", () => {
    const { svc, push } = fakeService(null);
    openPlayerProfile({ uid: "bia", username: "bia_nezuko", presence: "online" }, svc);
    expect(panel()!.querySelector(".profile__loading")).not.toBeNull();
    push(ME);
    expect(panel()!.querySelector(".profile__loading")).toBeNull();
    expect(panel()!.querySelectorAll(".profile__medal")).toHaveLength(7);
  });

  it("amigo sem resumo aparece zerado, sem erro", () => {
    const { svc } = fakeService(emptyStats());
    openPlayerProfile({ uid: "rafa", username: "novato_rafa", presence: "offline" }, svc);
    expect(panel()!.textContent).toContain("Filhote de Caixa");
    expect(panel()!.textContent).toContain("0 / 300 pts");
    expect(panel()!.querySelectorAll(".profile__medal.is-empty")).toHaveLength(7);
  });

  it("Esc fecha, para de ouvir e devolve o foco a quem abriu", () => {
    const opener = document.body.appendChild(document.createElement("button"));
    opener.focus();
    const { svc, off } = fakeService(ME);
    openPlayerProfile({ uid: "eu", username: "theo_gato" }, svc);
    press("Escape");
    expect(panel()).toBeNull();
    expect(off).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(opener);
    expect(played).toEqual(["ui_back"]);
  });

  it("clique no fundo fecha; clique no painel não", () => {
    const { svc, off } = fakeService(ME);
    openPlayerProfile({ uid: "eu", username: "theo_gato" }, svc);
    panel()!.click();
    expect(panel()).not.toBeNull();
    document.querySelector<HTMLElement>(".overlay")!.click();
    expect(panel()).toBeNull();
    expect(off).toHaveBeenCalledTimes(1);
  });

  it("botão Fechar fecha uma vez só", () => {
    const { svc, off } = fakeService(ME);
    const m = openPlayerProfile({ uid: "eu", username: "theo_gato" }, svc);
    const btn = [...panel()!.querySelectorAll("button")].find((b) => b.textContent === "Fechar")!;
    expect(btn.dataset.sfx).toBe("back");
    btn.click();
    m.close();
    expect(panel()).toBeNull();
    expect(off).toHaveBeenCalledTimes(1);
  });

  it("abre no topo, com o foco no Fechar", async () => {
    const { svc } = fakeService(ME);
    openPlayerProfile({ uid: "eu", username: "theo_gato" }, svc);
    const p = panel()!;
    p.scrollTop = 200;
    await Promise.resolve();
    await Promise.resolve();
    expect(p.scrollTop).toBe(0);
    expect(document.activeElement?.textContent).toBe("Fechar");
  });
});
