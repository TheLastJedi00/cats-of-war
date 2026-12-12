import { h, nextId } from "./dom";

export interface TextFieldProps {
  label: string;
  name: string;
  type?: "text" | "email" | "password";
  autocomplete?: string;
  placeholder?: string;
  hint?: string;
  required?: boolean;
  maxlength?: number;
}

export interface TextField {
  el: HTMLElement;
  input: HTMLInputElement;
  value(): string;
  setError(msg: string | null): void;
}

export function TextField(p: TextFieldProps): TextField {
  const id = nextId("field");
  const msgId = `${id}-msg`;
  const input = h("input", {
    id,
    class: "field__input",
    name: p.name,
    type: p.type ?? "text",
    autocomplete: p.autocomplete,
    placeholder: p.placeholder,
    required: p.required,
    maxlength: p.maxlength,
    "aria-describedby": msgId,
    spellcheck: "false",
  });
  const msg = h("p", { id: msgId, class: "field__msg" }, p.hint ?? "");
  const control = h("div", { class: "field__control" }, input);

  if (p.type === "password") {
    const toggle = h("button", { class: "field__toggle", type: "button", "aria-pressed": "false" }, "mostrar");
    toggle.addEventListener("click", () => {
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      toggle.textContent = show ? "ocultar" : "mostrar";
      toggle.setAttribute("aria-pressed", String(show));
      input.focus();
    });
    control.append(toggle);
  }

  const el = h("div", { class: "field" }, h("label", { class: "field__label", for: id }, p.label), control, msg);

  return {
    el,
    input,
    value: () => input.value.trim(),
    setError(m) {
      el.classList.toggle("has-error", !!m);
      input.setAttribute("aria-invalid", String(!!m));
      msg.textContent = m ?? p.hint ?? "";
    },
  };
}
