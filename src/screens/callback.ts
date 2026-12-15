import { auth } from "../auth";
import { homeFor } from "../auth/guard";
import { navigate, type Screen } from "../router";
import { Button } from "../ui/Button";
import { h } from "../ui/dom";
import { Loader } from "../ui/Loader";
import { Panel } from "../ui/Panel";
import { AuthLayout } from "./layout";

/** Retorno do link de confirmação do e-mail. */
export const callbackScreen: Screen = async (root) => {
  const service = auth!;
  let timer = 0;

  // O Firebase confirma o e-mail na página dele e volta para cá: atualiza o estado da conta.
  const status = await service.reload();
  // Confirmada mas ainda sem username (spec 026): escolhe antes de jogar.
  if (status === "needs_username") return navigate(homeFor(status));
  if (status === "verified") {
    root.append(
      AuthLayout(
        Panel(
          { class: "auth__panel", title: "E-mail confirmado" },
          h("p", { class: "verify__text" }, `Tudo certo, ${service.user()?.username}. Abrindo o menu.`),
          Loader("Abrindo o menu"),
        ),
      ),
    );
    timer = window.setTimeout(() => navigate("/menu"), 1200);
    return () => clearTimeout(timer);
  }

  root.append(
    AuthLayout(
      Panel(
        { class: "auth__panel", title: "E-mail confirmado" },
        h("p", { class: "verify__text" }, "Sua conta está liberada. Entre com seu e-mail e senha."),
        h("div", { class: "form" }, Button({ label: "Ir para o login", block: true, onClick: () => navigate("/login") })),
      ),
    ),
  );
};
