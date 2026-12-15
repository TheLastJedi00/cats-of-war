import { auth } from "../auth";
import { suggestUsername, validateUsername } from "../auth/validation";
import { navigate, type Screen } from "../router";
import { Alert } from "../ui/Alert";
import { Button } from "../ui/Button";
import { h } from "../ui/dom";
import { Panel } from "../ui/Panel";
import { TextField } from "../ui/TextField";
import { AuthLayout, LedgeCats } from "./layout";

/**
 * Escolha do username no 1º acesso (spec 026): conta verificada (ex.: Google) ainda sem
 * `users/{uid}`. O username é único e fixo (spec 010), então só aparece uma vez.
 */
export const usernameScreen: Screen = (root) => {
  const service = auth!;
  const user = service.user();

  const field = TextField({
    label: "Username",
    name: "username",
    autocomplete: "username",
    maxlength: 16,
    placeholder: "gato_br",
    hint: "De 3 a 16 caracteres: letras, números e _.",
  });
  field.input.value = suggestUsername(user?.displayName, user?.email);

  const msg = h("div", { class: "form__msg", "aria-live": "polite" });
  const submit = Button({ label: "Confirmar e jogar", type: "submit", block: true });
  const other = Button({
    label: "Sair e usar outra conta",
    variant: "ghost",
    sfx: "back",
    block: true,
    onClick: async () => {
      other.setLoading(true, "Saindo");
      await service.signOut();
      navigate("/login");
    },
  });
  // Um campo só: no celular deitado não divide em duas colunas como o login.
  const form = h("form", { class: "form form--single", novalidate: true }, field.el, msg, submit, other);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    msg.replaceChildren();
    const err = validateUsername(field.value());
    field.setError(err);
    if (err) return field.input.focus();

    submit.setLoading(true, "Confirmando");
    const r = await service.completeProfile(field.value());
    submit.setLoading(false);
    if (r.ok) return navigate("/menu");
    if (r.code === "username_taken" || r.code === "username_invalid") {
      field.setError(r.message);
      field.input.focus();
      return;
    }
    msg.replaceChildren(Alert("error", r.message));
  });

  const cats = LedgeCats();
  root.append(
    AuthLayout(
      h("p", { class: "auth__lede" }, "Falta pouco para entrar na turma."),
      Panel(
        { class: "auth__panel", title: "Escolha seu username" },
        h(
          "p",
          { class: "verify__text" },
          "É o seu nickname único para jogar e ser encontrado pelos amigos. ",
          h("strong", {}, "Não dá para trocar depois."),
        ),
        form,
      ),
    ),
    cats.el,
  );
  queueMicrotask(() => {
    field.input.focus();
    field.input.select();
  });
  return () => cats.destroy();
};
