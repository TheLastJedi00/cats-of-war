import { AuthLayout } from "../screens/layout";
import { h } from "../ui/dom";
import { Loader } from "../ui/Loader";

/** Quanto a abertura espera a sessão ser restaurada antes de seguir com o que tiver. */
export const BOOT_TIMEOUT_MS = 8000;

/** Espera `task` por no máximo `ms`. Erro conta como pronto: a abertura nunca fica presa. */
export function waitAtMost(task: Promise<unknown>, ms: number): Promise<"ready" | "timeout"> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve("timeout"), ms);
    const done = () => {
      clearTimeout(timer);
      resolve("ready");
    };
    task.then(done, done);
  });
}

/** Tela de abertura enquanto a sessão é restaurada; o Router troca pela tela certa. */
export function bootScreen(root: HTMLElement): void {
  root.replaceChildren(
    AuthLayout(h("p", { class: "auth__lede" }, "Abrindo a casa…"), Loader("Abrindo a casa")),
  );
}
