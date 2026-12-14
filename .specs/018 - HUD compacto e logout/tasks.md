# Tasks — Spec 018: HUD compacto e Sair da conta

Referência: [context.md](./context.md) · depende das specs 009, 011, 014, 015 e 016

Uma branch `feat/018-<fase>` por fase e um commit por task. No fim, merge em `release/018-hud`.

## 0. Validação

- [x] 0.1 Respostas: **um botão ☰ só** no topo (Hordas, Som, Tela cheia e Sair dentro dele); **pausa só no solo** (e no treino); logout se chama **Sair da conta**
- [ ] 0.2 Revisão deste context.md por você

## 1. Base — `feat/018-base`

- [ ] 1.1 Testes: `pausableClock` (parado não avança, retoma de onde parou, pausas somam)
- [ ] 1.2 `pausableClock` em `src/match/` (ou `src/ui/clock.ts`)
- [ ] 1.3 Variante `danger` no `Button` e ícones pixel `.icon--menu` e `.icon--logout` em `components.css`

## 2. Menu ☰ — `feat/018-menu-jogo`

- [ ] 2.1 Testes: `GameMenu` (abre/fecha por ☰, Continuar e Esc; `onOpen`/`onClose`; itens por tela; ação de sair)
- [ ] 2.2 Componente `GameMenu` em `src/ui/GameMenu.ts` (botão ☰ + `Overlay` com Continuar, itens da tela e Sair separado)
- [ ] 2.3 Partida: troca `.lobby__hud-actions` pelo ☰; Hordas, Som, Tela cheia e Sair no menu; painel de hordas com "Fechar"; ☰ some na tela de resultado
- [ ] 2.4 Partida solo: pausa a cena e o relógio (`pausableClock`) com o menu aberto; multiplayer mostra o aviso e não pausa
- [ ] 2.5 Treino: ☰ com Som, Tela cheia e Sair do treino; pausa a cena; Esc abre o menu
- [ ] 2.6 Praça/sala: ☰ com Som, Tela cheia e Sair do lobby/sala; Esc abre o menu
- [ ] 2.7 `FullscreenFab` não aparece nas telas com HUD (teste + regra)

## 3. Sair da conta — `feat/018-logout`

- [ ] 3.1 Testes: "Sair da conta" fora da lista, variante `danger`; confirmar sai e vai ao login; cancelar fica
- [ ] 3.2 Menu principal: tira "Sair" da lista e põe "Sair da conta" embaixo, vermelho, com ícone; teclado (↓/↑) chega até ele
- [ ] 3.3 Modal de confirmação

## 4. Release e testes — `release/018-hud`

- [ ] 4.1 Merge das branches `feat/018-*` em `release/018-hud`
- [ ] 4.2 `npm test` e `npm run build` sem erros
- [ ] 4.3 No Chrome (localhost 4200, desktop e celular deitado 844×390): os casos da seção Testes do `context.md`
- [ ] 4.4 Marcar os entregáveis no `context.md` e abrir o PR
