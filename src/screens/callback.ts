import { auth } from "../auth";
import { OfflineAuthService } from "../auth/OfflineAuthService";
import { pending } from "../auth/pending";
import { SupabaseAuthService } from "../auth/SupabaseAuthService";
import { navigate, type Screen } from "../router";
import { Alert } from "../ui/Alert";
import { Button } from "../ui/Button";
import { h } from "../ui/dom";
import { Loader } from "../ui/Loader";
import { Panel } from "../ui/Panel";
import { AuthLayout } from "./layout";

/** Retorno do link de confirmação do e-mail. */
export const callbackScreen: Screen = async (root, route) => {
  const service = auth!;
  let timer = 0;

  if (service instanceof OfflineAuthService) {
    const email = route.params.get("offline");
    if (email && service.confirm(email)) {
      pending.clear();
      navigate("/login", { notice: "confirmed" });
      return;
    }
  }

  const error = service instanceof SupabaseAuthService ? service.callbackError : null;

  // O Firebase confirma o e-mail na página dele e volta para cá: atualiza o estado da conta.
  if ((await service.reload()) === "verified") {
    root.append(
      AuthLayout(
        Panel(
          { class: "auth__panel", title: "E-mail confirmado" },
          h("p", { class: "verify__text" }, `Tudo certo, ${service.user()?.displayName}. Abrindo o menu.`),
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
        { class: "auth__panel", title: error ? "Link inválido" : "E-mail confirmado" },
        error
          ? Alert("error", "Esse link expirou ou já foi usado. Entre com sua conta para receber um novo.")
          : h("p", { class: "verify__text" }, "Sua conta está liberada. Entre com seu e-mail e senha."),
        h("div", { class: "form" }, Button({ label: "Ir para o login", block: true, onClick: () => navigate("/login") })),
      ),
    ),
  );
};
