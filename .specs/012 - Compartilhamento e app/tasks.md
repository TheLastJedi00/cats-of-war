# Tasks — Spec 012: Compartilhamento, ícones e app instalável

Referência: [context.md](./context.md) · depende das specs 002, 003 e 009

Uma branch `feat/012-<fase>` por fase e um commit por task. No fim, merge em `release/012-compartilhamento-e-app`.

## 0. Validação

- [x] 0.1 Respostas das dúvidas do context (endereço do site, arte do ícone, telas com o aviso de girar, texto do preview)

## 1. Ícones — `feat/012-icones`

- [ ] 1.1 Testes em `tests/assets/icons.test.ts`: cada arquivo da tabela existe com o tamanho certo (lendo o cabeçalho do PNG), `favicon.ico` tem 16, 32 e 48 px, `apple-touch-icon` sem transparência e o gato das *maskable* dentro da área segura de 80%
- [ ] 1.2 `scripts/build-icons.mjs` com `sharp` (devDependency): recorta o 1º quadro de `chico_sit.png`, amplia por inteiros sem suavizar, contorno de 1 px, fundo `#141221`; monta o `.ico` com os 3 PNGs; `npm run icons`
- [ ] 1.3 Gerar e versionar `public/icons/*` e `public/favicon.ico`

## 2. Preview do link — `feat/012-preview`

- [ ] 2.1 Testes em `tests/assets/meta.test.ts`: `index.html` tem `description`, favicons, `apple-touch-icon`, `manifest` e as tags `og:*`/`twitter:*`, com `og:image` e `og:url` absolutos depois do build (`%VITE_SITE_URL%` trocado)
- [ ] 2.2 Tags no `index.html`, `VITE_SITE_URL` no `.env.example` e no `vite-env.d.ts`
- [ ] 2.3 Página de dev `#/og` (1200×630, pública como `#/ui`, gatos em pose de ação com rastros de golpe) e `npm run og` fotografando com o Chrome headless para `public/og-image.png` (< 300 KB)
- [ ] 2.4 `firebase.json`: `Content-Type` do manifesto e cache de 1 dia para ícones e `og-image.png`

## 3. App instalável — `feat/012-app`

- [ ] 3.1 Testes de `installState` em `src/app/install.test.ts`: escondido instalado/no APK/sem suporte, pedido nativo com `beforeinstallprompt`, guia no Safari do iOS, some depois de `appinstalled`
- [ ] 3.2 `public/manifest.webmanifest` e `src/app/install.ts` (guarda o `beforeinstallprompt` no `main.ts`, avisa mudanças)
- [ ] 3.3 Item "Instalar app" no menu e modal do passo a passo do iOS

## 4. Aviso de girar — `feat/012-paisagem`

- [ ] 4.1 Testes de `shouldAskRotate` em `src/ui/rotate.test.ts`: toque + em pé mostra; mouse nunca; teclado aberto na tela deitada não mostra; reserva com `window.orientation`
- [ ] 4.2 `src/ui/RotateOverlay.ts` montado no `main.ts` (foco preso, `role="alertdialog"`) e tentativa de `screen.orientation.lock("landscape")` em tela cheia/instalado
- [ ] 4.3 Celular em pixel art girando em degraus (parado com `prefers-reduced-motion`) e exemplo no `#/ui`

## 5. Release — `release/012-compartilhamento-e-app`

- [ ] 5.1 Merge das `feat/012-*`
- [ ] 5.2 `npm test`, `npx tsc --noEmit` e `npm run build` sem erros
- [ ] 5.3 Chrome (localhost): favicon na aba, manifesto válido e ícones carregando (DevTools → Application), item "Instalar app" aparecendo e abrindo o pedido, aviso de girar no `#/ui` e no modo celular em pé
- [ ] 5.4 PR com as decisões no topo
- [ ] 5.5 Depois do deploy (com você): colar o link no WhatsApp e no depurador de compartilhamento do Facebook para conferir o preview
