# Tasks — Spec 016: Contagem regressiva e tela cheia

Referência: [context.md](./context.md) · depende das specs 003, 009, 011, 014 e 015

Uma branch `feat/016-<fase>` por fase e um commit por task. No fim, merge em `release/016-contagem`.

## 0. Validação

- [x] 0.1 Respostas: solo vai à praça com Pronto (o botão Noite solo sai); botão de tela cheia em destaque em todas as telas sempre que ela estiver desligada
- [ ] 0.2 Revisão deste context.md por você

## 1. Sons da contagem — `feat/016-sons-contagem`

- [x] 1.1 Testes: helper que diz qual som tocar quando o número da contagem muda (bip em 3, 2, 1; "Já!" no fim; cancelar quando a contagem some antes do fim; sem repetir no mesmo número)
- [x] 1.2 Partituras novas em `sounds.ts` (bip, "Já!" e cancelar), estilo Game Boy, com teste de duração
- [x] 1.3 Os novos sons no banco de sons (`/sounds`), grupo Contagem com a contagem inteira no ritmo
- [x] 1.4 Lobby multi toca os sons pela contagem (`tick` do `lobby.ts`)

## 2. Solo com Pronto — `feat/016-solo-pronto`

- [x] 2.1 Testes: Pronto inicia a contagem local de 3 s; Cancelar Pronto no meio cancela; no fim pede a noite solo
- [x] 2.2 Praça solo com o botão Pronto e a mesma tela de contagem e sons do multi; no fim vai para `#/match?solo=1`
- [x] 2.3 Tela Solo sem o botão Noite solo

## 3. Modal Trocar gato — `feat/016-modal-celular`

- [x] 3.1 `Overlay` com altura máxima da tela e rolagem quando faltar espaço
- [x] 3.2 Trocar gato compacto em tela baixa (altura ≤ 500 px, o mesmo corte das outras telas): menos padding, sprite menor, aviso numa linha
- [x] 3.3 Conferir em 915×360, 740×360 e 667×375: cards e Cancelar visíveis (painel de 310 px, sem rolar, nos três)

## 4. Tela cheia em destaque — `feat/016-tela-cheia-destaque`

- [x] 4.1 Testes: quando o botão flutuante aparece (oferecida e desligada; some com tela cheia ligada, computador, iPhone, app instalado, APK, aviso de girar ou convite abertos)
- [x] 4.2 Botão flutuante global montado no `main.ts`: primário, ícone + "Tela cheia", alto ao centro, abaixo dos modais
- [x] 4.3 Tirar o `FullscreenToggle` do HUD do lobby, da partida e do treino (o item do menu fica)

## 5. Release e testes — `release/016-contagem`

- [x] 5.1 Merge das branches `feat/016-*` em `release/016-contagem`
- [x] 5.2 `npm test` e `npm run build` sem erros
- [x] 5.3 No Chrome: multi com duas abas (bip ×3, "Já!" e partida; cancelar no meio), solo do Iniciar até a noite, Trocar gato nos três tamanhos, botão Tela cheia em menu, Jogar, Dex, praça, treino e partida (667, 740 e 915 px). A tela cheia de verdade não liga na janela do teste (o Chrome responde "not granted"); o esconder e voltar foi conferido simulando o evento. Falta conferir num celular
- [x] 5.4 Marcar os entregáveis no `context.md` e abrir o PR (#18)
