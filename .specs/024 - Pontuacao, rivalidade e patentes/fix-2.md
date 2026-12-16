# Fix 024.2 — Tempo do Guizo zerado e Pódio embaralhado no celular

Problemas vistos numa partida multiplayer real depois do merge da spec 024 (e do fix 024 em `fix.md`):

1. No resultado, a coluna **Guizo** mostrou **0s** para todos, mesmo com dois gatos tendo segurado o Guizo por alguns segundos.
2. A etapa **Pódio da Noite** (degraus + tabela de detalhamento) fica **embaralhada no celular**.

A spec 024 já está em `main`: a correção vai num branch `fix/024-guizo-tempo-e-podio-mobile` com PR para `main`.

---

## 1. Como o Guizo funciona hoje (revisão)

| Item | Regra | Onde |
| --- | --- | --- |
| Surgimento | 00:15 da noite (`PREP_S + 15`), sobre a mesa (tile 23,14, nível 2). Só no multiplayer (`MatchSim` cria `GoldenBell` só com `solo = false`). | `src/match/bell.ts` (`BELL_SPAWN_S`, `BELL_SPAWN_POS`), `src/match/sim.ts` |
| Pegar | Gato acordado a até 28 px (`BELL_PICKUP_R`), no mesmo nível. Dá 4 s de imunidade a roubo. | `GoldenBell.step` |
| Roubar | Tapa de gato (Patada ou golpe físico de perto) a até 48 px, fora da imunidade. | `GoldenBell.trySteal`, `MatchScene` |
| Derrubar | Desmaio do portador ou chinelada nele: o Guizo cai onde ele estava. | `step` (`drop_faint`), `dropBySlipper` |
| Custo | Portador fica com velocidade máxima de 145 px/s, não pode se esconder e as baratas o detectam de 40 px mais longe. | `BELL_MAX_SPEED`, `BELL_DETECTION_BONUS` |
| Pontos | **3 pts de Destaque por segundo segurando** + **40 de bônus** para quem termina a noite (04:00) com ele. | `BELL_PTS_PER_S`, `BELL_FINISH_BONUS`, `highlightPointsBase()` em `src/match/score.ts` |
| Contagem | A cada quadro, o anfitrião chama `sim.step(t, dt)`; o Guizo devolve `creditedSec = dt` e o `MatchSim` soma em `Scoreboard.addBellTime(cat, dt)`. | `src/match/sim.ts:288-291` |

A regra está certa. O erro está na **soma por quadro**.

## 2. Bug: tempo do Guizo sempre 0s

### Causa

`Scoreboard.addBellTime` arredonda para **0,1 s a cada chamada**:

```ts
// src/match/score.ts
this.byCat[cat].bellSec = Math.round((this.byCat[cat].bellSec + seconds) * 10) / 10;
```

Ela é chamada **uma vez por quadro**, com `seconds = dt` (~0,0167 s a 60 fps). `0 + 0,0167` arredondado para 0,1 dá **0**, e isso se repete em todo quadro: o placar nunca sai do zero. Só sairia com quadros de 50 ms ou mais (menos de 20 fps).

O mesmo padrão existe em `GoldenBell.step` (`heldSec`, arredondado para 0,01 s por quadro). Lá o valor não zera, mas **distorce**: cada quadro vira 0,01 ou 0,02 s conforme o arredondamento.

Medido com 10 s reais segurando o Guizo (teste descartável com `GoldenBell` + `Scoreboard`):

| Quadros/s | `score.bellSec` (vai para o resultado) | `bell.heldSec` |
| --- | --- | --- |
| 30 | **0** | 8,97 |
| 60 | **0** | 11,98 |
| 120 | **0** | 11,99 |
| 144 | **0** | 14,39 |

Os testes atuais não pegaram o erro porque somam blocos grandes (`addBellTime("chico", 10)`, `20`, `30`), nunca um `dt` de quadro.

### O que o erro afeta (além do "0s")

`bellSec` zerado deixa **0 pontos de Guizo** em todo lugar que lê esse valor. Só os +40 do fim da noite contavam.

- Destaque ao vivo no HUD (`highlightPointsBase` em `MatchScene`).
- Coluna Guizo e total de Destaque no Pódio, e com isso a **ordem do pódio**, o **Gato Alfa** e os **+50/25/10 de patente Multi** (`src/match/awards.ts:143`).
- Desempate do pódio por `bellSec` (`awards.ts:162`) e a regra de "jogador ativo" dos Prêmios Surpresa (`awards.ts:61`).
- O texto flutuante "+3/s" aparece para o portador, mas os pontos nunca entravam.

### Correção

| # | Mudança | Arquivo |
| --- | --- | --- |
| 1 | `addBellTime` soma o valor bruto, **sem arredondar**: `this.byCat[cat].bellSec += seconds`. | `src/match/score.ts` |
| 2 | O arredondamento vai para o **envio**: `Scoreboard.toJSON()` grava `bellSec` com 2 casas (para não mandar `12.000000000000004` pela rede). Como o anfitrião mantém o `Scoreboard` em memória e só lê o JSON ao retomar (`MatchSim.resume`), arredondar na saída não acumula erro. | `src/match/score.ts` |
| 3 | Mesma coisa em `GoldenBell`: `heldSec[uid] += dt` sem arredondar no `step`; `toJSON()` arredonda com 2 casas. | `src/match/bell.ts` |
| 4 | Nenhuma mudança nas regras do RTDB: `bellSec` já é validado só como `number` (`scripts/build-database-rules.mjs:283`), e `heldSec` não tem regra própria. | — |

O que **não** muda: 3 pts/s, `Math.floor(bellSec)` no cálculo de pontos, +40 no fim da noite, imunidade, roubo e derrubada.

### Testes (antes do código, TDD)

- `src/match/score.test.ts`: `addBellTime` chamado 600 vezes com `1/60` resulta em `bellSec ≈ 10` (tolerância de 0,05) e `highlightPointsBase` = 30. Também `toJSON().byCat.x.bellSec` com no máximo 2 casas.
- `src/match/bell.test.ts`: portador parado sobre o Guizo por 10 s com `dt = 1/60` e `dt = 1/144` → `heldSec ≈ 10` nos dois casos (hoje dá 11,98 e 14,39).
- `src/match/sim.test.ts`: `MatchSim` multiplayer com passos de `1/60`, um gato sobre a mesa a partir de `BELL_SPAWN_S` → `score.byCat[cat].bellSec > 0` e coerente com o tempo segurado. Esse é o teste que teria pegado o bug.

---

## 3. Bug: Pódio da Noite embaralhado no celular

Reproduzido no Chrome com dados simulados (`ResultView` com 3 gatos, Guizo 32 s / 18 s / 0 s).

### Celular deitado (844 × 390)

A legenda "Patente Multi = …" fica numa coluna de **80 px**, uma palavra por linha, e a tabela é empurrada para baixo e para a direita: o cartão fica com **916 px de conteúdo em 745 px** e rolagem horizontal.

**Causa A: sobra da spec 014.** No bloco `@media (max-height: 500px)` da spec 014 (`src/styles/screens.css`, por volta da linha 1905), a regra `.result__cats { grid-area: cats; }` ainda vale. A tabela agora fica dentro de `.result__podium-detail`, que é um `display: grid` **sem** áreas nomeadas. Um `grid-area` com nome inexistente cria uma coluna implícita, e a grade fica com `80px 492px`: legenda numa coluna, tabela na outra. O fix 024 zerou `grid-area` só nos **filhos diretos** das etapas (`.result__card--v2 .result__step > *`), e a tabela é neta.

### Celular em pé e telas estreitas

**Causa B: tabela de 6 colunas larga demais.** "Gato | Guizo | Caprichos | Prêmios | Destaque | Patente" precisa de ~490 px no mínimo (584 px com os selos de classe). No celular deitado sobram ~389 px ao lado dos degraus; em pé, ~350 px. Resultado: rolagem lateral, colunas Destaque/Patente fora da tela e "32s · 96" quebrando em duas linhas.

### Correção

| # | Mudança | Arquivo |
| --- | --- | --- |
| 1 | **Remover do bloco da spec 014 as regras de grade do cartão antigo.** O cartão sem `--v2` não é mais usado (`result.ts` só monta `result__card panel result__card--v2`). Sai `grid-template-columns`/`grid-template-areas` de `.result__card` e todos os `grid-area` (`dawn`, `stars`, `title`, `score`, `cats`, `back`) dos dois blocos `max-height: 500px` da spec 014. O padding e os tamanhos de fonte desse bloco continuam. Com isso o reset `grid-area: auto` do fix 024 também pode sair. | `src/styles/screens.css` |
| 2 | **Tabela vira lista de cartões no celular** (`max-width: 480px` ou `max-height: 500px`). Cada `tr` vira um bloco: linha 1 com colocação, nome e ícones de prêmio; linha 2 com uma grade de 5 valores rotulados (Guizo, Caprichos, Prêmios, Destaque, Patente). O rótulo vem de `data-label` em cada `td` (`td::before { content: attr(data-label) }`), e o `thead` fica oculto só no celular. No desktop a tabela continua igual. | `src/screens/result.ts` (`data-label` nos `td`), `src/styles/screens.css` |
| 3 | **`.result__who` sem `display: flex` no próprio `td`.** Um `td` com `flex` deixa de ser célula de tabela e desalinha as colunas. O flex passa para um `span` interno. | `src/screens/result.ts`, `src/styles/screens.css` |
| 4 | Guizo no formato `32s (+96)`, com `white-space: nowrap`, para não quebrar a linha. | `src/screens/result.ts` |
| 5 | Celular deitado: coluna dos degraus de 300 px → **260 px**. A legenda fica abaixo dos cartões, na largura do detalhamento. | `src/styles/screens.css` |
| 6 | **Degraus que encolhem** (achado na execução): o pódio usava `repeat(3, 1fr)`, e nomes longos ("Gato_Um_Comprido") impediam as colunas de encolher. Isso fazia o pódio invadir a tabela no celular deitado e vazar 32 px na lateral do celular em pé. Agora usa `repeat(3, minmax(0, 1fr))`, e o nome vira reticências (nome completo no `title`). | `src/styles/screens.css`, `src/screens/result.ts` |
| 7 | **Celular em pé (até 480 px):** os cartões usam 3 valores por linha (Guizo, Caprichos, Prêmios / Destaque, Patente). Com 5 por linha, os rótulos se sobrepunham. | `src/styles/screens.css` |

### Testes

- `src/screens/result.test.ts`: cada `td` do detalhamento tem `data-label`, e a coluna Guizo mostra `32s (+96)` para 32 s.
- No Chrome, etapa por etapa: **844 × 390** (deitado), **390 × 760** (em pé, pela emulação de dispositivo do DevTools; a janela do Chrome não fica com menos de 500 px) e **1280 × 720** (desktop sem mudança). Critério: `scrollWidth` do cartão igual ao `clientWidth` (sem rolagem lateral) e nenhuma palavra sozinha por linha.
- Partida multiplayer real com 2 contas (`gato1`/`gato2` nos emuladores, `VITE_AUTH_PER_TAB=true`): segurar o Guizo por ~10 s e conferir HUD, Pódio e o "Ns" do resultado.

## Observação

- `npm run dev` usa `strictPort` na 4200. Neste diagnóstico a 4200 estava ocupada por outro projeto, e o Vite foi aberto na 4210 só para o teste.

## Resultado da execução

- Testes novos falharam antes da correção (placar com 0 s em vez de 10 s; `heldSec` com 8,97 / 11,98 / 14,39 s) e passaram depois.
- `npm test`: **733 testes passando**. `npm run build`: ok.
- Conferido no Chrome com dados simulados, em iframes do tamanho exato (a janela do Chrome não redimensionava): **844 × 390** e **390 × 700** sem rolagem lateral (`scrollWidth` = `clientWidth`), e **1280 × 700** com a tabela de sempre.
- **Não testado:** partida multiplayer real com 2 contas (Guizo ao vivo no HUD).
