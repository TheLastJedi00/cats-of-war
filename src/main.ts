import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/components.css";
import { Router, type Screen } from "./router";
import { mountSkyline } from "./ui/skyline";

mountSkyline();

const routes: Record<string, Screen> = {};

if (import.meta.env.DEV) {
  routes["/ui"] = async (root, route) => {
    await import("./styles/styleguide.css");
    const { styleguideScreen } = await import("./screens/styleguide");
    return styleguideScreen(root, route);
  };
}

new Router(document.querySelector("#app")!, routes, "/ui").start();
