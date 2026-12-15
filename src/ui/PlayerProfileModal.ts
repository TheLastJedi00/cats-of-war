import type { RankQueue } from "../match/ranks";
import { rankProgress } from "../match/ranks";
import type { PresenceState } from "../social/FriendsService";
import { PRESENCE_LABEL } from "../social/friendRules";
import {
  MEDAL_DEFS,
  featuredRank,
  pointsOf,
  progressText,
  type PlayerStats,
  type PlayerStatsService,
} from "../stats/PlayerStatsService";
import { Button } from "./Button";
import { h } from "./dom";
import { Overlay } from "./Overlay";
import { PixelIcon, RankIcon } from "./RankBadge";
import { playUiSound } from "./uiSound";

export interface ProfileTarget {
  uid: string;
  username: string;
  /** Só para amigos: estado de presença no momento em que o card foi clicado. */
  presence?: PresenceState;
}

const fmt = (n: number) => n.toLocaleString("pt-BR");
const QUEUE_LABEL: Record<RankQueue, string> = { multi: "MULTIPLAYER", solo: "SOLO" };

/** Barra de progresso da patente (mesmo visual da tela de resultado, sem o ganho). */
export function RankMeter(points: number, label: string): HTMLElement {
  const p = rankProgress(points);
  return h(
    "span",
    {
      class: "rank-meter",
      role: "progressbar",
      "aria-label": label,
      "aria-valuenow": String(p.pct),
      "aria-valuemin": "0",
      "aria-valuemax": "100",
    },
    h("i", { style: `width:${p.pct}%` }),
  );
}

function track(s: PlayerStats, queue: RankQueue, featured: boolean): HTMLElement {
  const points = pointsOf(s, queue);
  const p = rankProgress(points);
  return h(
    "div",
    { class: `profile__track${featured ? " is-featured" : ""}` },
    h(
      "span",
      { class: "profile__queue" },
      QUEUE_LABEL[queue],
      featured ? h("b", {}, "EM DESTAQUE") : "",
    ),
    RankIcon(p.current.id, 40),
    h("strong", { class: "profile__rank", style: `color:${p.current.color}` }, p.current.name),
    RankMeter(points, `Progresso ${QUEUE_LABEL[queue]}`),
    h("span", { class: "profile__pts" }, progressText(p)),
  );
}

function body(s: PlayerStats): HTMLElement[] {
  const feat = featuredRank(s).queue;
  const stat = (glyph: "roach" | "faint", value: number, label: string) =>
    h("div", { class: "profile__stat" }, PixelIcon(glyph, 32), h("b", {}, fmt(value)), h("span", {}, label));
  const medals = MEDAL_DEFS.map((m) => {
    const n = s.medals[m.id];
    return h(
      "div",
      {
        class: `profile__medal${n ? "" : " is-empty"}${m.id === "alpha" ? " is-alpha" : ""}`,
        tabindex: "0",
        title: `${m.name}: ${m.criteria}`,
        "aria-label": `${m.name}, ${n} ${n === 1 ? "vez" : "vezes"}. ${m.criteria}`,
      },
      h("span", { class: "profile__medal-n" }, `×${n}`),
      PixelIcon(m.glyph, 36),
      h("span", { class: "profile__medal-name" }, m.name),
      h("span", { class: "profile__medal-crit" }, m.criteria),
    );
  });
  return [
    h(
      "section",
      { class: "profile__sec", "aria-label": "Patentes" },
      h("h3", {}, "PATENTES"),
      h("div", { class: "profile__tracks" }, track(s, "multi", feat === "multi"), track(s, "solo", feat === "solo")),
    ),
    h(
      "section",
      { class: "profile__sec", "aria-label": "Combate" },
      h("h3", {}, "COMBATE"),
      h("div", { class: "profile__stats" }, stat("roach", s.kills, "Baratas derrotadas"), stat("faint", s.faints, "Desmaios")),
    ),
    h(
      "section",
      { class: "profile__sec", "aria-label": "Medalhas de destaque" },
      h("h3", {}, "MEDALHAS DE DESTAQUE"),
      h("div", { class: "profile__medals" }, ...medals),
    ),
  ];
}

const loading = () =>
  h(
    "div",
    { class: "profile__loading", role: "status" },
    h("span", { class: "profile__dots", "aria-hidden": "true" }, h("i"), h("i"), h("i")),
    "Carregando perfil…",
  );

/**
 * Modal de detalhes do jogador (spec 025): as duas patentes, baratas derrotadas, desmaios
 * e as 7 medalhas. Aberto pelo botão de perfil do menu e pelo card de cada amigo.
 * Fecha no botão, no Esc e no fundo; o foco volta para quem abriu.
 */
export function openPlayerProfile(target: ProfileTarget, service: PlayerStatsService): { close(): void } {
  const friend = target.presence !== undefined;
  const content = h("div", { class: "profile__body", "aria-live": "polite" }, loading());
  const head = h(
    "header",
    { class: "profile__head" },
    h(
      "div",
      {},
      h("span", { class: "profile__kicker" }, friend ? "PERFIL DO AMIGO" : "SEU PERFIL"),
      h("h2", { class: "profile__name" }, target.username),
    ),
    friend ? h("span", { class: `profile__presence is-${target.presence}` }, PRESENCE_LABEL[target.presence!]) : "",
  );

  let closed = false;
  let off: () => void = () => {};
  const close = () => {
    if (closed) return;
    closed = true;
    off();
    handle.close();
  };
  const closeBtn = Button({ label: "Fechar", variant: "secondary", sfx: "back", onClick: close });
  const handle = Overlay(`Perfil de ${target.username}`, [head, content, h("footer", { class: "profile__foot" }, closeBtn)], close);
  handle.panel.classList.add("profile");
  // O Overlay foca o primeiro botão (Fechar, no rodapé); sem isto o painel abriria rolado até o fim.
  queueMicrotask(() => {
    closeBtn.focus({ preventScroll: true });
    handle.panel.scrollTop = 0;
  });
  handle.el.addEventListener("click", (e) => {
    if (e.target !== handle.el) return;
    playUiSound("ui_back");
    close();
  });

  off = service.watch(target.uid, (s) => {
    if (closed) return;
    content.replaceChildren(...(s ? body(s) : [loading()]));
  });

  return { close };
}
