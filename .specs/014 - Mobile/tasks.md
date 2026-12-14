# Tasks — Spec 014: Jogável no celular

Referência: [context.md](./context.md) · depende das specs 002, 007, 009 e 012 · absorve as fases 3 e 4 da spec 004

Uma branch `feat/014-<fase>` por fase e um commit por task. No fim, merge em `release/014-mobile`.

## 0. Validação

- [x] 0.1 Respostas: fases 3 e 4 da spec 004 vêm para cá; só deitado; a "landing" é o login; joystick flutuante; aparelho de referência S25 FE
- [x] 0.2 Revisão deste context.md por você
- [ ] 0.3 Tirar as fases 3 e 4 da spec 004 (na branch `feat/004-capacitor`) e atualizar o `PENDENCIAS.md`

## 1. Base — `feat/014-base`

- [ ] 1.1 `viewport-fit=cover` e `interactive-widget=resizes-content` no `index.html`
- [ ] 1.2 Condições de tela baixa e de toque no CSS (tokens e media queries) e áreas seguras nos contêineres das telas
- [ ] 1.3 Campos com fonte de 16 px e alvos de toque de 44 px
- [ ] 1.4 Campo em foco rolado para a vista com o teclado virtual aberto

## 2. Joystick — `feat/014-joystick`

- [ ] 2.1 Testes de `src/game/joystick.ts` (zona morta, raio máximo, 8 direções, dedo além do raio)
- [ ] 2.2 `src/game/joystick.ts`
- [ ] 2.3 `src/ui/Joystick.ts`: aparece no toque da metade esquerda, só em `pointer: coarse`, marca fraca no canto, um dedo por vez, ignora toques em botões e painéis
- [ ] 2.4 Teclado + joystick no `velocityFor` (teste) no lobby, no treino e na partida
- [ ] 2.5 Dicas trocadas em tela de toque

## 3. Telas de entrada — `feat/014-telas`

- [ ] 3.1 Login, cadastro e verificação em duas colunas
- [ ] 3.2 Menu em grade
- [ ] 3.3 Escolha de gato: cartas compactas, ficha ao lado e botão sempre visível
- [ ] 3.4 Dex: título e abas fixos, só a lista rola
- [ ] 3.5 Resultado da partida cabendo sem rolar

## 4. Jogo — `feat/014-jogo`

- [ ] 4.1 Lobby: painel da sala compacto e ações no canto inferior direito
- [ ] 4.2 Treino: painel em gaveta (botão Painel) e registro no rodapé
- [ ] 4.3 Partida: faixa fina no topo, hordas num botão, aviso e registro compactos
- [ ] 4.4 Botões de golpe com 56 px no toque, longe do joystick e das áreas seguras
- [ ] 4.5 Testes do botão Tela cheia (aparece só com a API e fora do app instalado)
- [ ] 4.6 Botão Tela cheia no menu e no HUD do jogo

## 5. Release e testes — `release/014-mobile`

- [ ] 5.1 Merge das branches `feat/014-*` em `release/014-mobile`
- [ ] 5.2 `npm test` e `npm run build` sem erros
- [ ] 5.3 Chrome com emulação (915×360, 667×375, 740×360, toque): medir a altura de cada tela, sobreposições no treino e na partida, joystick com golpe ao mesmo tempo
- [ ] 5.4 Partida com 3 jogadores: 1 por toque e 2 por teclado
- [ ] 5.5 Marcar os entregáveis no `context.md` e abrir o PR

## 6. No aparelho — você, depois do PR

- [ ] 6.1 No S25 FE, pelo Chrome: login, menu, escolha de gato, treino e uma noite solo inteira só pelo toque
- [ ] 6.2 Repetir com Tela cheia
