import { isMobUnlocked, mobsUnlockedAtRank, mobSpriteUrl } from "../data/mobs";
import type { RankQueue } from "../match/ranks";
import { RANKS, rankProgress } from "../match/ranks";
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

function track(s: PlayerStats, queue: RankQueue, featured: boolean, selected: boolean, onSelect: (q: RankQueue) => void): HTMLElement {
  const points = pointsOf(s, queue);
  const p = rankProgress(points);
  return h(
    "button",
    {
      class: `profile__track${featured ? " is-featured" : ""}`,
      type: "button",
      "aria-pressed": String(selected),
      "aria-controls": "rank-trail",
      onclick: () => onSelect(queue),
    },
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

/** Estado de cada patente na trilha. */
type TrailState = "is-done" | "is-current" | "is-next" | "is-locked";
const TRAIL_TAG: Record<TrailState, (tier: number) => string> = {
  "is-done": () => "✓ CONQUISTADA",
  "is-current": () => "● ATUAL",
  "is-next": () => "PRÓXIMA",
  "is-locked": (tier) => `TIER ${tier}`,
};
/** Quanto as setas andam, px (um card e a ligação). */
const TRAIL_STEP_PX = 170;

/**
 * Trilha horizontal de patentes (spec 030): as 7 patentes da fila escolhida, com a atual em
 * destaque, os pontos de cada meta e o mob que cada uma libera. Rola por swipe, roda,
 * trackpad e pelas setas; `center()` centraliza a patente atual.
 */
export function RankTrail(s: PlayerStats, queue: RankQueue): { el: HTMLElement; center(smooth?: boolean): void } {
  const points = pointsOf(s, queue);
  const p = rankProgress(points);
  const scroller = h("div", {
    class: "rank-trail__scroller",
    id: "rank-trail",
    role: "list",
    tabindex: "0",
    "aria-label": `Patentes ${QUEUE_LABEL[queue]}`,
  });
  RANKS.forEach((r, i) => {
    const state: TrailState =
      r.tier < p.current.tier ? "is-done" : r.tier === p.current.tier ? "is-current" : r.tier === p.current.tier + 1 ? "is-next" : "is-locked";
    if (i) scroller.append(h("span", { class: `rank-trail__link${r.tier <= p.current.tier ? " is-done" : ""}`, "aria-hidden": "true" }));
    const ptsText = state === "is-current" ? (p.next ? `Faltam ${fmt(p.next.minPoints - points)} pts` : "Patente máxima") : `${fmt(r.minPoints)} pts`;
    // O mob da 1ª patente (a barata) é de todo mundo: não vira selo.
    const unlocks = r.tier > 1 ? mobsUnlockedAtRank(r.id) : [];
    const step = h(
      "div",
      {
        class: `rank-trail__step ${state}`,
        role: "listitem",
        "aria-current": state === "is-current" ? "step" : undefined,
        "aria-label": `${r.name}, ${fmt(r.minPoints)} pontos${state === "is-current" ? ", patente atual" : ""}`,
      },
      h("span", { class: "rank-trail__tag" }, TRAIL_TAG[state](r.tier)),
      RankIcon(r.id, 40),
      h("span", { class: "rank-trail__name" }, r.name),
      state === "is-current" && p.next ? RankMeter(points, "Progresso na patente") : null,
      h("span", { class: "rank-trail__pts" }, ptsText),
      ...(unlocks.length
        ? unlocks.map((m) => {
            const open = r.tier <= p.current.tier || isMobUnlocked(m, s);
            return h(
              "span",
              { class: `rank-trail__unlock${open ? "" : " is-locked"}`, title: open ? `${m.name} liberada na Dex, no Treino e nas noites` : `Alcance ${r.name} para liberar` },
              h("span", { class: "rank-trail__unlock-icon", style: `background-image: url(${mobSpriteUrl(m.id, "idle", "right")})`, "aria-hidden": "true" }),
              h("small", {}, open ? "DESBLOQUEOU" : "🔒 DESBLOQUEIA"),
              m.name,
            );
          })
        : [h("span", { class: "rank-trail__none" }, "—")]),
    );
    step.style.setProperty("--rc", r.color);
    scroller.append(step);
  });
  const prev = h("button", { class: "rank-trail__arrow", type: "button", "aria-label": "Patentes anteriores", onclick: () => scroller.scrollBy({ left: -TRAIL_STEP_PX }) }, "‹");
  const next = h("button", { class: "rank-trail__arrow", type: "button", "aria-label": "Próximas patentes", onclick: () => scroller.scrollBy({ left: TRAIL_STEP_PX }) }, "›");
  const arrows = () => {
    prev.disabled = scroller.scrollLeft < 4;
    next.disabled = scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 4;
  };
  scroller.addEventListener("scroll", arrows, { passive: true });
  // Roda do mouse na vertical também rola a trilha (desktop sem trackpad).
  scroller.addEventListener(
    "wheel",
    (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      scroller.scrollBy({ left: e.deltaY });
    },
    { passive: false },
  );
  const el = h(
    "div",
    { class: "rank-trail" },
    h(
      "div",
      { class: "rank-trail__head" },
      h("span", { class: "rank-trail__title" }, "TRILHA DE PATENTES · ", h("b", {}, QUEUE_LABEL[queue])),
      h("div", { class: "rank-trail__nav" }, prev, next),
    ),
    scroller,
  );
  const center = (smooth = true) => {
    const cur = scroller.querySelector<HTMLElement>(".is-current");
    if (cur) {
      // Igual a scrollIntoView({ inline: "center" }), sem rolar o modal nem a página.
      const sr = scroller.getBoundingClientRect();
      const cr = cur.getBoundingClientRect();
      scroller.scrollTo({ left: scroller.scrollLeft + (cr.left - sr.left) - (sr.width - cr.width) / 2, behavior: smooth ? "smooth" : "auto" });
    }
    arrows();
  };
  return { el, center };
}

function body(s: PlayerStats, view: { queue: RankQueue | null }): HTMLElement[] {
  const feat = featuredRank(s).queue;
  const queue = view.queue ?? feat;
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
  let trail = RankTrail(s, queue);
  const tracks = h("div", { class: "profile__tracks" });
  const select = (q: RankQueue) => {
    view.queue = q;
    tracks.replaceChildren(track(s, "multi", feat === "multi", q === "multi", select), track(s, "solo", feat === "solo", q === "solo", select));
    const next = RankTrail(s, q);
    trail.el.replaceWith(next.el);
    trail = next;
    requestAnimationFrame(() => trail.center(true));
  };
  tracks.append(track(s, "multi", feat === "multi", queue === "multi", select), track(s, "solo", feat === "solo", queue === "solo", select));
  requestAnimationFrame(() => trail.center(false));
  return [
    h(
      "section",
      { class: "profile__sec", "aria-label": "Patentes" },
      h("h3", {}, "PATENTES"),
      tracks,
      trail.el,
    ),
    h(
      "section",
      { class: "profile__sec", "aria-label": "Combate" },
      h("h3", {}, "COMBATE"),
      h("div", { class: "profile__stats" }, stat("roach", s.kills, "Mobs derrotados"), stat("faint", s.faints, "Desmaios")),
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
 * Modal de detalhes do jogador (spec 025): as duas patentes (cards que escolhem a fila da
 * Trilha de Patentes, spec 030), mobs derrotados, desmaios e as 7 medalhas. Aberto pelo botão de perfil do menu e pelo card de cada amigo.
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
  /** Fila que a trilha mostra (começa na em destaque; o jogador troca nos cards). */
  const view: { queue: RankQueue | null } = { queue: null };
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
    content.replaceChildren(...(s ? body(s, view) : [loading()]));
  });

  return { close };
}
