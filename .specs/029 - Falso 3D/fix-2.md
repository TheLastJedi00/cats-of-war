# Fix 029.2 — Luz da TV saindo da tela inteira

Problema visto depois do merge da spec 029 (e do fix 029 em `fix.md`):

- A luz da TV vem de **um ponto pequeno** e não tem relação com a TV.

A spec 029 já está em `main`: a correção vai no branch `fix/029-luz-da-tv` com PR para `main`.

---

## 1. Luz da TV pontual

**O que acontece (visto no Chrome, noite solo, Alto):** a luz nasce de um ponto no meio da borda de trás do rack e abre um leque estreito para o sofá. A tela da TV tem 13 tiles de largura, e a área da luz no jogo (o `cone` da TV em `house.json`, de onde as baratas fogem) é uma faixa larga, de 13 tiles na tela até 19 tiles no sofá. A luz que se vê não cobre essa área: os cantos da faixa ficam escuros, e o meio do rack parece uma lanterna.

**Causa:** `roomLights` (`src/game/hd/lights.ts`, spec 028) põe **uma** luz `tv` em cone no centro do rack (`RACK.rect`), virada para cima, com abertura de 1,9 rad. Um cone saindo de um ponto não consegue desenhar uma faixa que já nasce larga.

**Correção:** a luz da TV vira **3 luzes em cone** distribuídas ao longo da tela, derivadas do **mesmo polígono** que a regra de jogo usa (`TV.cone` de `houseEvents.ts`):

| Item | Como fica |
| --- | --- |
| Onde nascem | Em 1/6, 3/6 e 5/6 da borda da tela do polígono (`[40,26]–[53,26]`), um pouco atrás dela (2 tiles), para o leque já ter largura ao passar pela tela |
| Para onde apontam | Cada uma para o ponto correspondente da borda do sofá (`[37,9.2]–[56,9.2]`): as de fora abrem levemente para os lados, como a faixa |
| Raio e altura | 1,6 × a distância até o sofá, `zNormal 0.6` (com 1,2× e luz baixa, o lado do sofá ficava com 1–2% de luz) |
| Abertura | `inner 0.6`, `outer 1.6` rad: os leques vizinhos se sobrepõem e a faixa fica contínua |
| Intensidade | Noite **0,65** cada; dia **0,04** cada. Calibrada no Chrome: com 0,3 a faixa quase não aparecia |
| Cintilação | A mesma de antes, igual nas 3 |
| Ids | `tv:0`, `tv:1`, `tv:2` (somem juntas com a TV desligada ou quebrada) |

**Limite de luzes:** a sala passa de 7 para 9 luzes fixas. Com 3 holofotes, os 12 lugares acabariam e os flashes de golpe nunca apareceriam à noite. `MAX_LIGHTS` sobe de **12 para 14** (2 flashes à noite com 3 gatos). O custo é o laço do shader de luz, de 12 para 14 passos por pixel.

**Testes** (`src/game/hd/lights.test.ts`):
- Com a TV ligada à noite, todo ponto do polígono da TV ganha luz visível em relação à TV desligada.
- A faixa é uniforme: logo depois do rack, os cantos recebem pelo menos 60% da luz do centro (hoje recebem quase nada).
- Fora do polígono, ao lado do rack, a TV quase não ilumina.
- À noite, o brilho (luminância) da faixa não passa de 0,9. O canal azul pode saturar (TV azulada sobre a noite azul), que no jogo é azul forte e não branco.
- O teste de "piso de dia não estoura" do fix 029 continua passando (por canal).

**Arquivos:** `src/game/hd/lights.ts`, `src/game/hd/lights.test.ts`, `src/game/hd/quality.ts` (`MAX_LIGHTS`).

## 2. Verificação

- `npm test` e `npm run build`.
- Chrome, noite solo, nível Alto: com a TV ligada, a luz sai da largura da tela e cobre a faixa até o sofá; desligada, some; de dia, o piso não estoura perto do rack.

## 3. Execução

- Conferido no Chrome (Alto): à noite a faixa sai da largura da TV e chega ao sofá; de dia é discreta e o piso não estoura.
- Valores ajustados no teste (raio, altura, abertura e intensidade) estão na tabela acima.
