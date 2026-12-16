import { CHARACTERS, CLASSES } from "../data/characters";
import type { Screen } from "../router";
import { Alert } from "../ui/Alert";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { CharacterCard } from "../ui/CharacterCard";
import { h } from "../ui/dom";
import { Loader } from "../ui/Loader";
import { Overlay } from "../ui/Overlay";
import { Panel } from "../ui/Panel";
import { RotatePhone } from "../ui/RotateOverlay";
import { SpriteAnimator } from "../ui/SpriteAnimator";
import { StatBar } from "../ui/StatBar";
import { Tabs } from "../ui/Tabs";
import { TextField } from "../ui/TextField";

const COLORS = [
  "deep", "bg", "panel", "panel-2", "line", "ink", "muted",
  "primary", "primary-dark", "gold", "success", "danger",
];

/** Rota #/ui (só em dev): paleta e componentes em todos os estados. */
export const styleguideScreen: Screen = (root) => {
  const swatch = (name: string, cssVar: string) =>
    h("figure", { class: "sg-swatch" },
      h("span", { style: `background: var(${cssVar})` }),
      h("figcaption", {}, name, h("br"), h("code", {}, getComputedStyle(document.documentElement).getPropertyValue(cssVar).trim())),
    );

  const loading = Button({ label: "Entrando", variant: "primary" });
  loading.setLoading(true);

  const err = TextField({ label: "E-mail", name: "e", type: "email", placeholder: "voce@exemplo.com" });
  err.input.value = "gato@";
  err.setError("Digite um e-mail completo, como nome@exemplo.com.");

  const tabs = Tabs([
    { id: "a", label: "Entrar", panel: h("p", {}, "Conteúdo da aba Entrar.") },
    { id: "b", label: "Criar conta", panel: h("p", {}, "Conteúdo da aba Criar conta.") },
  ]);

  const cards = h("div", { class: "sg-row", role: "radiogroup", "aria-label": "Personagens" },
    ...CHARACTERS.map((c, i) =>
      CharacterCard({ character: c, sprite: SpriteAnimator(c.id, i === 1 ? "stand" : "sit").el, selected: i === 1 }),
    ),
  );

  root.append(
    h("main", { class: "sg" },
      h("h1", { class: "sg-title" }, "Design system"),
      Panel({ title: "Paleta" },
        h("div", { class: "sg-grid" },
          ...COLORS.map((c) => swatch(c, `--color-${c}`)),
          ...Object.keys(CLASSES).map((c) => swatch(`classe ${c}`, `--class-${c}`)),
        ),
      ),
      Panel({ title: "Tipografia" },
        h("p", { class: "sg-d32" }, "Cats of War 32"),
        h("p", { class: "sg-d24" }, "Título 24"),
        h("p", { class: "sg-d16" }, "Botão e título 16"),
        h("p", { class: "sg-d8" }, "Rótulo e badge 8"),
        h("p", { class: "sg-b32" }, "VT323 32: números e destaques"),
        h("p", {}, "VT323 24: texto padrão, bios, mensagens e campos."),
        h("p", { class: "sg-b20" }, "VT323 20: dicas, legendas e erros."),
      ),
      Panel({ title: "Botões" },
        h("div", { class: "sg-row" },
          Button({ label: "Primário" }),
          Button({ label: "Secundário", variant: "secondary" }),
          Button({ label: "Fantasma", variant: "ghost" }),
          Button({ label: "Sair da conta", variant: "danger" }),
          Button({ label: "Desabilitado", disabled: true }),
          loading,
        ),
      ),
      Panel({ title: "Campos" },
        h("div", { class: "sg-stack" },
          TextField({ label: "Username", name: "n", placeholder: "gato_br", hint: "De 3 a 16 caracteres: letras, números e _." }).el,
          err.el,
          TextField({ label: "Senha", name: "p", type: "password" }).el,
        ),
      ),
      Panel({ title: "Abas e alertas" },
        tabs.el,
        h("div", { class: "sg-stack" },
          Alert("info", "Enviamos um novo link de confirmação."),
          Alert("success", "E-mail confirmado. Pode entrar."),
          Alert("error", "E-mail ou senha incorretos."),
        ),
      ),
      Panel({ title: "Loader, badges e atributos" },
        h("div", { class: "sg-row" }, Loader(), Badge("tank"), Badge("stealth"), Badge("speedster"), Badge("allrounder"), Badge("support")),
        h("div", { class: "sg-stack" },
          StatBar("Vigor", 95, "var(--class-tank)"),
          StatBar("Furtividade", 95, "var(--class-stealth)"),
          StatBar("Agilidade", 95, "var(--class-speedster)"),
          StatBar("Garra", 85, "var(--class-allrounder)"),
          StatBar("Instinto", 80, "var(--class-support)"),
        ),
      ),
      Panel({ title: "Cards de personagem" }, cards),
      Panel({ title: "Aviso de girar o aparelho" },
        h("div", { class: "sg-rotate" }, RotatePhone(), h("p", { class: "rotate__title" }, "Gire o aparelho"), h("p", { class: "rotate__text" }, "O Cats of War é jogado com o celular deitado.")),
      ),
      Panel({ title: "Overlay" },
        Button({
          label: "Abrir overlay",
          variant: "secondary",
          onClick: () => {
            const o: ReturnType<typeof Overlay> = Overlay("Exemplo", [
              h("h2", { class: "sg-d16" }, "Buscando partida"),
              Loader(),
              Button({ label: "Fechar", sfx: "back", variant: "secondary", onClick: () => o.close() }),
            ], () => o.close());
          },
        }),
      ),
    ),
  );
};
