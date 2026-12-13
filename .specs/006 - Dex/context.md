# Spec 006 — Dex

## Objetivo

1. **Item `Dex` no menu principal.**
2. **Tela da Dex com duas opções:**
   - **Gatos:** a ficha de cada personagem, como no preview da spec 001 ([Catdex](../001%20-%20Modelos/preview.html));
   - **Mobs hostis:** o catálogo dos inimigos. Nesta spec fica vazio, com o aviso de que nenhum mob foi catalogado; a barata entra na spec 007.

```
Menu ─► Dex ─┬─► Gatos ──────► lista dos 3 gatos + ficha do escolhido
             └─► Mobs hostis ─► lista dos mobs + ficha (vazia até a spec 007)
```

## Decisões

| Item | Decisão | Motivo |
| --- | --- | --- |
| Rotas | `#/dex` (as duas opções), `#/dex/gatos?id=chico` e `#/dex/mobs?id=…` | O link abre direto a ficha; voltar no navegador volta para a lista |
| Fonte dos dados | `src/data/characters.json` (spec 001) e `src/data/moves.json` (spec 005). Nada novo no banco | A Dex só mostra dados que o jogo já usa; muda junto com o balanceamento |
| Golpes na ficha | A seção **Habilidades** mostra a passiva e os 4 golpes da spec 005 (tecla, carregamento, formato e descrição), e não só a lista da spec 001 | Os golpes são as habilidades com números definidos; mostrar os dois seria repetido |
| Sprite | O mesmo `SpriteAnimator` das telas, com os botões Sentado, Em pé, Correndo (4 direções) e Salto | Igual à Catdex, usando as spritesheets exportadas |
| Radar | Componente novo `Radar` em SVG, com o gato escolhido cheio e os outros tracejados para comparar | Igual à Catdex; reaproveitado na ficha dos mobs da spec 007 |
| Mobs hostis | A opção já existe nesta spec, com o estado vazio | A spec 007 só acrescenta dados e a ficha, sem mexer na navegação |
| Acesso | Só com login, como o resto do jogo | Mesmo guard das outras telas |
| Fora da Dex | Nada de download de spritesheet nem do quadro "Sistema de atributos" do preview | Eram ferramentas de revisão; no jogo, as fórmulas aparecem ao passar o mouse nos atributos |

## Telas

### `#/dex`: entrada

- **Título:** "Dex".
- **Dois cartões grandes, lado a lado** (empilhados no celular):
  - **Gatos:** os 3 gatos sentados e o contador "3 catalogados";
  - **Mobs hostis:** silhueta e o contador "0 catalogados".
- **Teclado:** setas trocam o cartão, Enter abre, Esc volta ao menu.
- **Botão `Voltar`:** vai ao menu, como na tela de escolha de gato.

### `#/dex/gatos`: ficha

- **Lista à esquerda:** número (#001), sprite sentado, nome e classe.
  - **Teclado:** setas e as teclas 1 a 3 trocam de gato.
  - **Celular:** a lista vira uma fileira no topo.
- **Coluna do sprite:**
  - **Palco:** sprite grande com o chão, a sombra e o número.
  - **Botões de animação:** Sentado, Em pé, Correndo (← ↑ ↓ →) e Salto.
  - **Radar de atributos**, com a legenda dos 3 gatos.
  - **Valores derivados:** HP, Redução de dano, Velocidade, Detectado a, Crítico e Mecânica.
- **Coluna da ficha:**
  - **Cabeçalho:** nome, classe e raça.
  - **Fatos:** altura, peso e comida favorita.
  - **Personalidade:** etiquetas.
  - **Bio.**
  - **Atributos:** barras de 1 a 100, com a fórmula ao passar o mouse, e o total de 360.
  - **Mecânica de classe.**
  - **Habilidades:**
    - a passiva;
    - os 4 golpes, cada um com slot, tecla, carregamento, formato e descrição;
    - o salto.
  - **Forte contra / Fraco contra.**
- **Cor da classe:** acentua o palco, o radar e os títulos, como na Catdex.

### `#/dex/mobs`: catálogo vazio

- Lista vazia com a mensagem "Nenhum mob hostil catalogado ainda. Eles aparecem aqui quando entram no jogo."
- A ficha de mob (com radar, ataques e comportamento) vem na spec 007, reaproveitando os componentes desta spec.

## Estrutura nova

```
src/screens/dex.ts            # entrada (Gatos / Mobs hostis)
src/screens/dexCats.ts        # lista + ficha dos gatos
src/screens/dexMobs.ts        # lista dos mobs (vazia nesta spec)
src/ui/Radar.ts (+ test)      # radar de atributos em SVG
src/ui/DexList.ts             # lista lateral com teclado (setas, números)
src/ui/MoveCard.ts            # golpe na ficha: slot, tecla, carregamento, formato
src/data/dex.ts (+ test)      # entradas da Dex, rótulos de carregamento e formato
src/styles/dex.css
```

## Fora de escopo

- Mobs na Dex (spec 007)
- Desbloquear entradas jogando (tudo aparece desde o início)
- Estatísticas de partidas por gato
- Sons

## Entregáveis

- [x] Item `Dex` no menu e as rotas `#/dex`, `#/dex/gatos` e `#/dex/mobs`
- [x] Ficha dos 3 gatos com sprite animado, radar, derivados, bio, atributos, mecânica, golpes e confrontos
- [x] Catálogo de mobs com o estado vazio
- [x] Navegação por teclado e layout de celular

## Mudanças durante a execução

- **Confrontos:** no `characters.json`, "Forte contra" e "Fraco contra" são textos (`Nome: motivo.`), não listas. A ficha mostra o nome como link para a ficha do outro gato e o motivo embaixo.
- **Fundo da ficha:** a cidade ao fundo fica escurecida na ficha, porque as janelas acesas atrapalhavam a leitura do texto.
- **Coluna do sprite fixa:** no computador, o palco, o radar e os derivados acompanham a rolagem da ficha.
- **`dexMobs()`:** devolve uma lista vazia; a spec 007 passa a ler o `mobs.json`.
