# Spec 016 — Contagem regressiva e tela cheia

Depende das specs 003 (sala e contagem), 009 (partida e noite solo), 011 (sons), 014 (celular) e 015 (tela cheia).

## Objetivo

1. **Contagem com sons no multiplayer:** quando pelo menos dois jogadores marcam Pronto, a contagem antes da partida toca um som a cada número.
2. **Solo com Pronto:** a partida solo começa depois que o único gato marca Pronto na praça, com a mesma contagem e os mesmos sons.
3. **Trocar gato no celular:** o modal cabe na tela.
4. **Tela cheia em destaque:** um botão aparece em qualquer tela sempre que a tela cheia estiver desligada.

## Como está hoje

| Item | Hoje | Problema |
| --- | --- | --- |
| Contagem do multiplayer | Já existe: 3 s, "3", "2", "1", "Já!" (`COUNTDOWN_MS`, `countdownLabel`), começa com **2 ou mais** prontos | Sem som |
| Solo | Tela Solo tem **Iniciar** (abre a praça, sem Pronto, sem partida) e **Noite solo** (vai direto para `#/match?solo=1`) | Não há Pronto nem contagem; a praça solo não leva a lugar nenhum |
| Trocar gato | `CatPicker` num `Overlay` de 640 px, 3 cards com sprite de 96 px, padding grande | Em 915×360 o painel é mais alto que a tela e sai por cima e por baixo; o overlay não rola |
| Botão Tela cheia | Só no HUD do lobby, da partida e do treino (`FullscreenToggle`), e o item do menu | Nas outras telas (login, Jogar, Dex, resultado…) não há como voltar à tela cheia depois de sair (gesto de voltar do Android, por exemplo) |

## Decisões

| Item | Decisão | Motivo |
| --- | --- | --- |
| Regra de início (multi) | Continua: **2 ou mais** jogadores na sala e **todos** prontos | Já é a regra (`MIN_PLAYERS`) |
| Duração | Continua **3 s**: "3", "2", "1" e "Já!" | Já é o tempo da sala |
| Sons da contagem | **Bip** em "3", "2" e "1" (mesma nota) e um som **mais agudo e mais longo** em "Já!". Se a contagem for cancelada (alguém tira o Pronto ou sai), um som curto **descendo** | Estilo Game Boy, como os outros (ver memória de sons). Cada aparelho toca quando o número muda na sua tela; não passa pela rede |
| Solo | Solo → **praça** com o botão **Pronto** → contagem → noite solo (`#/match?solo=1`). O botão **Noite solo** sai da tela Solo; **Iniciar** leva à praça como hoje | Pedido. A praça solo passa a ser a sala de espera, igual ao multi |
| Contagem no solo | Local (relógio do aparelho), mesma tela, mesmos números e sons. **Cancelar Pronto** durante a contagem cancela (com o som de cancelar) | Sem rede no solo; mesmo comportamento do multi |
| Trocar gato no solo | Não entra: o gato do solo é o escolhido na tela Solo | Fora do pedido |
| Modal Trocar gato | Em tela baixa (altura ≤ 500 px, o mesmo corte das outras telas): painel com padding menor, sprite menor, texto de aviso numa linha e **altura máxima da tela** com rolagem se ainda faltar espaço. Vale para o `Overlay` todo: nenhum modal passa da altura da tela | Cabe em 915×360, 740×360 e 667×375 sem cortar os botões |
| Botão Tela cheia em destaque | **Um botão flutuante global** (montado no `main.ts`, como o convite da spec 015), visível em **todas as telas** sempre que a tela cheia estiver desligada; some quando ela liga | Pedido. Mesmas condições do botão de hoje: só onde `fullscreenOffered()` (celular ou tablet com a API, fora do app instalado e do APK) |
| Botões do HUD | O `FullscreenToggle` do lobby, da partida e do treino **sai**; o flutuante cobre essas telas | Um botão só, no mesmo lugar em toda tela. O item do menu ("Tela cheia" / "Sair da tela cheia") fica |
| Visual do flutuante | Botão primário (vermelho, piscando), com ícone de tela cheia. **Menu:** no alto, ao centro, com o nome "Tela cheia". **Praça, treino e partida:** só o ícone, à direita, logo abaixo dos botões do HUD. **Outras telas** (Jogar, Dex, login…): só o ícone, no canto superior direito; em Jogar o nome do modo abre espaço | Revisto no Chrome: no alto, ao centro, o botão cobria o título de Jogar (em 667 px), o placar da noite na partida e o painel do HUD no treino. Nenhuma posição única fica livre em todas as telas; o ícone sozinho cabe nos cantos. Abaixo dos modais, longe do joystick e dos golpes |
| Flutuante x avisos | Escondido enquanto o aviso de girar ou o convite da spec 015 estiver aberto | O convite já faz o mesmo papel; o aviso de girar vem antes de tudo |

## Testes

- **Automáticos:**
  - `countdownLabel` e um novo helper que diz qual som tocar quando o número muda (bip em 3, 2, 1; "Já!" no fim; cancelar quando a contagem some antes do "Já!"); não repete o som no mesmo número;
  - sons novos definidos no catálogo (`sounds.ts`) com duração razoável, como os outros;
  - solo: Pronto inicia a contagem; Cancelar Pronto durante a contagem cancela; ao fim vai para a noite solo;
  - botão flutuante: aparece com tela cheia oferecida e desligada; some com a tela cheia ligada, no computador, no iPhone (sem a API), no app instalado, no APK e com o aviso de girar ou o convite abertos.
- **No Chrome:**
  - multi com duas abas: os dois marcam Pronto → contagem com bip em 3, 2, 1 e o som de "Já!" → partida; tirar o Pronto no meio → som de cancelar e a contagem some;
  - solo: Solo → Iniciar → praça → Pronto → contagem com sons → noite solo; Cancelar Pronto no meio cancela;
  - Trocar gato em 915×360, 740×360 e 667×375: o modal inteiro aparece, cards e Cancelar visíveis;
  - tela cheia (emulação de toque): sair da tela cheia em login, menu, Jogar, Dex, lobby, partida, treino e resultado → o botão aparece em destaque; tocar nele liga a tela cheia e ele some.
- Os sons novos aparecem na tela de sons (dev), no grupo **Contagem**, com um botão que toca a contagem inteira no ritmo do jogo.

## Fora de escopo

- Mudar a duração da contagem ou o mínimo de jogadores.
- Trocar gato na praça solo.
- Botão de tela cheia no computador ou no iPhone.

## Entregáveis

- [x] Sons da contagem (bip, "Já!" e cancelar) tocando no multiplayer
- [x] Praça solo com Pronto, contagem e início da noite solo; botão Noite solo removido
- [x] Modal Trocar gato (e todo `Overlay`) cabendo nas telas baixas do celular
- [x] Botão flutuante de tela cheia em todas as telas; botões do HUD removidos (falta conferir num celular)
