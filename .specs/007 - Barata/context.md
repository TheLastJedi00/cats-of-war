# Spec 007 — Barata, o primeiro mob hostil

Depende da spec 006 (Dex). Preview para validar antes de executar: [preview.html](./preview.html) (gerado com `node build-preview.mjs`).

## Objetivo

1. **Barata:** o primeiro mob hostil. É fraca: aguenta poucos golpes e tem ataque fraco.
2. **Mobs hostis na Dex:** a ficha da barata entra no catálogo que a spec 006 deixou vazio.
3. **Salto como esquiva:** o salto da spec 005 passa por cima da investida da barata.

## Números da barata

Todos ficam em `src/data/mobs.json` (o rascunho está em [mobs.json](./mobs.json)); o preview recalcula tudo a partir dele.

| Item | Valor | Motivo |
| --- | --- | --- |
| HP | 60 | Cai com 2 ou 3 patadas |
| Carapaça | 20 (17% de redução) | Mesma fórmula da Pelagem: `C / (C + 100)` |
| Velocidade | 70 px/s passeando, 96 perseguindo | Mais lenta que qualquer gato (o Chico, o mais lento, anda a 122): dá para fugir |
| Mordidinha | Dano base 10, alcance 16 px, aviso 0,25 s, a cada 1,2 s | Ataque fraco de quem encosta |
| Investida | Dano base 18, linha de 110 px em 0,3 s, aviso de 0,5 s, recarga 4 s, empurra 16 px, só de 40 a 110 px | O golpe que ensina a saltar |
| Reaparece | 2 s depois de derrotada, no bueiro | Para o treino não esvaziar |

**Dano no gato:** `DanoBase × (1 − Redução do gato)`, sem a Garra, porque mob não tem atributos de gato.

| Gato | Patada na barata | Patadas para derrubar | Mordidinha | Investida | Barata percebe a |
| --- | --- | --- | --- | --- | --- |
| Chico | 25 | 3 | 5 | 9 | 124 px |
| Nezuko | 31 | 2 | 7 | 12 | 46 px (0 camuflada) |
| Neskau | 25 | 3 | 7 | 13 | 106 px |

Conferidos no preview: a investida tirou 9, 12 e 13 com o gato no chão e 0 com ele saltando, e as patadas para derrubar bateram.

## Comportamento

- **Passeando:** anda em zigue-zague perto do bueiro.
- **Percebe o gato:** quando ele entra no raio de detecção dele (`160 − Furtividade × 1,2 px`, spec 001). A Nezuko camuflada não é percebida; atacar revela.
- **Perseguindo:** vai atrás do gato. Encostada, morde. De 40 a 110 px, com a Investida pronta, empina (aviso de 0,5 s, com "!" e uma faixa vermelha no chão mostrando o caminho) e dispara em linha reta.
- **Desiste:** se o gato passar 3 s a mais de 220 px.
- **Status da spec 005:**
  - atordoada (Barrigada) para tudo, inclusive a investida no aviso;
  - cega (Tempestade de Pelos) perde o alvo e volta a passear;
  - provocada (Miado Trovão) vai atrás de quem provocou;
  - revelada (Arranque) não muda nada, porque a barata não se esconde.

## Salto como esquiva

- A Investida é um golpe em **linha no chão**. Pela regra da spec 005 (`hitsAirborne`), golpes em linha não acertam quem está no ar.
- Se o gato estiver no ar quando a barata passa por ele, aparece "Esquiva!" e ele não toma dano nem empurrão.
- A Mordidinha é corpo a corpo, então acerta mesmo no ar, como a Patada. Na prática quase nunca acontece, porque o salto leva o gato para longe.
- A recarga do salto (5 − Agilidade × 0,03 s) é maior que o aviso, então não dá para pular toda investida sem pensar: o Chico (3,95 s de recarga) precisa escolher a hora.

## Sprite

- 32×32, de lado, olhando para a direita; a esquerda é o espelho. Mesmo estilo e contorno dos gatos.
- **Paleta:** carapaça marrom-avermelhada com brilho, faixa clara no escudo atrás da cabeça, pernas e antenas escuras.
- **Animações:** Parada (4 quadros, antenas balançando), Correndo (4, pernas em tripé), Empinando (4), Investida (2, antenas para trás), Mordida (3), Dano (2, pisca) e Derrotada (4, de barriga para cima mexendo as pernas).
- O gerador fica em `scripts/sprites/mobs.js` e o `scripts/export-sprites.mjs` passa a exportar `public/assets/sprites/barata_<anim>.png`, como os gatos.

## Onde a barata aparece

**Decisão para você validar:** nesta spec ela aparece só no **Campo de treino**, com o botão `Soltar barata` (até 3 de uma vez). O lobby multijogador não muda.
- A IA roda só no navegador de quem está treinando, sem rede.
- No treino o HP do gato não chega a 0 (para em 1), como o botão "Tomar golpe" da spec 005. Derrota e reaparecimento do gato ficam para a spec da partida.
- Os arranhadores continuam no campo. Golpes de área acertam baratas e arranhadores.

## Dex: mobs hostis

- A lista mostra `#M01 Barata` com o sprite parado.
- **Ficha:** palco com o sprite e os botões das animações, ameaça (Fraca), espécie, habitat, tamanho, peso, personalidade, bio, números (HP, Carapaça, velocidade), ataques com aviso e recarga, comportamento, dicas e a tabela "contra cada gato".
- Reaproveita os componentes da spec 006 (`DexList`, palco, estilo da ficha).

## Estrutura nova

```
src/data/mobs.json, mobs.ts (+ test)      # dados e tipos dos mobs
src/combat/roach.ts (+ test)              # IA da barata: máquina de estados pura
src/combat/mobDamage.ts (+ test)          # dano mob → gato e gato → mob
src/game/Roach.ts                         # sprite, sombra, barra de HP, aviso
src/game/targets.ts                       # interface comum de alvo (arranhador e barata)
scripts/sprites/mobs.js                   # gerador do sprite dos mobs
src/screens/dexMobs.ts                    # lista e ficha (spec 006 deixou vazia)
```

## Fora de escopo

- Barata no lobby multijogador e sincronizada pela rede
- Derrota do gato, XP e recompensas
- Outros mobs e enxames
- Sons

## Entregáveis

- [x] `mobs.json` com a barata, e o sprite exportado com as 7 animações
- [x] IA da barata com testes (perceber, perseguir, morder, investida, desistir, status)
- [x] Barata no Campo de treino com o botão `Soltar barata`
- [x] Salto esquivando a investida, com "Esquiva!"
- [x] Ficha da barata na Dex

## Mudanças durante a execução

- **Sem `src/combat/` para a tabela da Dex inventada à mão:** a tabela "contra cada gato" da ficha e os testes usam `mobDamage.ts`, e o teste confirma que o dano bate com o `CatFighter.takeHit` (mesma fórmula da Pelagem).
- **Gato camuflado:** se a barata já estava atrás do gato e ele se camufla longe dela, ela perde o alvo (evento `lost`). Encostar continua revelando.
- **Atordoar no aviso:** cancela a investida e a recarga de 4 s conta igual, para o Chico não travar a barata em loop.
- **Empurrão no gato:** dura 0,12 s, é metade no Chico (mecânica do Tank) e não acontece com a Muralha de Pelos nem no ar.
- **A barata não colide com os objetos da praça:** anda por cima de bancos e caixotes (é um inseto) e fica presa só aos limites do mundo.
- **Sangramento:** virou a classe `Bleed` em `targets.ts`, usada pelo arranhador e pela barata.
- **Bueiro:** fica entre os dois bancos de baixo do campo de treino; as baratas saem dele em 3 posições, para não nascerem empilhadas.
- **Botão:** mostra o contador (`Soltar barata (1/3)`) e desliga ao chegar a 3.
