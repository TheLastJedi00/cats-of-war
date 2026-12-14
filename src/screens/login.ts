import { auth } from "../auth";
import { validateEmail, validatePassword, validateUsername } from "../auth/validation";
import { navigate, type Screen } from "../router";
import { Alert } from "../ui/Alert";
import { Button } from "../ui/Button";
import { h } from "../ui/dom";
import { Panel } from "../ui/Panel";
import { SoundToggle } from "../ui/SoundToggle";
import { Tabs } from "../ui/Tabs";
import { TextField } from "../ui/TextField";
import { AuthLayout, LedgeCats } from "./layout";

export const loginScreen: Screen = (root, route) => {
  if (!auth) {
    root.append(AuthLayout(Panel({}, Alert("error", "Login indisponível: o Firebase não está configurado neste ambiente."))));
    return;
  }
  const service = auth;

  // ---------- Entrar ----------
  const inEmail = TextField({ label: "E-mail", name: "email", type: "email", autocomplete: "email", placeholder: "voce@exemplo.com" });
  const inPass = TextField({ label: "Senha", name: "password", type: "password", autocomplete: "current-password" });
  const inMsg = h("div", { class: "form__msg", "aria-live": "polite" });
  const inSubmit = Button({ label: "Entrar", type: "submit", block: true });
  const signInForm = h("form", { class: "form", novalidate: true }, inEmail.el, inPass.el, inMsg, inSubmit);

  signInForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    inMsg.replaceChildren();
    const eErr = validateEmail(inEmail.value());
    const pErr = validatePassword(inPass.input.value, false);
    inEmail.setError(eErr);
    inPass.setError(pErr);
    if (eErr || pErr) return (eErr ? inEmail : inPass).input.focus();

    inSubmit.setLoading(true, "Entrando");
    const r = await service.signIn(inEmail.value(), inPass.input.value);
    inSubmit.setLoading(false);
    if (r.ok) return navigate("/menu");
    if (r.code === "email_not_confirmed") return navigate("/verify");
    inMsg.replaceChildren(Alert("error", r.message));
  });

  // ---------- Criar conta ----------
  const upUsername = TextField({
    label: "Username",
    name: "username",
    autocomplete: "username",
    maxlength: 16,
    placeholder: "gato_br",
    hint: "Único e fixo. De 3 a 16 caracteres: letras, números e _.",
  });
  const upEmail = TextField({ label: "E-mail", name: "email", type: "email", autocomplete: "email", placeholder: "voce@exemplo.com" });
  const upPass = TextField({ label: "Senha", name: "new-password", type: "password", autocomplete: "new-password", hint: "Pelo menos 8 caracteres." });
  const upPass2 = TextField({ label: "Repita a senha", name: "confirm-password", type: "password", autocomplete: "new-password" });
  const upMsg = h("div", { class: "form__msg", "aria-live": "polite" });
  const upSubmit = Button({ label: "Criar conta", type: "submit", block: true });
  const signUpForm = h("form", { class: "form", novalidate: true }, upUsername.el, upEmail.el, upPass.el, upPass2.el, upMsg, upSubmit);

  signUpForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    upMsg.replaceChildren();
    const errs: [TextField, string | null][] = [
      [upUsername, validateUsername(upUsername.value())],
      [upEmail, validateEmail(upEmail.value())],
      [upPass, validatePassword(upPass.input.value, true)],
      [upPass2, upPass2.input.value === upPass.input.value ? null : "As senhas não são iguais."],
    ];
    errs.forEach(([f, m]) => f.setError(m));
    const first = errs.find(([, m]) => m);
    if (first) return first[0].input.focus();

    upSubmit.setLoading(true, "Criando conta");
    const r = await service.signUp(upUsername.value(), upEmail.value(), upPass.input.value);
    upSubmit.setLoading(false);
    if (r.ok) return navigate("/verify");
    if (r.code === "username_taken" || r.code === "username_invalid") {
      upUsername.setError(r.message);
      upUsername.input.focus();
      return;
    }
    upMsg.replaceChildren(Alert("error", r.message));
  });

  type TextField = ReturnType<typeof TextField>;

  const initial = route.params.get("tab") === "signup" ? "signup" : "signin";
  const tabs = Tabs(
    [
      { id: "signin", label: "Entrar", panel: signInForm },
      { id: "signup", label: "Criar conta", panel: signUpForm },
    ],
    initial,
  );

  const notice = route.params.get("notice");
  const cats = LedgeCats();
  // Spec 020: a música do menu já toca aqui; o Som fica abaixo do formulário.
  const sound = SoundToggle();

  root.append(
    AuthLayout(
      h("p", { class: "auth__lede" }, "A turma dos telhados está te esperando."),
      Panel(
        { class: "auth__panel" },
        notice === "confirmed" ? Alert("success", "E-mail confirmado. Entre com sua senha.") : "",
        service.lastSignOutReason() === "expired" ? Alert("info", "Sua sessão expirou. Entre de novo.") : "",
        tabs.el,
      ),
      h("div", { class: "auth__sound" }, sound.el),
    ),
    cats.el,
  );
  queueMicrotask(() => (initial === "signup" ? upUsername : inEmail).input.focus());
  return () => {
    cats.destroy();
    sound.destroy();
  };
};
