# Spec 014 — Jogável no celular

Depende das specs 002 (telas), 007 (treino), 009 (partida) e 012 (aviso de girar). Absorve as fases 3 (joystick) e 4 (telas no celular) da spec 004, que fica só com o APK.

## Objetivo

1. **Sem rolagem** nas telas com o celular deitado: login, cadastro, menu, escolha de gato, lobby e resultado cabem inteiros.
2. **Treino e partida usáveis:** painéis que não cobrem o jogo.
3. **Andar pelo toque:** joystick virtual flutuante, junto com os botões de golpe que já existem.

Vale no navegador do celular (e, depois, no APK da spec 004).

## Como está hoje (medido em 915×360, o S25 FE deitado no Chrome)

| Tela | Altura do conteúdo | Problema |
| --- | --- | --- |
| Login | 672 px | Quase duas telas: o formulário fica abaixo do logo |
| Menu | 622 px | Rolagem para chegar em Dex e Sair |
| Escolha de gato | 1202 px | Três telas: cartas, depois a ficha, depois o botão |
| Dex (início) | 506 px | Rolagem curta |
| Dex gatos / mobs | 2526 / 2069 px | Listas longas: a rolagem é esperada, mas o título e as abas vão embora junto |
| Treino | painel de 300×454 px | O painel passa da tela, cobre um terço do jogo e o registro escreve por cima dele; a dica do teclado cobre o botão Sair |
| Partida | — | A dica do teclado cobre o relógio; o painel de hordas fica por baixo dos botões de golpe; o aviso de horda cobre o gato |
| Andar | — | Só pelo teclado (WASD/setas): no celular não dá para sair do lugar |

**Causa principal:** as telas só se adaptam pela **largura** (`max-width`). Deitado, o celular é largo como um notebook e recebe o layout de computador, mas tem menos de 400 px de altura.

## Aparelho de referência

| Item | Valor |
| --- | --- |
| Aparelho | **Samsung S25 FE**, deitado |
| Tela útil | **915×412** (app instalado, APK ou tela cheia) e **915×~360** no Chrome com a barra de endereço |
| Altura de referência | **360 px** (tem que caber sem rolar) |
| Conferir também | 667×375 (iPhone SE) e 740×360 (Android pequeno) |
| Orientação | **Só deitado** em todas as telas (o aviso de girar da spec 012 continua) |

## Decisões

| Item | Decisão | Motivo |
| --- | --- | --- |
| Quando o layout muda | Duas condições em CSS: **tela baixa** `(max-height: 500px)` muda o layout; **toque** `(pointer: coarse)` mostra joystick, alvos maiores e dicas de toque | Resolve a causa (altura) sem depender do aparelho; um notebook com tela de toque ganha o joystick sem perder o layout de computador |
| Rolagem | Nenhuma tela de formulário ou menu rola em 360 px. **Exceções:** listas da Dex (rola só a lista, título e abas fixos), texto longo dentro de um painel (rola só o painel) e quando o teclado virtual está aberto | O que é lista continua lista; o resto cabe |
| Teclado virtual | `interactive-widget=resizes-content` no viewport e o campo em foco rolado para a vista | No Android a página encolhe acima do teclado, em vez de o teclado cobrir o campo |
| Alvos de toque | Pelo menos **44 px**; botões de golpe com pelo menos **56 px** | Padrão de acessibilidade; golpes são apertados às pressas |
| Fonte dos campos | **16 px** ou mais | Com menos, o iPhone dá zoom ao focar e o layout sai do lugar |
| Áreas seguras | `viewport-fit=cover` e `env(safe-area-inset-*)` em HUD, botões e telas | Deitado, o recorte da câmera fica numa lateral; nada importante embaixo dele |
| Tela cheia | Botão **Tela cheia** no menu e no HUD do jogo, só quando o navegador permite (Android) e o app não está instalado | Ganha os ~50 px da barra de endereço (360 → 412). No iPhone o Safari não deixa, então o botão some |

### Joystick virtual (vindo da spec 004)

- **Flutuante:** aparece onde o polegar encosta na **metade esquerda** da tela; some ao soltar. Uma marca fraca no canto inferior esquerdo mostra que ele existe.
- **Só em tela de toque** (`pointer: coarse`), no lobby, no treino e na partida.
- **Lógica pura** em `src/game/joystick.ts`, com testes: recebe a base e o dedo; zona morta de **12%**, raio máximo de **56 px**; devolve **8 direções** como as teclas (`up/down/left/right`), que entram no mesmo `velocityFor` do teclado.
- Teclado e joystick juntos (somam as direções).
- **Vários dedos:** joystick e botões de golpe ao mesmo tempo (cada um segue o próprio dedo).
- Toques na metade esquerda que caem em botões e painéis não abrem o joystick.
- Velocidade sempre a da Agilidade: o joystick só dá a direção (andar devagar fica fora).

### Telas

| Tela | Em tela baixa (≤ 500 px de altura) |
| --- | --- |
| **Login / cadastro** | Duas colunas: logo e frase à esquerda (menores), formulário à direita. Cadastro com os campos em duas colunas (username e e-mail; senha e repetir). Gatos e prédios do fundo encolhem |
| **Verificação de e-mail** | Mesmo arranjo do login |
| **Menu** | Título menor à esquerda; botões em grade de 2 colunas à direita |
| **Escolha de gato** | Três cartas compactas (sprite, nome e classe) à esquerda; ficha do gato à direita, com o texto rolando dentro dela; botão de confirmar sempre visível no canto inferior direito |
| **Dex** | Título e abas fixos; só a lista rola; ficha ao lado da lista |
| **Lobby** | Painel da sala compacto (código e as 3 vagas, uma linha cada); `Trocar gato` e `Pronto` no canto inferior direito, longe do joystick |
| **Treino** | O painel vira **gaveta**: fechada por padrão, botão **Painel** no canto superior esquerdo abre por cima do jogo (com rolagem própria) e fecha. Registro com 2 linhas no rodapé central, sem passar por cima de nada |
| **Partida** | **Faixa fina no topo:** HP e energia do gato, relógio, pontos e baratas. Hordas viram um botão que abre a lista. Aviso de horda pequeno no topo central. Registro com 2 linhas |
| **Resultado** | Cabe sem rolar; botão de voltar sempre visível |
| **Dicas** | Em tela de toque, "WASD anda · J K L I golpes…" vira "Arraste no lado esquerdo para andar"; some sozinha como hoje |

## Testes

- **Vitest:**
  - `joystick.ts`: zona morta, raio máximo, 8 direções, dedo além do raio;
  - teclado + joystick somando no `velocityFor`;
  - botão Tela cheia: aparece só com a API de tela cheia e fora do app instalado.
- **Chrome com emulação de celular** (915×360, 667×375 e 740×360, deitado, toque):
  - cada tela cabe sem rolar (medido: altura do conteúdo ≤ altura da tela), menos as exceções;
  - nada se sobrepõe no treino e na partida;
  - o joystick move o gato no lobby, no treino e na partida, com um golpe apertado ao mesmo tempo;
  - partida com 3 jogadores (1 por toque, 2 por teclado em outras abas).
- **No S25 FE (você):** login, menu, escolher gato, treino e uma noite solo inteira só pelo toque, no Chrome e com Tela cheia.

## Fora de escopo

- Modo em pé (retrato)
- APK, barra de status nativa e botão Voltar do Android (spec 004)
- Joystick com velocidade proporcional
- Controle físico (gamepad) e vibração
- Mudar a posição ou o tamanho dos controles pelo jogador

## Entregáveis

- [x] Todas as telas cabem em 915×360 sem rolar (menos as exceções)
- [x] Treino com o painel em gaveta e partida com HUD compacto
- [x] Joystick virtual flutuante no lobby, no treino e na partida
- [x] Alvos de toque, fontes dos campos e áreas seguras
- [ ] Botão Tela cheia no Android (implementado e com testes; falta conferir no S25 FE, task 6.2)
