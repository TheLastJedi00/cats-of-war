import { featuredRank, progressText, type PlayerStats } from "../stats/PlayerStatsService";
import { h } from "./dom";
import { RankMeter } from "./PlayerProfileModal";
import { RankIcon } from "./RankBadge";

export interface ProfileButtonEl extends HTMLButtonElement {
  /** Repinta com o resumo mais recente. */
  update(s: PlayerStats): void;
}

/**
 * Botão de perfil da tela inicial (spec 025), no lugar do "Olá, nome.": ícone e nome da
 * patente em destaque, etiqueta da fila (MULTI/SOLO), pontos e barra de progresso.
 */
export function ProfileButton(username: string, stats: PlayerStats, onOpen: () => void): ProfileButtonEl {
  const el = h("button", { type: "button", class: "menu__profile" }) as ProfileButtonEl;
  el.addEventListener("click", onOpen);
  el.update = (s) => {
    const f = featuredRank(s);
    const p = f.progress;
    const queue = f.queue === "solo" ? "SOLO" : "MULTI";
    el.setAttribute("aria-label", `Ver perfil de ${username}: ${p.current.name}, ${queue}, ${progressText(p)}`);
    el.replaceChildren(
      h("span", { class: "menu__profile-icon" }, RankIcon(p.current.id, 36)),
      h("span", { class: "menu__profile-name" }, username),
      h("span", { class: "menu__profile-queue" }, queue),
      h("span", { class: "menu__profile-rank", style: `color:${p.current.color}` }, p.current.name),
      h("span", { class: "menu__profile-pts" }, progressText(p)),
      RankMeter(f.points, `Progresso ${queue}`),
    );
  };
  el.update(stats);
  return el;
}
