# Tasks — Spec 018: HUD compacto e Sair da conta

Referência: [context.md](./context.md) · depende das specs 009, 011, 014, 015 e 016

Uma branch `feat/018-<fase>` por fase e um commit por task. No fim, merge em `release/018-hud`.

## 0. Validação

- [x] 0.1 Respostas: **um botão ☰ só** no topo (Hordas, Som, Tela cheia e Sair dentro dele); **pausa só no solo** (e no treino); logout se chama **Sair da conta**
- [x] 0.2 Revisão deste context.md por você

## 1. Base — `feat/018-base`

- [x] 1.1 Testes: `pausableClock` (parado não avança, retoma de onde parou, pausas somam)
- [x] 1.2 `pausableClock` em `src/match/` (ou `src/ui/clock.ts`)
- [x] 1.3 Variante `danger` no `Button` e ícones pixel `.icon--menu` e `.icon--logout` em `components.css`

## 2. Menu ☰ — `feat/018-menu-jogo`

- [x] 2.1 Testes: `GameMenu` (abre/fecha por ☰, Continuar e Esc; `onOpen`/`onClose`; itens por tela; ação de sair)
- [x] 2.2 Componente `GameMenu` em `src/ui/GameMenu.ts` (botão ☰ + `Overlay` com Continuar, itens da tela e Sair separado)
- [x] 2.3 Partida: troca `.lobby__hud-actions` pelo ☰; Hordas, Som, Tela cheia e Sair no menu; painel de hordas com "Fechar"; ☰ some na tela de resultado
- [x] 2.4 Partida solo: pausa a cena e o relógio (`pausableClock`) com o menu aberto; multiplayer mostra o aviso e não pausa
- [x] 2.5 Treino: ☰ com Som, Tela cheia e Sair do treino; pausa a cena; Esc abre o menu
- [x] 2.6 Praça/sala: ☰ com Som, Tela cheia e Sair do lobby/sala; Esc abre o menu
- [x] 2.7 `FullscreenFab` não aparece nas telas com HUD (teste + regra)

## 3. Sair da conta — `feat/018-logout`

- [x] 3.1 Testes: "Sair da conta" fora da lista, variante `danger`; confirmar sai e vai ao login; cancelar fica
- [x] 3.2 Menu principal: tira "Sair" da lista e põe "Sair da conta" embaixo, vermelho, com ícone; teclado (↓/↑) chega até ele
- [x] 3.3 Modal de confirmação

## 4. Release e testes — `release/018-hud`

- [x] 4.1 Merge das branches `feat/018-*` em `release/018-hud`
- [x] 4.2 `npm test` e `npm run build` sem erros
- [x] 4.3 No Chrome (localhost 4200, desktop e celular deitado 844×390): os casos da seção Testes do `context.md`. Feito em dev na 4300 (a 4200 estava ocupada); o celular deitado num iframe de 844×390 (a janela não redimensiona). Treino e noite solo pausam (tempo parado com o menu aberto); Hordas abre com Fechar; Esc e toque fora fecham; Sair do lobby volta ao menu; Sair da conta confirma e vai ao login. Corrigidos: Som com meia largura no celular sem Tela cheia, e foco da confirmação no botão de sair. Ficaram só no teste automático: aviso do multiplayer (precisa de 2 jogadores) e o item Tela cheia (o Chrome do PC não é tela de toque)
- [x] 4.4 Marcar os entregáveis no `context.md` e abrir o PR (#20)
