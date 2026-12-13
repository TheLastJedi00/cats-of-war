import { auth } from "../auth";
import { navigate, buildHash, type Screen } from "../router";
import { Alert } from "../ui/Alert";
import { Button } from "../ui/Button";
import { h } from "../ui/dom";
import { Panel } from "../ui/Panel";
import { AuthLayout, LedgeCats } from "./layout";

const COOLDOWN = 60;
const LAST_SENT = "cow.lastConfirmationSent";

export const verifyScreen: Screen = (root) => {
  const service = auth!;
  const email = service.pendingEmail() ?? "";
  const msg = h("div", { class: "form__msg", "aria-live": "polite" });

  const resend = Button({ label: "Reenviar e-mail", variant: "secondary", block: true });
  let timer = 0;

  function tick(): void {
    const sent = Number(sessionStorage.getItem(LAST_SENT) ?? 0);
    const left = Math.ceil(COOLDOWN - (Date.now() - sent) / 1000);
    if (left > 0) {
      resend.disabled = true;
      resend.querySelector(".btn__label")!.textContent = `Reenviar em ${left}s`;
    } else {
      resend.disabled = false;
      resend.querySelector(".btn__label")!.textContent = "Reenviar e-mail";
      clearInterval(timer);
      timer = 0;
    }
  }
  function startCooldown(): void {
    sessionStorage.setItem(LAST_SENT, String(Date.now()));
    tick();
    if (!timer) timer = window.setInterval(tick, 1000);
  }

  resend.addEventListener("click", async () => {
    msg.replaceChildren();
    resend.setLoading(true, "Enviando");
    const r = await service.resendConfirmation(email);
    resend.setLoading(false);
    if (r.ok) {
      msg.replaceChildren(Alert("success", "Enviamos um novo link. Confira também a caixa de spam."));
      startCooldown();
    } else {
      msg.replaceChildren(Alert("error", r.message));
      tick();
    }
  });

  // Logo depois do cadastro o e-mail acabou de sair: começa já em espera.
  if (!sessionStorage.getItem(LAST_SENT)) startCooldown();
  else {
    tick();
    if (resend.disabled) timer = window.setInterval(tick, 1000);
  }

  // Confirmou o e-mail (nesta ou em outra aba/aparelho): busca o estado da conta de novo.
  async function checkConfirmed(showPending: boolean): Promise<void> {
    const status = await service.reload();
    if (status === "verified") return navigate("/menu");
    if (showPending) {
      msg.replaceChildren(Alert("info", "Ainda não recebemos a confirmação. Abra o link do e-mail e tente de novo."));
    }
  }

  const confirmed = Button({ label: "Já confirmei", block: true });
  confirmed.addEventListener("click", async () => {
    msg.replaceChildren();
    confirmed.setLoading(true, "Verificando");
    await checkConfirmed(true);
    confirmed.setLoading(false);
  });

  // Voltou para esta aba depois de abrir o link: confere sozinho.
  const onVisible = () => {
    if (document.visibilityState === "visible") void checkConfirmed(false);
  };
  document.addEventListener("visibilitychange", onVisible);

  const back = Button({
    label: "Usar outra conta",
    variant: "ghost",
    onClick: async () => {
      sessionStorage.removeItem(LAST_SENT);
      await service.signOut();
      navigate("/login");
    },
  });

  const offlineLink =
    service.provider === "offline"
      ? h(
          "a",
          { class: "verify__dev", href: buildHash("/auth/callback", { offline: email }) },
          "Modo offline: simular o clique no link do e-mail",
        )
      : null;

  const cats = LedgeCats(["nezuko"], "sit");

  root.append(
    AuthLayout(
      Panel(
        { class: "auth__panel", title: "Confirme seu e-mail" },
        h(
          "p",
          { class: "verify__text" },
          "Enviamos um link para ",
          h("strong", {}, email || "o seu e-mail"),
          ". Abra o link e depois volte aqui.",
        ),
        msg,
        h("div", { class: "form" }, confirmed, resend, back),
        offlineLink,
      ),
    ),
    cats.el,
  );

  return () => {
    document.removeEventListener("visibilitychange", onVisible);
    clearInterval(timer);
    cats.destroy();
  };
};
