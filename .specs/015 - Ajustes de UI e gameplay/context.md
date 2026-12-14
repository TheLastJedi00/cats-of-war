# Spec 015 — Ajustes de UI e gameplay

Depende das specs 005 (golpes), 011 (sons), 012 (app) e 014 (celular).

## Objetivo

1. **Tela cheia:** corrigir o botão que some depois de ligar a tela cheia.
2. **Ritmo:** salto e Patada recarregam mais rápido, iguais para todos os gatos.
3. **Especiais de 10 s,** com o som acompanhando o efeito.
4. **Menu em uma coluna,** com um item **Jogar** que abre as opções.

## Como está hoje

| Item | Hoje | Problema |
| --- | --- | --- |
| Botão Tela cheia | Some quando a tela cheia está ligada | A regra que esconde o botão no app instalado usa `display-mode: fullscreen`, e isso também vale na tela cheia do navegador. Liga no treino → volta ao menu → o item sumiu, e o HUD também fica sem o botão |
| Recarga do salto | 5 − Agilidade × 0,03 s (2,15 a 3,95 s) | Lento demais |
| Intervalo da Patada | 1,0 − Agilidade × 0,004 s (0,62 a 0,86 s) | Mais longo que a animação |
| Muralha de Pelos (Chico) | 4 s | Curto |
| Tempestade de Pelos (Nezuko) | 3 s, 20 de dano por segundo (60 no total) | Curto |
| Três da Manhã (Neskau) | 5 s | Curto |
| Sons dos especiais | Cerca de 1 s cada | Acabam bem antes do efeito |
| Menu | Grade de 2 colunas: Solo, Treino, Multiplayer, Dex, Instalar app, Tela cheia, Sair | Espaço mal aproveitado; em jogos de celular as opções ficam numa coluna |

## Decisões

| Item | Decisão | Motivo |
| --- | --- | --- |
| Tela cheia | O botão só some no app instalado ou no APK. Na tela cheia do navegador ele continua no menu ("Sair da tela cheia") | Corrige o bug sem mudar o resto da spec 014. No HUD ele segue sumindo com a tela cheia ligada, por falta de espaço |
| Salto | Recarga fixa de **1 s** para todos os gatos | Pedido. A Agilidade deixa de influir aqui |
| Patada | Intervalo fixo de **0,5 s** para todos (o tempo da animação) | Pedido. A Agilidade deixa de influir aqui |
| Especiais | Os três passam a durar **10 s** | Pedido |
| Tempestade de Pelos | A nuvem dura 10 s e cega o tempo todo, mas o dano total continua **60** (6 por segundo, 10 vezes) | O especial fica mais longo sem ficar muito mais forte |
| Som dos especiais | Nos três: abertura (o som de hoje) + **zumbido 8-bit baixinho em loop** durante o efeito + **som curto de fim** quando acaba | O som acompanha o efeito. Estilo Game Boy, como os outros. Partituras em `preview-sounds.ts` |
| Menu | **Uma coluna:** Jogar, Dex, Instalar app (quando dá), Tela cheia (quando dá) e Sair | Pedido |
| Jogar | Abre um modal com **Solo**, **Multiplayer** e **Treino**. Cada um leva à escolha de gato do modo, como hoje | Pedido. O Treino sai do menu e vai para o modal |

### Recarga e Dex

- A Dex mostra a recarga do salto e a fórmula da Patada. As duas passam a dizer **1 s** e **0,5 s**.
- Em `moves.json`, as fórmulas viram valores fixos.

## Testes

- **Automáticos:**
  - recarga do salto 1 s e intervalo da Patada 0,5 s para os três gatos;
  - Muralha e Três da Manhã ativos por 10 s;
  - Tempestade: 10 acertos de 6 em 10 s (60 no total);
  - botão Tela cheia: aparece na tela cheia do navegador, some no app instalado e no APK;
  - sons de zumbido e de fim definidos para os três especiais.
- **No Chrome:**
  - ligar a tela cheia no treino e voltar ao menu: o item continua lá;
  - treino com cada gato: tempos do salto, da Patada e dos especiais; o zumbido começa e para junto com o efeito;
  - menu em uma coluna nos três tamanhos da spec 014 (915×360, 740×360, 667×375), sem rolar;
  - Jogar abre o modal; cada opção leva ao modo certo; Esc e Cancelar fecham.

## Fora de escopo

- Mudar a recarga dos outros golpes ou a forma de ganhar Energia.
- Rebalancear dano e HP por causa dos especiais mais longos.

## Entregáveis

- [x] Botão Tela cheia que não some no menu (com testes; falta conferir num celular)
- [x] Salto em 1 s e Patada em 0,5 s
- [x] Especiais de 10 s, com zumbido e som de fim nos três
- [x] Menu em uma coluna com Jogar abrindo Solo, Multiplayer e Treino
