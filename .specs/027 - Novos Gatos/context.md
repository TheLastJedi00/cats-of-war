# Spec 027 — Novos Gatos

Depende das specs 001 (modelos e atributos), 005 (moveset e habilidades), 006 (Dex), 008 (mapa), 009 (partida), 011 (efeitos sonoros), 022 (seleção de gatos) e 024 (pontuação e pódio).

> **Foco desta spec:** expandir o elenco jogável do *Cats of War* de 3 para **5 gatos**, inaugurando duas novas classes de RPG — **All-Rounder** com o **Cabral** (gato laranja de barriga branca) e **Support** com a **Coraline** (gata frajola) — e deixando o código, as telas e as regras de rede preparados para novos gatos.

## Objetivo

1. **Introduzir a classe All-Rounder (`allrounder`) com o Cabral (#4):** atacante equilibrado com foco em **Garra**, versátil entre médio alcance, bote em área e um especial caótico em que ele se debate em todas as direções acertando qualquer barata por perto.
2. **Introduzir a classe Support (`support`) com a Coraline (#5):** suporte atenta com foco em **Instinto**, que arremessa **caças trazidas da rua** (ferindo as baratas no caminho) para o time comer e recuperar vida, e invoca **filhotes** que formam par com os gatos dos outros jogadores.
3. **Dar variedade real na seleção multiplayer:** manter salas de até **3 jogadores** (`seats` `0..2`), agora escolhendo entre **5 gatos** com papéis distintos (Tank, Stealth, Speedster, All-Rounder e Support).
4. **Completar a cobertura de atributos:** cada um dos 5 gatos passa a liderar um atributo diferente do sistema de 360 pontos (Chico em Vigor/Pelagem, Nezuko em Furtividade, Neskau em Agilidade, Cabral em Garra e Coraline em Instinto).

## Decisões definidas

| Item | Decisão | Motivo |
| --- | --- | --- |
| Novos gatos | **Cabral** (#4, laranja de barriga branca, **All-Rounder**) e **Coraline** (#5, frajola, **Support**) | Expandem o trio inicial com os dois papéis clássicos de RPG que faltavam |
| Cores das classes | `allrounder`: `#e86f2c` (laranja) · `support`: `#34c78a` (verde-água) | Contraste claro com Tank (`#4a90e2`), Stealth (`#9b6bdf`) e Speedster (`#f5a623`) |
| Orçamento de atributos | **360 pontos** para cada gato (regra da spec 001) | Mantém equilíbrio com o elenco atual |
| Limite da sala | Continua **até 3 jogadores** por sala (`seats` `0..2`), um gato por jogador | 5 gatos para 3 vagas permite composições variadas sem alterar o balanceamento das noites |
| Duração dos especiais | **`10 s`** para o *Surto Laranja* e a *Ninhada em Ação* | Mesma duração dos especiais atuais em `moves.json` |
| Especial do Cabral | Fica **se debatendo em todas as direções**, atacando automaticamente qualquer barata que entrar no raio de ataque dele | Captura o humor caótico de gato laranja e funciona como limpeza de horda em volta de si |
| Especial da Coraline | **Invoca 1 filhote por aliado** (no solo/treino, `2` com a própria Coraline), que acompanha o parceiro e ataca baratas próximas | Identidade única de suporte no co-op; a regra por aliado escala sozinha se a sala crescer |
| Cura da Coraline | Vem de **itens no chão** (caças e petiscos) que qualquer gato pega, mais a aura passiva *Ronronar* (`3 HP/s`) | Suporte ativo, que depende de mira e posicionamento, não de cura passiva |
| Cura sem canal gato → gato | Quem recebe a cura aplica **no próprio gato**: ao pegar um item ou ao estar a até `96 px` da Coraline (posição do `RoomChannel`) | Cada jogador continua dono do próprio HP (spec 009); não é preciso enviar cura pela rede |
| Crédito dos filhotes | Dano e abates dos filhotes contam para a **Coraline** | O especial é dela; sem isso a Support quase nunca sobe no pódio (spec 024) |
| Novo status de combate | **`slow` (Lentidão)** — reduz velocidade de movimento em 35% | Usado pela *Bola de Pelo* do Cabral e pelo *Sopro Protetor* da Coraline |
| Formatos de golpe | Sem formatos novos em `shapes.ts`: *Bola de Pelo* e *Presente da Rua* = `line`; *Bote na Presa* = `circle_target` com deslocamento; *Surto Laranja* = `self` com `ticks` | Reaproveita o que já existe; nada de entidade de projétil na rede |
| Vantagens (Dex) | **Cabral vence Coraline.** Cabral fica **sem fraqueza** e Coraline **sem vantagem** até o próximo gato fechar o novo trio | Cada gato deve ter uma vantagem e uma fraqueza; o 6º gato completa o ciclo |
| Embaixo dos móveis | O Cabral também é bloqueado onde o Chico é (`"blocks": ["chico", "cabral"]` em `house.json`) | Gato grande (`29 cm`, `5,4 kg`) |
| Ritmo de animação | `ANIM_PACE.allrounder = 1.05` · `ANIM_PACE.support = 1.0` | Mantém a escala entre Tank (`0.75`) e Speedster (`1.4`) |

---

## 1. Cabral (#4) — All-Rounder

### Ficha (`src/data/characters.json`)

| Campo | Valor |
| --- | --- |
| `id` | `cabral` |
| `number` | `4` |
| `name` | **Cabral** |
| `breed` | Gato laranja de barriga branca (SRD) |
| `class` | `allrounder` (**All-Rounder**) |
| `palette` | Laranja tigrado com focinho, peito, barriga e patinhas brancas, olhos âmbar, curativo na testa |
| `height` / `weight` | `29 cm` / `5,4 kg` |
| `favoriteFood` | Frango roubado da mesa dos donos |
| `personality` | Fujão, Briguento, Caótico |
| `bio` | Cabral é um laranja de barriga branca que mora num apartamento do terceiro andar, mas passa mais tempo do lado de fora do que dentro. Toda janela entreaberta é uma rota de fuga, e toda volta para casa vira guerra com os próprios donos: morde o tornozelo de quem passa, derruba o copo da mesa olhando nos olhos e ataca qualquer pé que se mexa debaixo do cobertor. Na rua, desfila pelo muro de peito estufado, rosna para os cachorros e cobra "pedágio" dos gatos da vizinhança. O curativo na testa é lembrança da última briga, que, segundo ele, nem foi tão feia assim. Ele não procura briga: só não recusa nenhuma. |
| `strongAgainst` | **Coraline:** a Fúria cura a cada patada e o *Surto Laranja* desmancha o grupo que ela segura junto. |
| `weakAgainst` | Ninguém por enquanto (o próximo gato fecha o trio). |

### Classe All-Rounder

| Campo | Valor |
| --- | --- |
| `id` | `allrounder` |
| `name` | **All-Rounder** |
| `color` | `#e86f2c` |
| `mechanic` | **Fúria** |
| `mechanicDescription` | Acertar ataques acumula Fúria (+dano). No máximo de acúmulos, as patadas recuperam parte do dano causado como HP. |

### Atributos do Cabral (soma = 360)

| Atributo | Valor | Derivado | Destaque |
| --- | ---: | --- | --- |
| **Vigor** | `65` | `690 HP` | Entre Chico (`870`) e Neskau (`630`) |
| **Garra** | `85` | `×1,42` dano | **Maior Garra do jogo** |
| **Pelagem** | `60` | `37,5%` redução | Aguenta trocação corpo a corpo |
| **Agilidade** | `65` | `158 px/s` | Mobilidade equilibrada |
| **Furtividade** | `30` | `124 px` detecção | Igual ao Chico — zero discrição |
| **Instinto** | `55` | `16,5%` crítico | Consistente |

### Moveset do Cabral (`src/data/moves.json`)

- **Energia (`allrounder` — *Batendo*):** `+1/s` base + `+2` por patada acertada e `+5` por habilidade acertada. Conta **por golpe**, não por barata atingida, e **não ganha Energia durante o próprio *Surto Laranja***.
- **Salto:** `height: 14`, `airMs: 450`, `distance: 56` — *"Cai sempre de pé: o pouso conta como golpe para manter a Fúria (renova os 4 s, sem somar acúmulo)."*
- **3ª Patada potencializada — *Garrada Larga*:** `+50%` de dano num arco mais aberto à frente, acertando múltiplos inimigos próximos.

| Slot | Nome | Formato | Carregamento | Efeito |
| --- | --- | --- | --- | --- |
| **Passiva** | **Cabeça Dura** | Passiva | — | Cada golpe acertado dá 1 acúmulo de **Fúria** (máx. `5`, dura `4 s` sem bater): `+4%` de dano por acúmulo. Com `5` acúmulos, patadas curam `15%` do dano causado. |
| **Golpe 1 (`K`)** | **Bola de Pelo** | `line` (`136 px`, largura `20 px`), acerto imediato no primeiro alvo | Recarga simples (`5 s`) | Cospe uma bola de pelo à distância (`danoBase: 40`) que acerta a primeira barata da linha (e as que estiverem a até `28 px` dela) e aplica **Lentidão (`slow`)** de `35%` por `2 s`. |
| **Golpe 2 (`L`)** | **Bote na Presa** | `circle_target` com deslocamento (`88 px`, `raio 48 px`) | Recarga simples (`6 s`) | Salta para frente e cai batendo com as duas patas em área (`danoBase: 55`), empurrando levemente. Causa **`+30%` de dano** em inimigos com `slow`. |
| **Especial (`I`)** | **Surto Laranja** | `self` com `ticks` (`raio 52 px`, `10 s`) | Energia (`100`) | Fica **se debatendo freneticamente em todas as direções** enquanto pode continuar se movendo: qualquer barata que entrar no raio recebe patadas rápidas automáticas a cada `0,35 s` (`danoBase: 22` por acerto) com leve empurrão e Fúria travada no máximo. |

---

## 2. Coraline (#5) — Support

### Ficha (`src/data/characters.json`)

| Campo | Valor |
| --- | --- |
| `id` | `coraline` |
| `number` | `5` |
| `name` | **Coraline** |
| `breed` | Gata frajola (preta e branca) |
| `class` | `support` (**Support**) |
| `palette` | Frajola preta com focinho, risca entre os olhos, peito, barriga e patinhas brancas, olhos verde-limão, coleira rosa com sininho dourado |
| `height` / `weight` | `26 cm` / `4,3 kg` |
| `favoriteFood` | Patê que a vizinhança divide com ela |
| `personality` | Pacífica, Sociável, Protetora |
| `bio` | Coraline é uma frajola de rua que nunca teve dono e nunca precisou de um. Conhece cada calçada, cada portão e cada vizinho que deixa um potinho de comida na porta, e se dá bem com todo mundo: gatos, cachorros e até o Cabral, nos dias bons. Por onde passa vem seguida por uma fila de filhotes, que ela cuida como se fossem todos dela. Gosta de agradar o grupo com "presentes" trazidos da rua, e o sininho da coleira, presente de uma vizinha, avisa a todos quando ela está chegando. Prefere resolver tudo sem briga, mas, quando alguém ameaça a ninhada, o "fsss!" dela faz qualquer barata pensar duas vezes. |
| `strongAgainst` | Ninguém por enquanto (o próximo gato fecha o trio). |
| `weakAgainst` | **Cabral:** o *Surto Laranja* desmancha o grupo que ela segura junto e a Fúria dele dispensa as caças dela. |

### Classe Support

| Campo | Valor |
| --- | --- |
| `id` | `support` |
| `name` | **Support** |
| `color` | `#34c78a` |
| `mechanic` | **Cuidado** |
| `mechanicDescription` | Traz caças da rua para o time comer e recuperar vida, ronrona para quem fica por perto e chama a ninhada para lutar junto. |

### Atributos da Coraline (soma = 360)

| Atributo | Valor | Derivado | Destaque |
| --- | ---: | --- | --- |
| **Vigor** | `70` | `720 HP` | Boa resistência para se manter viva apoiando |
| **Garra** | `45` | `×0,75` dano | Menor dano direto; compensa com utilidade e filhotes |
| **Pelagem** | `60` | `37,5%` redução | Proteção sólida |
| **Agilidade** | `60` | `152 px/s` | Acompanha bem o grupo |
| **Furtividade** | `45` | `106 px` detecção | Igual à Neskau |
| **Instinto** | `80` | `24%` crítico · `80 px` percepção | **Maior Instinto do jogo** (olhar atento de caçadora) |

### Itens no chão: caças e petiscos

Entidade nova da partida, criada pela Coraline e visível para todos:

| Item | Origem | Cura de quem pega | Fica no chão |
| --- | --- | --- | --- |
| **Caça** (lagartixa, mariposa ou ratinho de brinquedo, sorteado) | *Presente da Rua* | `12%` do HP máximo | `8 s` |
| **Petisco** | *Patada Protetora* | `25 HP` | `6 s` |

- **Qualquer gato pega**, inclusive a própria Coraline: basta passar por cima (raio de `16 px`, no chão ou na mesma altura).
- No máximo **3 itens no chão** ao mesmo tempo; um novo faz o mais antigo sumir.
- Na rede: a Coraline publica o item (`id`, tipo, `x`, `y`, altura, `t`); quem passa por cima marca `takenBy` com o próprio `uid` (só se ainda estiver vazio) e se cura no próprio cliente.

### Moveset da Coraline (`src/data/moves.json`)

- **Energia (`support` — *Cuidando*):** `+1/s` base + `+4` quando qualquer gato (inclusive ela) come um item dela + `+2` por habilidade acertada (por golpe). A cura passiva do *Ronronar* **não** gera Energia.
- **Salto:** `height: 14`, `airMs: 460`, `distance: 56` — *"Pouso delicado: cura `10` HP dos aliados dentro do Ronronar."*
- **3ª Patada potencializada — *Patada Protetora*:** `+50%` de dano, empurra levemente a barata e derruba um **petisco** no chão ao lado dela.

| Slot | Nome | Formato | Carregamento | Efeito |
| --- | --- | --- | --- | --- |
| **Passiva** | **Ronronar** | Aura em volta (`raio 96 px`) | Passiva | Aliados dentro da aura (e a própria Coraline) regeneram `3 HP/s`. Cada jogador aplica no próprio gato pela distância até a Coraline. |
| **Golpe 1 (`K`)** | **Presente da Rua** | `line` (`128 px`, largura `18 px`), atravessa | Recarga simples (`7 s`) | Arremessa com força uma **caça** trazida da rua: fere todas as baratas no caminho (`danoBase: 35`, leve empurrão) e a caça cai no fim da linha (ou onde bater numa parede/móvel) como **item no chão**. |
| **Golpe 2 (`L`)** | **Sopro Protetor** | Cone à frente (`68 px`, `80°`) | Recarga simples (`6 s`) | Um *"fsss!"* firme que causa `danoBase: 30`, empurra as baratas para longe da Coraline e aplica **Lentidão (`slow`)** por `2 s` para aliviar a pressão da horda. |
| **Especial (`I`)** | **Ninhada em Ação** | Invocação de parceiros (`10 s`) | Energia (`100`) | Invoca **1 filhote frajola por aliado** da sala (no solo ou treino, `2` acompanham a própria Coraline). Cada filhote segue o parceiro de perto e ataca automaticamente baratas num raio de `44 px` a cada `0,6 s` (`danoBase: 28` por patada). |

### Regras dos filhotes

- **Quantidade:** 1 filhote por aliado presente na hora do especial; no solo ou no treino, `2` com a própria Coraline.
- **Limite:** no máximo **3 filhotes na partida** ao mesmo tempo (por enquanto); um mesmo gato pode ficar com até 3.
- **Parceiro desmaiou ou saiu da sala:** o filhote passa a acompanhar outro gato da sala, sorteado.
- **Invulneráveis:** as baratas não mordem os filhotes; eles somem ao fim dos `10 s`.
- **Sem colisão:** seguem a posição e a altura do parceiro (sobem no sofá ou na mesa junto com ele).
- **Atributos:** o dano e o crítico usam os atributos da Coraline (Garra `×0,75`, crítico `24%`).
- **Crédito:** dano e abates contam para a Coraline.

---

## 3. Sprites e Efeitos Sonoros

### Sprites (`public/assets/sprites/`)
Mesmo padrão da spec 001 / 005 (8 spritesheets 32×32 por gato: 4 quadros nas animações base e 5 no salto), gerados por código como os do trio atual. Revisão visual em [`preview.html`](./preview.html) (gerado por `build-preview.mjs` a partir do gerador da spec 001):
- **Cabral:** `cabral_sit.png`, `cabral_stand.png`, `cabral_run_right.png`, `cabral_run_left.png`, `cabral_run_up.png`, `cabral_run_down.png`, `cabral_jump_right.png`, `cabral_jump_left.png`
- **Coraline:** `coraline_sit.png`, `coraline_stand.png`, `coraline_run_right.png`, `coraline_run_left.png`, `coraline_run_up.png`, `coraline_run_down.png`, `coraline_jump_right.png`, `coraline_jump_left.png`
- **Filhotes da Coraline:** `kitten_frajola.png`, spritesheet de **16×16** com 6 quadros (4 andando + 2 de patada), olhando para a direita (esquerda = espelho).
- **Itens:** `item_caca.png` (lagartixa, mariposa e ratinho, 16×16, um quadro cada) e `item_petisco.png` (16×16), com um brilho piscando nos últimos `2 s` antes de sumir.
- Na execução, as pelagens `orangeWhite` (Cabral) e `tuxedo` (Coraline), o acessório `bandaid`, o filhote e os itens entram no gerador da spec 001 (`.specs/001 - Modelos/preview.template.html`) para que `scripts/export-sprites.mjs` exporte os PNGs.

### Efeitos sonoros 8-bit (`src/audio/sounds.ts`)
Sintetizados em chiptune (spec 011), registrados em `SFX` no RTDB:
- **Cabral:** `atk_patada_cabral`, `atk_bola_de_pelo`, `atk_bote_na_presa`, `atk_surto_laranja`
- **Coraline:** `atk_patada_coraline`, `atk_presente_da_rua`, `atk_sopro_protetor`, `atk_ninhada_em_acao`
- **Itens:** `item_comer` (gato come uma caça ou um petisco)

---

## 4. Áreas impactadas no código

1. **Dados e tipagem:**
   - `src/data/characters.json` (novas classes, fichas, `abilities` da Dex, `strongAgainst`/`weakAgainst` e o texto de `matchups` com *"Cabral (All-Rounder) vence Coraline (Support)"*) e `src/data/characters.ts` (`ClassId` com `"allrounder" | "support"`, `ANIM_PACE`).
   - `src/data/moves.json` e `src/data/moves.ts` (`energySources`, `jump.cats`, `basic.boosted`, `moves`).
   - `src/data/house.json` — vão embaixo do móvel passa a bloquear `["chico", "cabral"]`.
   - `.specs/001 - Modelos/preview.template.html` + `scripts/export-sprites.mjs` — gerador e exportação dos 16 spritesheets, do filhote e dos itens.
2. **Combate, itens, filhotes e simulação:**
   - `src/combat/CatFighter.ts` — **Fúria** (Cabral), status `slow`, *Surto Laranja* (ataques periódicos 360° enquanto se debate), aura do **Ronronar** aplicada no próprio gato pela distância até a Coraline, e cura ao comer itens.
   - `src/combat/roach.ts` — aplicar redução de velocidade quando a barata estiver com `slow`.
   - Módulo novo e puro para os **itens no chão** (criar, expirar, limite de 3, quem pegou), testado sem Phaser.
   - `src/match/sim.ts` — gerenciar os **filhotes** no anfitrião (divisão, troca de parceiro ao desmaiar/sair, escolher barata próxima, dano creditado à Coraline, expirar ao fim dos `10 s`) e incluí-los no snapshot da partida.
   - `src/match/score.ts` — dano e abates dos filhotes somam para a Coraline.
   - `src/game/MatchScene.ts` e `src/game/TrainingScene.ts` — efeitos visuais (Cabral se debatendo no *Surto Laranja*, bola de pelo, caça arremessada, itens no chão, cone do *Sopro Protetor* e filhotes seguindo os gatos).
3. **Telas e UI:**
   - `src/screens/dexCats.ts` — entradas do Cabral e da Coraline na Dex.
   - `src/screens/play.ts`, `src/screens/pick.ts`, `src/screens/training.ts` e `src/styles/screens.css` — grade responsiva de seleção para **5 gatos** em desktop e mobile.
   - `src/ui/CatStatus.ts` — indicadores de **Fúria** (Cabral) e de filhotes ativos (Coraline).
   - `src/screens/og.ts` (se listar o elenco).
4. **Rede e Segurança (RTDB):**
   - `scripts/build-database-rules.mjs` — incluir `"cabral"` e `"coraline"` em `CATS`, `"slow"` em `STATUSES`, os 9 novos sons em `SFX`, o nó dos **itens** da partida (só a Coraline cria; `takenBy` só pode ser escrito uma vez, com o próprio `uid`) e o campo de filhotes no snapshot (ou derivá-lo do especial ativo para manter o payload leve).
   - Regenerar `database.rules.json` com `npm run rules:build`.
   - Atualizar `CATS` em `src/net/MatchService.ts` e `MatchChannel` (local e RTDB) com publicar/ouvir/pegar itens.
   - `src/audio/sounds.ts` — os 9 novos sons em `NetSfxId`.
5. **Testes:**
   - Unitários: `src/data/*.test.ts` (incluindo `sprites.test.ts`, que confere os arquivos de sprite por gato), `src/combat/*.test.ts`, `src/match/*.test.ts`, `src/net/*.test.ts` e o módulo de itens.
   - Emulador: `tests/rules/` (novos gatos em `slots`, novo status `slow`, novos `SFX`, itens com `takenBy` único e snapshot com filhotes).

---

## 5. Pontos em aberto para fechar antes do `tasks.md`

1. **Novo kit da Coraline:** *Presente da Rua* (caça arremessada que fere no caminho e vira cura no chão), *Patada Protetora* com petisco, *Sopro Protetor* e *Ronronar* reduzido. Aprovar ou ajustar números (cura `12%`/`25 HP`, recarga `7 s`, limite de 3 itens).
2. **Sprites:** aprovar ou ajustar a proposta em [`preview.html`](./preview.html) (gatos, filhotes, caças e petisco).
