# Spec 012 — Compartilhamento, ícones e app instalável

Depende das specs 002 (telas), 003 (links de sala) e 009 (partida). Conversa com a spec 004 (APK): os ícones gerados aqui servem de base para os do Android.

## Objetivo

1. **Favicon** com a cara do jogo na aba do navegador e nos favoritos.
2. **Preview do link** ao compartilhar no WhatsApp, Telegram, Discord, X, Facebook e afins: imagem, título e descrição.
3. **Instalar como app pelo navegador** (atalho na tela inicial / na área de trabalho), com um item "Instalar app" no menu.
4. **Aviso para girar o aparelho**: no celular em pé, um modal pede para deitar o aparelho (o jogo é horizontal).
5. **Ícones mobile em resolução certa** para Android, iPhone e a tela de instalação.

## Decisões

| Item | Decisão | Motivo |
| --- | --- | --- |
| Arte do ícone | **Chico sentado** (1º quadro de `chico_sit.png`, 32×32) sobre o azul-noite do jogo (`#141221`), ampliado **sem suavizar** (vizinho mais próximo) | O sprite já tem 32 px: no favicon de 32 px fica pixel a pixel, e ampliado por inteiros continua nítido em qualquer tamanho |
| Geração dos ícones | Script `scripts/build-icons.mjs` com **`sharp`** (devDependency), `npm run icons`, arquivos versionados em `public/icons/` | Reproduzível; muda o sprite, roda o script de novo |
| Imagem do preview | **1200×630** (`og-image.png`): céu noturno do jogo, logo "Cats of War" em Press Start 2P, os 3 gatos **em ação** (Chico correndo, Nezuko saltando, Neskau correndo, com rastros de golpe) e a chamada "Hack & slash cooperativo · Jogue no navegador" | Formato que WhatsApp, Facebook, X, Discord e Telegram mostram grande; < 300 KB para o WhatsApp não descartar |
| Como gerar o preview | Página de dev `#/og` montada com o CSS e as fontes reais do jogo, fotografada pelo **Chrome headless** (`npm run og`) | Mesma cara da tela de login sem redesenhar em outra ferramenta |
| Endereço do site | `VITE_SITE_URL` (padrão `https://cats-of-war.web.app`), trocado no `index.html` pelo Vite (`%VITE_SITE_URL%`) | As redes exigem URL **absoluta** na imagem; um domínio próprio depois é só mudar a variável |
| Links de sala | **O mesmo preview para todo link** (inclusive `#/lobby?room=…`) | Robôs de preview ignoram o que vem depois do `#`; preview por sala exigiria servidor (fora do plano Spark) |
| App instalável | **Manifesto web** (`manifest.webmanifest`): `display: fullscreen`, `orientation: landscape`, cores do jogo, ícones normais e *maskable* | Chrome, Edge e Android instalam só com o manifesto |
| Service worker | **Nenhum** | Chrome não exige mais para instalar; o jogo é online (salas em tempo real) e cache offline arriscaria versão velha depois de cada deploy |
| Botão "Instalar app" | Item no menu, **só quando dá para instalar**: no Chrome/Edge/Android usa o pedido nativo (`beforeinstallprompt`); no **iPhone/iPad (Safari)** abre um modal com o passo a passo (Compartilhar → Adicionar à Tela de Início). Some quando o jogo já está rodando instalado ou no APK | Sem botão que não faz nada; iOS não tem pedido nativo |
| Aviso de girar | Tela cheia por cima de tudo, com um celular em pixel art girando e "Gire o aparelho", **em todas as telas**, sem botão de fechar | O jogo inteiro (menus e partida) é desenhado deitado |
| Quando mostrar | Aparelho de toque (`pointer: coarse`) **e** aparelho em pé pela **orientação da tela** (`screen.orientation.type`), não pela proporção da janela | Com o teclado aberto na tela deitada, a janela fica "em pé" e o aviso apareceria por engano no login |
| Travar orientação | Ao instalar (`orientation: landscape` no manifesto) e ao entrar em tela cheia, tenta `screen.orientation.lock("landscape")`; se o navegador recusar, fica só o aviso | No Android instalado o aparelho já abre deitado; no navegador comum travar não é permitido |
| Partida com o aviso aberto | A partida **continua** por baixo (é multiplayer, não dá para pausar a sala) | Mesmo comportamento de trocar de aba |

## Ícones e arquivos

Tudo gerado por `npm run icons` a partir do sprite do Chico, em `public/icons/` (servido em `/icons/`):

| Arquivo | Tamanho | Uso |
| --- | --- | --- |
| `favicon.ico` | 16, 32 e 48 px dentro do mesmo arquivo | Navegadores antigos e robôs que pedem `/favicon.ico` (fica na raiz de `public/`) |
| `favicon-16.png`, `favicon-32.png` | 16 e 32 px | Aba do navegador |
| `apple-touch-icon.png` | 180 px, fundo cheio, sem transparência | Tela inicial do iPhone/iPad |
| `icon-192.png`, `icon-512.png` | 192 e 512 px | Manifesto (Android, Chrome, Edge) |
| `icon-maskable-192.png`, `icon-maskable-512.png` | 192 e 512 px, gato dentro da **área segura de 80%** | Android recorta o ícone em círculo/gota sem cortar o gato |
| `og-image.png` (raiz de `public/`) | 1200×630 | Preview do link |

Regras do desenho: ampliação só por múltiplos inteiros do sprite (o gato de 32 px vira 160, 384…), centralizado, com 1 px de contorno escuro para destacar em fundo claro de launcher.

## `index.html`

```html
<meta name="description" content="Hack & slash cooperativo em pixel art: três gatos, golpes, combos e hordas invadindo a casa. Junte a turma e jogue no navegador." />
<link rel="icon" href="/favicon.ico" sizes="48x48" />
<link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png" />
<link rel="icon" type="image/png" sizes="16x16" href="/icons/favicon-16.png" />
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
<link rel="manifest" href="/manifest.webmanifest" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-title" content="Cats of War" />
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />

<meta property="og:type" content="website" />
<meta property="og:site_name" content="Cats of War" />
<meta property="og:title" content="Cats of War" />
<meta property="og:description" content="Hack & slash cooperativo em pixel art: três gatos, golpes, combos e hordas invadindo a casa. Junte a turma e jogue no navegador." />
<meta property="og:url" content="%VITE_SITE_URL%/" />
<meta property="og:image" content="%VITE_SITE_URL%/og-image.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:alt" content="Chico, Nezuko e Neskau partindo para o ataque à noite, com o logo Cats of War" />
<meta property="og:locale" content="pt_BR" />
<meta name="twitter:card" content="summary_large_image" />
```

## Manifesto (`public/manifest.webmanifest`)

- `name` e `short_name`: "Cats of War"; `lang`: `pt-BR`; `id` e `start_url`: `/`; `scope`: `/`.
- `display`: `fullscreen` (com `display_override: ["fullscreen", "standalone"]`); `orientation`: `landscape`.
- `background_color`: `#0b0a14` (tela de abertura); `theme_color`: `#141221`.
- `icons`: 192 e 512 (`purpose: any`) e as duas *maskable* (`purpose: maskable`).
- `categories`: `["games"]`; `description` igual à do preview.

## Instalar app (`src/app/install.ts`)

- Lógica pura e testável: `installState({ standalone, capacitor, hasPrompt, ios })` → `"hidden" | "prompt" | "ios-guide"`.
- Guarda o evento `beforeinstallprompt` (com `preventDefault`) logo no `main.ts`, antes de qualquer tela; o menu escuta mudanças (`appinstalled` some com o item).
- Menu: item **"Instalar app"** com a dica "Atalho na tela inicial, abre em tela cheia." Em `prompt`, chama o pedido nativo; em `ios-guide`, abre o modal com os 2 passos e o ícone de compartilhar.

## Aviso de girar (`src/ui/RotateOverlay.ts`)

- Lógica pura `shouldAskRotate({ coarse, orientationType })`, com reserva para navegadores sem `screen.orientation` (`window.orientation` = 0/180 é em pé).
- Montado uma vez no `main.ts`, por cima do `#app` (`position: fixed`, `z-index` acima de tudo), com `role="alertdialog"` e foco preso enquanto aberto.
- Animação: celular em pixel art girando 90° em degraus (`steps()`), parada quando `prefers-reduced-motion`.
- Escuta `screen.orientation` `change` e `resize`.

## Hospedagem (`firebase.json`)

- `Content-Type: application/manifest+json` para `/manifest.webmanifest`.
- Cache de 1 dia para `/icons/**`, `/favicon.ico` e `/og-image.png` (nomes fixos, então nada de cache eterno).

## Fora de escopo

- Preview diferente por sala ou por partida (precisa de servidor).
- Modo offline e notificações push.
- Ícones e splash do APK (spec 004 pode reaproveitar `npm run icons`).

## Respostas da especificação

1. **Endereço:** `https://cats-of-war.web.app` por enquanto (padrão do `VITE_SITE_URL`).
2. **Ícone:** Chico sozinho.
3. **Aviso de girar:** em todas as telas.
4. **Texto do preview:** foco em ação, não em baratas — o jogo é um hack & slash e vai ganhar mais mobs hostis. Título "Cats of War", descrição "Hack & slash cooperativo em pixel art: três gatos, golpes, combos e hordas invadindo a casa. Junte a turma e jogue no navegador." A imagem mostra os gatos atacando, sem barata em destaque.

## Entregáveis

- `npm run icons` e `npm run og` gerando os arquivos em `public/`.
- `index.html` com favicon, ícones, manifesto e preview.
- `public/manifest.webmanifest`, item "Instalar app" no menu e modal do iOS.
- Aviso de girar em celular em pé.
- Testes da lógica de instalação, do aviso de girar e dos arquivos gerados (tamanhos e presença no `index.html`).
