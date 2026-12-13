import { defineConfig, loadEnv } from "vite";
import { applySiteUrl, DEFAULT_SITE_URL } from "./src/app/siteUrl";

export default defineConfig(({ mode }) => {
  const site = loadEnv(mode, process.cwd(), "VITE_").VITE_SITE_URL || DEFAULT_SITE_URL;
  return {
    server: { port: 4200, strictPort: true },
    preview: { port: 4200, strictPort: true },
    build: { chunkSizeWarningLimit: 1600 },
    // Preview do link (spec 012): imagem e URL absolutas no endereço do site.
    plugins: [{ name: "site-url", transformIndexHtml: (html: string) => applySiteUrl(html, site) }],
  };
});
