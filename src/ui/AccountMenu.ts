import type { AuthResult, AuthService } from "../auth/AuthService";
import { validateEmail, validatePassword } from "../auth/validation";
import { Alert } from "./Alert";
import { Button, type ButtonEl } from "./Button";
import { h } from "./dom";
import { Overlay, type OverlayHandle } from "./Overlay";
import { TextField } from "./TextField";
import { playUiSound } from "./uiSound";

export type AccountAuth = Pick<
  AuthService,
  "user" | "providers" | "onChange" | "changePassword" | "createPassword" | "changeEmail" | "linkGoogle"
>;

export interface AccountMenuOptions {
  auth: AccountAuth;
  onClose?: () => void;
}

export interface AccountMenuHandle {
  el: HTMLElement;
  close(): void;
}

/** Item no estilo do modal Jogar (spec 015): título em cima, dica embaixo. */
function item(onClick: () => void) {
  const title = h("b", {});
  const hint = h("span", {});
  const el = h("button", { type: "button", class: "play-pick__item" }, title, hint);
  el.addEventListener("click", onClick);
  return {
    el,
    set(t: string, hintText: string) {
      title.textContent = t;
      hint.textContent = hintText;
    },
  };
}

/** Fecha ao tocar fora do painel, tocando voltar (como as Opções). */
function closeOnBackdrop(overlay: OverlayHandle, close: () => void): void {
  overlay.el.addEventListener("click", (e) => {
    if (e.target !== overlay.el) return;
    playUiSound("ui_back");
    close();
  });
}

const GOOGLE_CONFIRM = "Vamos confirmar que é você pela janela do Google.";

/**
 * Modal Conta (spec 026), por cima das Opções: alterar senha (ou criar, em conta só com
 * Google), alterar e-mail e sincronizar com o Google. Cada formulário abre por cima e,
 * ao concluir, volta para cá com a mensagem de sucesso.
 */
export function AccountMenu(o: AccountMenuOptions): AccountMenuHandle {
  const auth = o.auth;
  const email = h("p", { class: "account__email" });
  const msg = h("div", { class: "form__msg", "aria-live": "polite" });
  const password = item(() => (auth.providers().password ? openChangePassword() : openCreatePassword()));
  const mail = item(() => openChangeEmail());
  const google = item(() => void linkGoogle());
  const back = Button({ label: "Voltar", sfx: "back", variant: "ghost", block: true, onClick: () => close() });

  const items = h("div", { class: "play-pick" }, password.el, mail.el, google.el);
  const overlay = Overlay("Conta", [h("h2", { class: "search__title" }, "Conta"), email, items, msg, back], () => close());
  overlay.panel.classList.add("play-pick__panel", "account");
  closeOnBackdrop(overlay, () => close());

  let linking = false;
  function sync(): void {
    const p = auth.providers();
    const current = auth.user()?.email ?? "";
    email.textContent = current;
    password.set(
      p.password ? "Alterar senha" : "Criar senha",
      p.password ? "Troca a senha de entrar com e-mail." : "Para entrar também com e-mail e senha.",
    );
    mail.set("Alterar e-mail", current);
    if (linking) return;
    google.set(p.google ? "Google: sincronizado" : "Sincronizar com o Google", p.google ? "Entre com um clique pelo Google." : "Entrar com um clique pelo Google.");
    google.el.disabled = p.google;
  }
  sync();
  const off = auth.onChange(sync);

  // ↑/↓ passam pelos itens habilitados, dando a volta (como nas Opções).
  overlay.panel.addEventListener("keydown", (e) => {
    const d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    const shown = [...overlay.panel.querySelectorAll<HTMLButtonElement>("button")].filter((b) => !b.hidden && !b.disabled);
    const i = shown.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    shown[(i + d + shown.length) % shown.length].focus();
  });

  let forms: OverlayHandle[] = [];
  let closed = false;
  function close(): void {
    if (closed) return;
    closed = true;
    off();
    forms.forEach((f) => f.close());
    overlay.close();
    o.onClose?.();
  }

  function done(text: string): void {
    msg.replaceChildren(Alert("success", text));
  }

  async function linkGoogle(): Promise<void> {
    msg.replaceChildren();
    linking = true;
    google.el.disabled = true;
    google.set("Conectando", "Abra a janela do Google para continuar.");
    const r = await auth.linkGoogle();
    linking = false;
    sync();
    if (r.ok) return done("Google sincronizado. Agora você também entra com um clique.");
    if (r.code !== "popup_closed") msg.replaceChildren(Alert("error", r.message));
    google.el.focus();
  }

  /**
   * Formulário por cima da Conta. `run` valida e chama o serviço; devolve null quando a
   * validação local falhou, ou a mensagem de sucesso. Erros de campo ficam com `run`.
   */
  function formModal(
    title: string,
    fields: Node[],
    submitLabel: string,
    loadingLabel: string,
    run: (formMsg: HTMLElement) => Promise<string | null>,
  ): OverlayHandle {
    const formMsg = h("div", { class: "form__msg", "aria-live": "polite" });
    const submit: ButtonEl = Button({ label: submitLabel, type: "submit", block: true });
    const cancel = Button({ label: "Voltar", sfx: "back", variant: "ghost", block: true, onClick: () => closeForm() });
    const form = h("form", { class: "form", novalidate: true }, ...fields, formMsg, submit, cancel);
    const modal = Overlay(title, [h("h2", { class: "search__title" }, title), form], () => closeForm());
    modal.panel.classList.add("play-pick__panel", "account", "account__form");
    closeOnBackdrop(modal, () => closeForm());
    forms.push(modal);
    queueMicrotask(() => modal.panel.querySelector<HTMLInputElement>("input")?.focus());

    function closeForm(): void {
      forms = forms.filter((f) => f !== modal);
      modal.close();
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      formMsg.replaceChildren();
      submit.setLoading(true, loadingLabel);
      const ok = await run(formMsg);
      submit.setLoading(false);
      if (ok === null) return;
      closeForm();
      done(ok);
    });
    return modal;
  }

  /** Erro do serviço: no campo certo, em silêncio (popup fechado) ou no rodapé do formulário. */
  function fail(r: Extract<AuthResult, { ok: false }>, formMsg: HTMLElement, byCode: Partial<Record<string, TextField>> = {}): null {
    const field = byCode[r.code];
    if (field) {
      field.setError(r.message);
      field.input.focus();
    } else if (r.code !== "popup_closed") formMsg.replaceChildren(Alert("error", r.message));
    return null;
  }

  function firstError(errs: [TextField, string | null][]): boolean {
    errs.forEach(([f, m]) => f.setError(m));
    const first = errs.find(([, m]) => m);
    first?.[0].input.focus();
    return !!first;
  }

  function newPasswordFields() {
    const next = TextField({ label: "Nova senha", name: "new-password", type: "password", autocomplete: "new-password", hint: "Pelo menos 8 caracteres." });
    const again = TextField({ label: "Repita a nova senha", name: "confirm-password", type: "password", autocomplete: "new-password" });
    const errors = (): [TextField, string | null][] => [
      [next, validatePassword(next.input.value, true)],
      [again, again.input.value === next.input.value ? null : "As senhas não são iguais."],
    ];
    return { next, again, errors };
  }

  function openChangePassword(): void {
    msg.replaceChildren();
    const current = TextField({ label: "Senha atual", name: "password", type: "password", autocomplete: "current-password" });
    const n = newPasswordFields();
    formModal("Alterar senha", [current.el, n.next.el, n.again.el], "Alterar senha", "Alterando", async (formMsg) => {
      if (firstError([[current, validatePassword(current.input.value, false)], ...n.errors()])) return null;
      const r = await auth.changePassword(current.input.value, n.next.input.value);
      if (!r.ok) return fail(r, formMsg, { wrong_password: current, weak_password: n.next });
      return "Senha alterada.";
    });
  }

  function openCreatePassword(): void {
    msg.replaceChildren();
    const n = newPasswordFields();
    const note = h("p", { class: "account__note" }, `Você vai entrar com ${auth.user()?.email ?? "seu e-mail"} e esta senha. ${GOOGLE_CONFIRM}`);
    formModal("Criar senha", [note, n.next.el, n.again.el], "Criar senha", "Confirmando", async (formMsg) => {
      if (firstError(n.errors())) return null;
      const r = await auth.createPassword(n.next.input.value);
      if (!r.ok) return fail(r, formMsg, { weak_password: n.next });
      return "Senha criada. Agora você também entra com e-mail e senha.";
    });
  }

  function openChangeEmail(): void {
    msg.replaceChildren();
    const hasPassword = auth.providers().password;
    const next = TextField({ label: "Novo e-mail", name: "email", type: "email", autocomplete: "email", placeholder: "voce@exemplo.com" });
    const current = TextField({ label: "Senha atual", name: "password", type: "password", autocomplete: "current-password" });
    const confirm = hasPassword ? current.el : h("p", { class: "account__note" }, GOOGLE_CONFIRM);
    const note = h("p", { class: "account__note" }, "Enviamos um link para o novo e-mail. Ele só muda quando você confirmar, e aí é preciso entrar de novo.");
    formModal("Alterar e-mail", [note, next.el, confirm], "Enviar link", "Enviando", async (formMsg) => {
      const value = next.value().trim();
      const same = value.toLowerCase() === (auth.user()?.email ?? "").toLowerCase() ? "Esse já é o seu e-mail." : null;
      const errs: [TextField, string | null][] = [[next, validateEmail(value) ?? same]];
      if (hasPassword) errs.push([current, validatePassword(current.input.value, false)]);
      if (firstError(errs)) return null;
      const r = await auth.changeEmail(value, hasPassword ? current.input.value : undefined);
      if (!r.ok) return fail(r, formMsg, { wrong_password: current, email_invalid: next, user_already_exists: next });
      return `Enviamos um link para ${value}. O e-mail muda quando você confirmar.`;
    });
  }

  return { el: overlay.el, close };
}
