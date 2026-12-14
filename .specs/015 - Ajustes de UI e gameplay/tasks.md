# Tasks — Spec 015: Ajustes de UI e gameplay

Referência: [context.md](./context.md) · depende das specs 005, 011, 012 e 014

Uma branch `feat/015-<fase>` por fase e um commit por task. No fim, merge em `release/015-ajustes`.

## 0. Validação

- [x] 0.1 Respostas: Tempestade mantém 60 de dano no total; som com abertura, zumbido e fim nos três especiais (a Neskau também); o Treino vai para o modal de Jogar
- [x] 0.2 Revisão deste context.md por você

## 1. Tela cheia — `feat/015-tela-cheia`

- [x] 1.1 Teste: o botão aparece na tela cheia do navegador e some no app instalado e no APK
- [x] 1.2 Correção: `display-mode: fullscreen` só conta como app instalado quando a página não está em tela cheia

## 2. Ritmo — `feat/015-ritmo`

- [x] 2.1 Testes: salto 1 s e Patada 0,5 s para os três gatos
- [x] 2.2 Recargas fixas em `formulas.ts`, `moves.json` e na Dex

## 3. Especiais — `feat/015-especiais`

- [x] 3.1 Testes: Muralha e Três da Manhã por 10 s; Tempestade com 10 acertos de 6
- [x] 3.2 Durações de 10 s e o dano da Tempestade dividido em 10 acertos (treino e partida), com os textos do registro e da Dex
- [x] 3.3 Zumbido em loop e som de fim para os três especiais, parando junto com o efeito
- [x] 3.4 Os novos sons no banco de sons (`/sounds`)

## 4. Menu — `feat/015-menu`

- [x] 4.1 Menu em uma coluna: Jogar, Dex, Instalar app, Tela cheia e Sair
- [x] 4.2 Modal Jogar com Solo, Multiplayer e Treino (Esc e Cancelar fecham, foco no primeiro item)
- [x] 4.3 Caber sem rolar em 915×360, 740×360 e 667×375

## 5. Release e testes — `release/015-ajustes`

- [x] 5.1 Merge das branches `feat/015-*` em `release/015-ajustes`
- [x] 5.2 `npm test` e `npm run build` sem erros
- [x] 5.3 No Chrome: tela cheia ida e volta, os tempos no treino com cada gato, o zumbido, o menu e o modal
- [x] 5.4 Marcar os entregáveis no `context.md` e abrir o PR

## 6. Convite para tela cheia — `feat/015-convite-tela-cheia`

Melhoria pedida depois do merge do PR #16: branch a partir da `main` e PR contra a `main`.

- [x] 6.1 Testes: quando o convite aparece (celular deitado, tela cheia disponível, ainda sem resposta)
- [x] 6.2 Modal com Aceitar e Recusar, montado depois do aviso de girar
- [x] 6.3 No Chrome (celular emulado): em pé só o aviso de girar; deitado o convite; Aceitar e Recusar
