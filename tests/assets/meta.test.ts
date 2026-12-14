import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { applySiteUrl, DEFAULT_SITE_URL } from "../../src/app/siteUrl";

const ROOT = resolve(__dirname, "../..");
const html = readFileSync(resolve(ROOT, "index.html"), "utf8");
const doc = new DOMParser().parseFromString(applySiteUrl(html, DEFAULT_SITE_URL), "text/html");
const meta = (attr: "name" | "property", key: string) => doc.querySelector(`meta[${attr}="${key}"]`)?.getAttribute("content") ?? null;
const link = (rel: string) => [...doc.querySelectorAll(`link[rel="${rel}"]`)].map((l) => l.getAttribute("href"));

describe("preview do link e ícones no index.html (spec 012)", () => {
  it("tem descrição de ação (hack & slash), sem falar só de baratas", () => {
    const d = meta("name", "description");
    expect(d).toMatch(/hack & slash/i);
    expect(d).not.toMatch(/barata/i);
    expect(meta("property", "og:description")).toBe(d);
  });

  it("aponta favicons, ícone do iPhone e manifesto que existem em public/", () => {
    const hrefs = [...link("icon"), ...link("apple-touch-icon"), ...link("manifest")];
    expect(hrefs).toEqual(expect.arrayContaining(["/favicon.ico", "/icons/favicon-32.png", "/icons/favicon-16.png", "/icons/apple-touch-icon.png", "/manifest.webmanifest"]));
    for (const h of hrefs) expect(() => readFileSync(resolve(ROOT, "public", h!.slice(1))), h!).not.toThrow();
  });

  it("tem Open Graph e Twitter com imagem e URL absolutas no endereço do site", () => {
    expect(DEFAULT_SITE_URL).toBe("https://cats-of-war.web.app");
    expect(meta("property", "og:title")).toBe("Cats of War");
    expect(meta("property", "og:type")).toBe("website");
    expect(meta("property", "og:url")).toBe("https://cats-of-war.web.app/");
    expect(meta("property", "og:image")).toBe("https://cats-of-war.web.app/og-image.png");
    expect(meta("property", "og:image:width")).toBe("1200");
    expect(meta("property", "og:image:height")).toBe("630");
    expect(meta("property", "og:image:alt")).toBeTruthy();
    expect(meta("property", "og:locale")).toBe("pt_BR");
    expect(meta("name", "twitter:card")).toBe("summary_large_image");
    expect(html).not.toMatch(/https:\/\/cats-of-war\.web\.app/);
  });

  it("troca o endereço pelo VITE_SITE_URL, sem barra dupla", () => {
    const out = applySiteUrl('<meta content="__SITE_URL__/og-image.png">', "https://exemplo.com.br/");
    expect(out).toBe('<meta content="https://exemplo.com.br/og-image.png">');
  });

  it("a hospedagem serve o manifesto com o tipo certo e guarda ícones e preview por 1 dia", () => {
    const fb = JSON.parse(readFileSync(resolve(ROOT, "firebase.json"), "utf8"));
    const headers: { source: string; headers: { key: string; value: string }[] }[] = fb.hosting.headers;
    const of = (src: string) => Object.fromEntries(headers.find((h) => h.source === src)?.headers.map((x) => [x.key, x.value]) ?? []);
    expect(of("/manifest.webmanifest")["Content-Type"]).toBe("application/manifest+json");
    for (const src of ["/icons/**", "/favicon.ico", "/og-image.png"]) expect(of(src)["Cache-Control"], src).toBe("public, max-age=86400");
  });
});

describe("viewport para o celular (spec 014)", () => {
  const viewport = Object.fromEntries(
    (meta("name", "viewport") ?? "").split(",").map((p) => p.trim().split("=") as [string, string]),
  );

  it("usa a tela toda, inclusive atrás do recorte da câmera (as áreas seguras vêm do CSS)", () => {
    expect(viewport["viewport-fit"]).toBe("cover");
  });

  it("encolhe a página acima do teclado virtual em vez de cobrir o campo", () => {
    expect(viewport["interactive-widget"]).toBe("resizes-content");
  });

  it("não trava o zoom", () => {
    expect(viewport["user-scalable"]).toBeUndefined();
    expect(viewport["maximum-scale"]).toBeUndefined();
  });
});
