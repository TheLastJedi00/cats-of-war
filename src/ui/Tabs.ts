import { h, nextId } from "./dom";

export interface TabItem {
  id: string;
  label: string;
  panel: HTMLElement;
}

/** Abas acessíveis (role=tablist), com troca por clique e setas. */
export function Tabs(items: TabItem[], initial = items[0].id, onChange?: (id: string) => void) {
  const base = nextId("tabs");
  const list = h("div", { class: "tabs__list", role: "tablist" });
  const panels = h("div", { class: "tabs__panels" });
  const buttons = new Map<string, HTMLButtonElement>();

  function select(id: string, focus = false): void {
    for (const it of items) {
      const on = it.id === id;
      const b = buttons.get(it.id)!;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
      it.panel.hidden = !on;
      if (on && focus) b.focus();
    }
    onChange?.(id);
  }

  items.forEach((it, i) => {
    const tabId = `${base}-tab-${it.id}`;
    const panelId = `${base}-panel-${it.id}`;
    const b = h("button", { class: "tabs__tab", role: "tab", id: tabId, type: "button", "aria-controls": panelId }, it.label);
    b.addEventListener("click", () => select(it.id));
    b.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (d) select(items[(i + d + items.length) % items.length].id, true);
    });
    buttons.set(it.id, b);
    list.append(b);
    it.panel.id = panelId;
    it.panel.setAttribute("role", "tabpanel");
    it.panel.setAttribute("aria-labelledby", tabId);
    panels.append(it.panel);
  });

  select(initial);
  return { el: h("div", { class: "tabs" }, list, panels), select };
}
