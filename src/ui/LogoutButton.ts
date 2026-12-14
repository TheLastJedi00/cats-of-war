import { Button } from "./Button";
import { h } from "./dom";
import { Overlay } from "./Overlay";

/**
 * Sair da conta (spec 018): botão vermelho com ícone, separado das opções do menu principal.
 * Pede confirmação num modal antes de encerrar a sessão.
 */
export function LogoutButton(p: { onConfirm: () => void | Promise<void> }): HTMLButtonElement {
  const el = Button({ label: "Sair da conta", variant: "danger", onClick: () => ask() });
  el.classList.add("logout");
  el.prepend(h("span", { class: "icon icon--logout", "aria-hidden": "true" }));

  function ask(): void {
    const close = () => overlay.close();
    const confirm = Button({
      label: "Sair da conta",
      variant: "danger",
      block: true,
      onClick: () => {
        confirm.setLoading(true, "Saindo…");
        void Promise.resolve(p.onConfirm()).catch(() => undefined).finally(close);
      },
    });
    const cancel = Button({ label: "Cancelar", sfx: "back", variant: "ghost", block: true, onClick: () => close() });
    const overlay = Overlay(
      "Sair da conta",
      [
        h("h2", { class: "search__title" }, "Sair da conta?"),
        h("p", { class: "logout-confirm__text" }, "Você vai precisar entrar de novo neste aparelho."),
        confirm,
        cancel,
      ],
      close,
    );
    overlay.panel.classList.add("logout-confirm");
    // O foco começa no Cancelar: um Enter sem querer não encerra a sessão.
    queueMicrotask(() => cancel.focus());
  }

  return el;
}
