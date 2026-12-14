import { match, matchMessage, MatchError } from "../net";
import { navigate, parseHash } from "../router";
import { friends, type RoomInvite } from "../social";
import { Alert } from "../ui/Alert";
import { Button } from "../ui/Button";
import { h } from "../ui/dom";
import { Overlay } from "../ui/Overlay";

/** Pergunta num modal; resolve true se o jogador confirmar. */
function ask(title: string, text: string, ok: string): Promise<boolean> {
  return new Promise((resolve) => {
    const done = (v: boolean) => {
      overlay.close();
      resolve(v);
    };
    const yes = Button({ label: ok, block: true, onClick: () => done(true) });
    const no = Button({ label: "Cancelar", sfx: "back", variant: "ghost", block: true, onClick: () => done(false) });
    const overlay = Overlay(title, [h("h2", { class: "search__title" }, title), h("p", { class: "logout-confirm__text" }, text), yes, no], () => done(false));
    overlay.panel.classList.add("logout-confirm");
    queueMicrotask(() => no.focus());
  });
}

function showError(text: string): void {
  const close = () => overlay.close();
  const overlay = Overlay("Convite", [h("h2", { class: "search__title" }, "Não deu para entrar"), Alert("error", text), Button({ label: "Fechar", sfx: "back", block: true, onClick: close })], close);
  overlay.panel.classList.add("logout-confirm");
}

/**
 * Entrar pelo convite (spec 022): entra na sala pelo código, sem gato, e vai para a seleção.
 * Já numa outra sala, pede confirmação antes de sair dela.
 */
export async function acceptInvite(inv: RoomInvite): Promise<void> {
  if (!match) return;
  const current = await match.currentRoom().catch(() => null);
  if (current?.roomId === inv.roomId) {
    void friends?.dismissInvite(inv);
    if (!["/pick", "/lobby"].includes(parseHash(location.hash).path)) {
      navigate(current.character ? "/lobby" : "/pick", current.character ? { mode: "multi", room: current.roomId, cat: current.character } : { room: current.roomId });
    }
    return;
  }
  if (current && !(await ask("Trocar de sala", `Sair da sala ${current.code} e entrar na sala de ${inv.fromName}?`, "Trocar de sala"))) return;
  try {
    const joined = await match.joinByCode(inv.code);
    void friends?.dismissInvite(inv);
    navigate("/pick", { room: joined.roomId });
  } catch (e) {
    void friends?.dismissInvite(inv);
    showError(e instanceof MatchError ? matchMessage(e.code) : matchMessage("unknown"));
  }
}
