# Spec 030 — Novos Mobs (Infraestrutura, Mariposa e Trilha de Patentes)

Depende das specs 006 (Dex), 007 (Barata), 008 (Mapa e sala), 009 (Partida), 011 (Efeitos sonoros), 024 (Pontuação e patentes), 025 (Perfil de ranking e estatísticas), 028 (Visual HD-2D) e 029 (Falso 3D).

> **Foco desta spec:** estruturar o jogo para suportar **múltiplos mobs desbloqueáveis por patente**, introduzir o segundo mob hostil — a **Mariposa (#M02)**, desbloqueada ao sair da primeira patente (*Filhote de Caixa* → **Gato de Apartamento**) —, ocultar mobs ainda bloqueados na **Dex**, liberar a Mariposa no **Treino**, e adicionar na visualização de ranking do perfil uma **trilha horizontal com scroll** (estilo CoD Mobile) mostrando todas as patentes seguintes e o que cada marco desbloqueia.

## Objetivo

1. **Infraestrutura escalável de mobs:** remover a suposição de "só existe Barata" em `data/mobs`, `match/night`, `match/sim`, `match/score`, `net/` e `database.rules.json`, permitindo cadastrar novos mobs vinculados a patentes, entradas específicas, pontuações próprias e comportamentos distintos.
2. **Introduzir a Mariposa (#M02):** mob voador mais resistente que a barata, que entra pela **Janela** e pela **Cozinha** somando na contagem da noite (1 para cada 5 baratas), solta **Pó das Asas** atordoante por onde passa, é **atraída pela luz da TV**, e realiza **Investidas Rasantes** descendo até o gato — momento-chave para contra-atacar, interromper a investida ou punir a recuperação.
3. **Progressão visível no ranking:** adicionar uma **trilha horizontal com scroll** no modal de perfil (`PlayerProfileModal.ts`) exibindo todas as patentes futuras até *Faraó Felino* e os desbloqueios de cada marco, além de avisar no resultado da partida quando um novo mob é liberado.
4. **Mistério e descoberta na Dex:** exibir mobs ainda não desbloqueados em estado **oculto** (silhueta / `???`) com indicação clara de qual patente os libera.

## Decisões definidas

| Item | Decisão | Motivo |
| --- | --- | --- |
| Escopo | Infraestrutura multi-mob + **Mariposa (#M02)** + Dex oculta + Treino + Trilha horizontal de patentes | Deixa a base pronta para os mobs das patentes 3–7 em specs futuras sem inflar o escopo atual |
| Patente de desbloqueio | **Gato de Apartamento** (Tier 2, `300 pts`) | Primeira evolução após *Filhote de Caixa*, dando recompensa tangível logo no começo da progressão |
| Regra na partida | **Solo:** patente Solo do jogador. **Multiplayer:** patente Multiplayer do **anfitrião** ao iniciar a partida (`tier` salvo no `NightPlan`) | Evita travar salas com amigos novatos e garante determinismo mesmo se houver migração de anfitrião |
| Regra na Dex e Treino | Desbloqueia ao atingir **Gato de Apartamento** em **qualquer uma das filas** (Solo **ou** Multiplayer) | Quem joga apenas uma das filas acessa a ficha e o treino normalmente |
| Proporção e contagem | **1 Mariposa para cada 5 baratas**, **somando** ao total da noite (`105 + 21 = 126 mobs`) | Aumenta o desafio sem diluir as hordas de baratas |
| Entradas da Mariposa | Somente **Janela** e **Cozinha** (nunca pela Porta) | Reforça leitura espacial da sala e diferencia rotas de defesa |
| Estrelas da noite | **Proporcionais** ao total de mobs da noite (`40/105`, `70/105`, `95/105` → `48 / 84 / 114` para 126 mobs; mantém `40 / 70 / 95` para 105) | Escala automaticamente para qualquer combinação futura de mobs sem distorcer dificuldade |
| Pontuação por abate | Barata = **`10 pts`** · Mariposa = **`15 pts`** | Valoriza o mob mais forte sem inflacionar a curva de pontos para mobs das patentes mais altas |
| Voo e altura | Voa na altura de **Móvel Alto (`level 2`)**, ignorando obstáculos e poças no chão | Dá uso tático extra aos móveis altos e cria contraste real com a barata |
| Luz da TV | **Atraída pela luz da TV ligada** (oposto da barata, que foge) | Transforma o controle remoto da TV numa escolha tática de risco e recompensa |
| Pó das Asas | Solta rastros de pó que **só atordoam** o gato (`0` de dano, `1,0 s` de atordoamento, imunidade de `2,0 s` após o efeito) | Cria perigo indireto (deixa o gato exposto às baratas e mergulhos) sem punir com dano inevitável |
| Atordoamento em gatos | Na **cena** (`TrainingScene`, herdada pela `MatchScene`), como o atordoamento do chinelo (`stunUntil`), com a regra pura em `src/combat/dust.ts` (`DustGuard`: 1 s de tontura, 2 s de imunidade, ignorado com a Muralha). O do pó trava **andar, pular e golpes** (o do chinelo segue só travando o andar) | O jogo já atordoa o gato na cena (chinelo, faíscas); o `CatFighter` não precisa saber disso |
| Estado de anulação | Estado explícito **`"interrupted"`** no `RoachSnap` (não `recover` + flag) | Todos os clientes mostram "INTERROMPIDA!" no instante certo, sem campo extra |
| Sons da Mariposa | **Locais**, disparados pela mudança de estado no snapshot (como a barata, via `mobAttackSoundId`); `cat_stun` toca só no gato atingido. **Nenhum SFX novo na rede** (`SFX` das regras não muda) | Mantém o tráfego e as regras como estão |
| Investida Rasante e anulação | Desce periodicamente para atacar o gato; acertar a Mariposa **antes (aviso), durante (anulando a investida) ou depois (recuperação)** pune e derruba ela no chão | Recompensa reflexo e posicionamento de todas as classes |
| Estatística no perfil | Rótulo no modal de perfil muda de *"Baratas derrotadas"* para **"Mobs derrotados"** | Passa a refletir todos os mobs abatidos na carreira |
| Trilha de rankings | Lista horizontal com scroll (estilo CoD Mobile) dentro do `PlayerProfileModal`, com seleção de fila (Multi / Solo) | Permite enxergar o próximo ranking, o topo (*Faraó Felino*) e o que cada patente libera |

---

## 1. Infraestrutura de Mobs (`src/data/mobs.json` e `src/data/mobs.ts`)

### Novos campos no modelo `Mob`

Cada mob em `src/data/mobs.json` passa a declarar sua progressão, pontuação e comportamento base:

```ts
export type MobId = "barata" | "mariposa";
export type MobAttackShape = "melee" | "line" | "dust" | "dive";
export type LightReaction = "flee" | "attract" | "ignore";

export interface Mob {
  id: MobId;
  number: number;
  name: string;
  species: string;
  threat: string;
  /** Patente mínima que libera o mob (spec 030). */
  unlockRank: RankId;
  /** Pontos da casa por abate. */
  points: number;
  /** Entradas por onde este mob pode nascer. */
  allowedEntries: EntryId[];
  /** Voa: ignora móveis sólidos/poças e cruza na altura `flyLevel`. */
  flying?: boolean;
  /** Altura padrão de voo (2 = móvel alto). */
  flyLevel?: Level;
  /** Reação à luz da TV ligada. */
  lightReaction: LightReaction;
  // ...demais campos existentes (habitat, size, weight, bio, personality, stats, attacks, behavior, tips, respawnMs, wander, leash, recoverMs, palette)
}
```

### Helpers de desbloqueio (`src/data/mobs.ts` / `src/match/ranks.ts`)

- `mobUnlockTier(mob: Mob): number` — devolve o `tier` (1 a 7) da patente `mob.unlockRank`.
- `unlockedMobsForTier(tier: number): Mob[]` — todos os mobs cujo `mobUnlockTier(m) <= tier`.
- `mobsUnlockedAtRank(rankId: RankId): Mob[]` — mobs liberados exatamente naquela patente (usado na Trilha de Patentes e no aviso de subida de patente na tela de resultado).
- `isMobUnlocked(mob: Mob, stats: Pick<PlayerStats, "soloPoints" | "multiPoints">): boolean` — `true` se `Math.max(rankFor(stats.soloPoints).tier, rankFor(stats.multiPoints).tier) >= mobUnlockTier(mob)`.
- `getMob(id)` passa a aceitar `MobId`; `dexMobs()` (`src/data/dex.ts`) continua listando **todos** os mobs (o estado oculto é decidido na tela, não no dado).

### Barata (#M01) atualizada

Mantém exatamente os atributos, ataques e comportamento da spec 007, apenas preenchendo os novos metadados:
- `unlockRank: "filhote_de_caixa"` (Tier 1)
- `points: 10`
- `allowedEntries: ["porta", "janela", "cozinha"]`
- `flying: false`
- `lightReaction: "flee"`

---

## 2. Novo Mob #M02 — Mariposa

### Ficha (`src/data/mobs.json`)

| Campo | Valor |
| --- | --- |
| `id` | `mariposa` |
| `number` | `2` |
| `name` | **Mariposa** |
| `species` | Mariposa-bruxa (*Ascalapha odorata*) |
| `threat` | Média |
| `unlockRank` | `gato_de_apartamento` (Tier 2 — 300 pts) |
| `points` | `15` |
| `allowedEntries` | `["janela", "cozinha"]` |
| `flying` / `flyLevel` | `true` / `2` (Móvel alto) |
| `lightReaction` | `"attract"` (atraída pela luz da TV ligada) |
| `habitat` | Entra voando pela janela aberta e pela porta da cozinha, atraída por qualquer ponto de luz na sala |
| `size` / `weight` | `9 cm` (envergadura) / `2 g` |
| `personality` | Noturna, Errática, Ofuscante |
| `bio` | Entra na sala voando alto pela janela ou pela cozinha, atraída pelo brilho da TV. Passa por cima dos móveis soltando um rastro de pó das asas que faz os gatos espirrarem e perderem o equilíbrio. Quando escolhe um alvo lá embaixo, para no ar e mergulha numa investida rasante — o instante exato para um gato rápido interceptá-la. |
| `palette` | Asas cinza-arroxeadas aveludadas com ocelos dourados, corpo felpudo castanho-escuro, antenas plumosas claras e pó dourado-pálido brilhante. |

### Atributos e comparação com a Barata

| Atributo | Barata (#M01) | Mariposa (#M02) | Efeito prático |
| --- | ---: | ---: | --- |
| **HP** | `60` | `120` | 4 a 7 patadas para derrubar (Coraline 7, Nezuko e Cabral 4; o dobro da barata) |
| **Carapaça** | `20` (`17%` red.) | `25` (`20%` red.) | Um pouco mais resistente a golpes rápidos |
| **Velocidade (voo / patrulha)** | `70 px/s` | `82 px/s` | Cruza a sala com fluidez |
| **Velocidade (perseguindo)** | `96 px/s` | `108 px/s` | Alcança gatos mais lentos, mas não foge de Speedster |
| **Desiste a (`leash`)** | `220 px` / `3 s` | `260 px` / `3,5 s` | Mantém pressão aérea por um pouco mais de tempo |
| **Recuperação (`recoverMs`)** | `400 ms` | `900 ms` | Fica vulnerável no nível do gato após o mergulho |
| **Pontos por abate** | `10` | `15` | Recompensa proporcional sem inflacionar patentes futuras |

### Ataques da Mariposa

#### 1. Pó das Asas (`id: "po-das-asas"`, `shape: "dust"`)
- **Como funciona:** enquanto a Mariposa está voando (`level === 2`, nos estados `wander`, `chase` ou atraída pela TV), a cada **`2,2 s`** (ou `1,6 s` quando está perseguindo a até `160 px` de um gato) ela sacode as asas e libera uma nuvem de pó na sua posição `(x, y)`.
- **Alcance e duração:** a nuvem cai visualmente até o nível abaixo (`supportAt(x, y, 2)` — tampo do móvel ou chão `0`), forma uma área circular de **raio `28 px`** que dura **`2,5 s`** e depois se dissipa. Limite de **3 nuvens ativas simultâneas** por Mariposa.
- **Efeito no gato:** **0 de dano** + **Atordoamento (`1,0 s`)** em qualquer gato no mesmo nível da nuvem que não esteja no ar (saltando).
- **Proteção contra stun-lock:** após sair do atordoamento do pó, o gato ganha **`2,0 s` de imunidade** a novos atordoamentos de pó (mostra feedback discreto, sem travar o jogador em cadeia).
- **Atordoamento no gato (`src/combat/dust.ts` + `TrainingScene`):** a cena já atordoa o gato com o chinelo e as faíscas (`stunUntil`, só trava o andar). O pó usa um `DustGuard` puro (tontura de `1,0 s`, imunidade de `2,0 s`, ignorado com a Muralha) e trava andar, pular e golpes; mostra "ATCHIM!" e toca `cat_stun`. No treino a cena aplica direto; na partida, o anfitrião manda um `Bite` de `kind: "dust"` (no máximo um a cada `3 s` por gato) e o próprio gato aplica.
- **Muralha de Pelos (Chico):** enquanto `knockbackImmune` estiver ativo, o Chico também ignora o atordoamento do pó.

#### 2. Investida Rasante (`id: "mergulho"`, `shape: "dive"`)
- **Alcance:** `minRange: 36 px`, `range: 130 px`, largura `20 px`.
- **Recarga:** `5,0 s` · **Dano base:** `22` · **Empurrão:** `14 px`.
- **Fases do golpe (janela de contra-ataque):**
  1. **Aviso (`windup`, `550 ms`):** a Mariposa para no ar sobrevoando a direção do alvo, bate as asas forte com brilho dourado e projeta uma faixa/marcação no nível do gato (`targetLevel`). **Já desce para a altura vulnerável na reta final do aviso (últimos `200 ms`)** — gatos atentos já podem interceptá-la antes do avanço.
  2. **Mergulho (`charge`, `320 ms`):** dispara em linha descendente até o ponto-alvo no `targetLevel` do gato.
     - Se o gato estiver no ar (salto), conta como **Esquiva perfeita** (`dodge`, `+5 pts`).
     - **Anulação (contra-ataque):** se **qualquer golpe** (patada, habilidade física ou à distância) acertar a Mariposa durante o `windup` ou o `charge`, **o mergulho é imediatamente cancelado** (`stun` / queda no nível do alvo por **`0,8 s`**), o gato **não toma o dano da investida**, e aparece o feedback flutuante **"INTERROMPIDA!"**.
  3. **Recuperação (`recover`, `900 ms`):** após concluir o mergulho (acertando ou errando), a Mariposa permanece no nível onde pousou (`0`, `1` ou `2`) por `0,9 s` antes de alçar voo de volta para `level 2`. É a janela garantida para qualquer gato no chão puni-la mesmo sem subir nos móveis.

### Comportamento da IA (`src/combat/moth.ts`)

Módulo puro (sem Phaser), implementando a mesma interface comum de mob que `RoachAI` (ex.: `MobAI` em `src/combat/mobAI.ts`):
- **Voo livre:** ignora `world.blocked` (toca) e `world.puddle` (poças) enquanto estiver voando (`level === 2`). No nível `0` (durante `recover` ou interrompida), respeita limites da sala (`FLOOR_BOUNDS`).
- **Atração pela TV:** a luz da TV só chega até o móvel baixo (`terrain.lit` devolve `false` em `level 2`), então `world.lit(x, y, 2)` nunca vale para a Mariposa. O `RoachWorld` ganha `tvTarget?(): { x: number; y: number } | null` (opcional, para não quebrar os mundos de teste; ponto no cone da TV quando ligada; `null` ou ausente = sem atração), implementado no `HouseMap` com `inTvCone`. Se houver `tvTarget()` e a Mariposa não estiver em `windup`, `charge`, `recover`, `interrupted`, `leave` ou sob `taunt`, ela voa em zigue-zague por cima desse ponto (ainda soltando pó e percebendo gatos a até `160 px`). Ao desligar a TV, volta à patrulha normal.
- **Status dos gatos:**
  - `stun`: cancela `windup`/`charge`, derruba a Mariposa para o nível abaixo (`supportAt`) durante o atordoamento, e ao terminar ela volta a subir para `level 2`.
  - `slow`: reduz velocidade de voo em `35%` (`SLOW_PCT`).
  - `blind`: perde o alvo (exceto se provocada).
  - `taunt`: força foco no Tank (Chico), ignorando a atração da TV e puxando mergulhos na direção dele.
- **Chinelada:** só esmaga a Mariposa se ela estiver no chão (`level === 0`, durante `recover` ou interrompida); no ar (`level 2`), o chinelo passa por baixo!
- **Filhotes da Coraline (`Litter`):** atacam qualquer mob no mesmo nível (`level`) — portanto acertam a Mariposa quando ela desce ou quando ambos estão em móveis altos.
- **Amanhecer (`04:00`):** alça voo (`level 2`) e sai pela entrada permitida mais próxima (**Janela** ou **Cozinha**).

---

## 3. Hordas, Entradas, Estrelas e Pontuação (`src/match/`)

### Plano da noite (`src/match/night.ts`)

- `NightPlan` passa a incluir `tier?: number` (padrão `1`, inteiro de `1` a `7`).
- `Wave` e `Spawn` passam a incluir `mob: MobId` (padrão `"barata"`); as ondas de Mariposa entram em `hordes(plan)` como `Wave`s próprias, então `Horde.total` já inclui as Mariposas.
- **Ids das Mariposas:** `h<horda>-<entrada>-m<n>` (as baratas seguem `h<horda>-<entrada>-<n>`), sem colisão no RTDB.
- **Ritmo de saída:** a `k`-ésima Mariposa de uma entrada sai em `horda.at + (5k + 2,5) × SPAWN_EVERY_S` (uma a cada `3 s`, no meio da fila das baratas).
- `makePlan(seed: number, tier = 1): NightPlan` grava o `tier` da partida.
- **Regra das Baratas:** idêntica à spec 009 (`105` baratas: H1 `10`, H2 `20`, H3 `30`, H4 `45`).
- **Regra das Mariposas (`tier >= 2`):** **1 Mariposa para cada 5 baratas** da horda, **somando** ao total, saindo apenas por **`janela`** e **`cozinha`** (intercaladas ao longo da fila de spawn da horda):

| Horda | Hora | Baratas | Mariposas (`tier >= 2`) | Entradas das Mariposas | Total da horda |
| --- | --- | ---: | ---: | --- | ---: |
| 1ª | 00:00 | 10 | **+2** | Se H1 for `janela` ou `cozinha`, entram por ela; se H1 for `porta`, entram **1 pela Janela + 1 pela Cozinha** | 12 |
| 2ª | 01:00 | 20 | **+4** | **2 pela Janela + 2 pela Cozinha** | 24 |
| 3ª | 02:00 | 30 | **+6** | **3 pela Janela + 3 pela Cozinha** | 36 |
| 4ª | 03:00 | 45 | **+9** | **5 / 4** divididas entre Janela e Cozinha (quem leva 5 definido pela `seed`) | 54 |
| **Total** | **00:00–04:00** | **105** | **+21** | **Janela e Cozinha** | **126** |

- Nova função `totalSpawns(plan: NightPlan): number` substitui o uso fixo de `TOTAL_ROACHES` no HUD (`MatchHud.total`, hoje vindo do `MatchScene`) e na tela de resultado (`ResultView`). A limpeza rápida de horda do `MatchSim` já soma `hordes(plan)[i].total`, então passa a contar as Mariposas sem mudança. `TOTAL_ROACHES = 105` continua exportado para compatibilidade.
- O aviso de entrada da horda (`wavesText`) usa as **entradas distintas** da horda (com Mariposas, a H3 tem 5 `Wave`s, e a regra atual `waves.length === 3` quebraria). Se na H1 as baratas vêm pela Porta e há Mariposas pela Janela e Cozinha, o texto vira *"por todas as entradas"* e o marcador aparece nas três.

### Estrelas proporcionais e Pontuação (`src/match/score.ts`)

- `POINTS_PER_KILL = 10` (Barata); `mobPoints(mobId)` lê `getMob(mobId).points` (`10` para Barata, `15` para Mariposa).
- **Estrelas proporcionais:** `starThresholds(total = TOTAL_ROACHES)` calcula as metas mantendo a proporção exata da spec 009 (`40/105`, `70/105`, `95/105`):
  - `1★`: `Math.round(total * (40 / 105))` → `40` (em 105) · **`48`** (em 126)
  - `2★`: `Math.round(total * (70 / 105))` → `70` (em 105) · **`84`** (em 126)
  - `3★`: `Math.round(total * (95 / 105))` → `95` (em 105) · **`114`** (em 126)
- `starsFor(killed: number, total = TOTAL_ROACHES): Stars` usa `starThresholds(total)`.
- `houseScoreBreakdown(score, messPct, total = TOTAL_ROACHES)` repassa o `total` (a *Noite intacta* depende das estrelas), e a tela de resultado usa o mesmo `total` ao calcular as estrelas que viram pontos de patente (`multiRankPoints` / `soloRankPoints`).
- `Scoreboard.kill(cat, chinelo, mob = "barata")` soma `killPoints` e `byMob`; `points` (HUD) passa a usar `killPoints` em vez de `nightPoints(killed)`.
- `ScoreJSON` ganha campos opcionais retrocompatíveis:
  - `killPoints?: number` (soma real dos pontos de abates; fallback `killed * 10`)
  - `byMob?: Partial<Record<MobId, number>>` (quantos de cada mob foram abatidos na noite)
- Na tela de resultado (`src/screens/result.ts`), `MatchResult` recebe `totalMobs?: number` (padrão `TOTAL_ROACHES`). A linha *"Abates"* mostra o total de `killPoints` (ex.: `88×10 + 18×15` quando houver mais de um mob, ou `88 × 10` quando só houver baratas).

---

## 4. Rede e Regras do Realtime Database (`src/net/`, `scripts/build-database-rules.mjs`)

Para manter o tráfego enxuto e compatível com a arquitetura host-autoritativa da spec 009:

- **`roomMatch/{sala}/plan`:** adiciona campo opcional `tier` (inteiro `1..7`).
- **`roomMatch/{sala}/roaches/{id}` (`RoachSnap`):**
  - Campo opcional `m`: `"barata" | "mariposa"` (omitido = `"barata"`).
  - Campos opcionais `px`, `py`, `pl`, `pt`: posição `(px, py)`, nível `pl` (`0..2`) e instante `pt` (s) do **último pó solto** pela Mariposa. Quando `pt` muda no snapshot recebido, todos os clientes renderizam a nuvem de pó local por `2,5 s` — **sem criar nó extra no RTDB**.
  - `ROACH_STATES` aceita os mesmos estados (`wander`, `chase`, `bite_windup`, `windup`, `charge`, `recover`, `climb`, `investigate`, `leave`, `dead`, `gone`) + **`"interrupted"`**, para todos os clientes mostrarem o efeito e o texto **"INTERROMPIDA!"** no instante exato da anulação.
- **`roomMatch/{sala}/bites/{uid}/{id}` (`Bite`):**
  - `BITES` passa a aceitar `"dust"` além de `"bite"`, `"charge"` e `"dodge"`.
  - Campo opcional `stun` (número, duração em segundos — ex: `1.0` para o Pó das Asas).
- **`score`:** campos opcionais `killPoints` (número) e `byMob` (`barata` / `mariposa`, números).
- **`SFX`:** sem mudança. Os sons da Mariposa tocam localmente pela mudança de estado no snapshot, como já ocorre com a barata via `mobAttackSoundId`.
- **`npm run rules:build`** regenera `database.rules.json`, acompanhado por testes TDD em `tests/rules/rtdb-match.test.ts`.

---

## 5. Sprites, Efeitos Visuais e Áudio

### Sprites pixel art 32×32 (`scripts/sprites/mobs.js` + `scripts/export-sprites.mjs`)
- Novo gerador `mothGrid` na mesma estrutura de `MOB_PAL` / `MOB_FRAMES` (`32×32`, olhando para a direita; esquerda espelhada):
  - `idle` (4 quadros): pairando com batida suave de asas e leve flutuação vertical.
  - `run` (4 quadros): voo rápido inclinado à frente, batida energética de asas.
  - `windup` (4 quadros): asas bem abertas vibrando, brilho dourado nos ocelos (aviso claro do mergulho).
  - `charge` (2 quadros): asas dobradas para trás em mergulho rasante.
  - `bite` (3 quadros): sacudida de asas liberando pó dourado (também reusável na Dex para demonstrar o Pó das Asas).
  - `hurt` (2 quadros): clarão de dano / desequilíbrio no ar.
  - `dead` (4 quadros): queda girando com asas fechadas.
- Exporta `/assets/sprites/mariposa_<anim>_<side>.png` via `scripts/export-sprites.mjs` e valida em `src/data/sprites.test.ts`.
- **Rótulos das animações por mob:** hoje `MOB_ANIMS` em `src/data/mobs.ts` tem um rótulo único por animação (*Empinando*, *Mordida*), que não serve para a Mariposa. Entra `Mob.animLabels?: Partial<Record<MobAnim, string>>` (Mariposa: `idle` *Pairando*, `run` *Voando*, `windup` *Mira*, `charge` *Mergulho*, `bite` *Pó das Asas*), e a Dex usa `m.animLabels?.[a] ?? MOB_ANIMS[a].label`.
- O gerador proposto está em [`moth.sprites.js`](./moth.sprites.js) e a ficha completa em [`mariposa.json`](./mariposa.json), ambos usados pelo [`preview.html`](./preview.html).

### Visual na cena (HD-2D e Falso 3D)
- **Sombra no chão:** enquanto voa em `level 2`, a Mariposa projeta sua sombra no nível de apoio abaixo (`supportAt`), dando noção clara de profundidade/altura tanto no modo 2D quanto no Falso 3D (spec 029).
- **Nuvem de Pó das Asas:** partículas cintilantes dourado-pálidas caindo do ponto de voo até o alvo + anel translúcido pulsante no chão/móvel por `2,5 s` (fácil de ler e desviar).
- **Aviso do Mergulho:** faixa/alvo dourado-avermelhado no nível do gato durante `windup`, similar à faixa da Investida da barata.
- **Feedback de Anulação:** ao interromper a investida, flash claro + texto flutuante **"INTERROMPIDA!"** + estrelas de tontura sobre a Mariposa.

### Áudio chiptune 8-bit (`src/audio/sounds.ts`)
- Novos SFX 8-bit estilo Game Boy:
  - `moth_dust`: brilho cintilante curto (arpejo agudo suave com ruído leve) ao soltar pó.
  - `moth_dive_warn`: trinado agudo de aviso no `windup`.
  - `moth_dive`: descida de frequência rápida (sweep) durante o mergulho.
  - `moth_interrupt`: estalo seco + queda de tom ao anular a investida.
  - `cat_stun`: som curto de espirro/tontura quando o gato é atordoado pelo pó.

---

## 6. Dex Oculta e Treino

### Dex de Mobs (`src/screens/dexMobs.ts`)
- Consulta `playerStats.current()` (e `isMobUnlocked(mob, stats)`):
  - **Na lista lateral (`DexList`):** mob bloqueado aparece com número (`#M02`), nome **`???`**, subtítulo **`Bloqueado`**, e sprite escurecido em silhueta (`filter: brightness(0)` + ícone de cadeado ou interrogação).
  - **Na ficha de detalhes (quando selecionado ainda bloqueado):**
    - Palco exibe a silhueta escura da Mariposa parada (sem botões de animação nem estatísticas derivadas).
    - Painel da ficha exibe título **`???`**, selo de patente necessária (`RankIcon(mob.unlockRank, 24)` + nome da patente) e mensagem clara:
      > *"Este mob ainda está oculto. Alcance a patente **Gato de Apartamento** (`300 pts` no Solo ou Multiplayer) para desbloquear na Dex, no Treino e nas noites."*
    - Botão/link discreto para abrir o próprio perfil / ver a trilha de patentes (se logado).
  - **Quando desbloqueado:** exibe a ficha completa da Mariposa — sprites/animações, atributos, os dois ataques (*Pó das Asas* e *Investida Rasante*), tabela *"Contra cada gato"* adaptada para qualquer conjunto de ataques do mob (não mais fixa em `"mordida"`/`"investida"`!), comportamento e dicas (incluindo a dica da TV e da interrupção).
  - Na tela inicial da Dex (`src/screens/dex.ts`), o contador mostra descobertos/total (ex.: `1/2 catalogados` ou `2/2 catalogados`).

### Campo de Treino (`src/screens/training.ts` + `src/game/TrainingScene.ts`)
- O painel de treino hoje tem *"Soltar barata pela… (0/3): Porta / Janela / Cozinha"*.
- Quando a Mariposa estiver desbloqueada (`isMobUnlocked`), o painel exibe um seletor de mob (**Barata** | **Mariposa**):
  - Com **Barata** selecionado: botões `Porta`, `Janela`, `Cozinha` (igual hoje).
  - Com **Mariposa** selecionada: botões `Janela` e `Cozinha` (Porta desabilitada com tooltip explicativo *"A Mariposa só entra pela Janela ou pela Cozinha"*).
  - Limite conjunto continua de **3 mobs ativos** no treino, permitindo testar Barata + Mariposa juntas e a interação com a TV ligada!

---

## 7. Trilha Horizontal de Patentes — estilo CoD Mobile (`src/ui/PlayerProfileModal.ts`)

### Layout no Modal de Perfil

Dentro da seção **PATENTES** do `PlayerProfileModal` (spec 025):

```text
PATENTES
+------------------------+  +------------------------+
| MULTIPLAYER  DESTAQUE  |  | SOLO                   |
| [Ícone] Gato de Apt.   |  | [Ícone] Filhote Caixa  |
| [========>-------]     |  | [====>-----------]     |
| 420 / 800 pts          |  | 180 / 300 pts          |
+------------------------+  +------------------------+

TRILHA DE PATENTES · MULTIPLAYER          [ ‹ ] [ › ]
<---- scroll horizontal (scroll-snap / swipe) ---->
+-------------+   +---------------+   +---------------+   +---------------+
| ✓ TIER 1    |===| ● ATUAL  T2   |---| 🔒 TIER 3     |---| 🔒 TIER 4     | -> ...
| [Ícone]     |   | [Ícone]       |   | [Ícone]       |   | [Ícone]       |
| Filhote de  |   | Gato de       |   | Sentinela da  |   | Malhado de    |
| Caixa       |   | Apartamento   |   | Janela        |   | Quintal       |
| 0 pts       |   | 420 / 800 pts |   | 800 pts       |   | 1.600 pts     |
| [Barata]    |   | [★ Mariposa]  |   |               |   |               |
+-------------+   +---------------+   +---------------+   +---------------+
```

### Regras de interação e visual
- **Seleção de fila:** os dois cards superiores (`MULTIPLAYER` e `SOLO`) funcionam como seletor (clicáveis/acessíveis com `aria-pressed`) que alterna qual fila a trilha horizontal exibe. Começa selecionada na fila em destaque (`featuredRank`).
- **Todos os 7 rankings em sequência:** `Filhote de Caixa` (0) → `Gato de Apartamento` (300) → `Sentinela da Janela` (800) → `Malhado de Quintal` (1.600) → `Terror das 3 da Manhã` (2.800) → `Soberano do Telhado` (4.500) → `Faraó Felino` (7.000).
- **Três estados claros por card:**
  - `is-done` (já superado): cor da patente acesa, marca `✓`, linha conectora preenchida.
  - `is-current` (patente atual): borda destacada na cor da patente, barra de progresso interna + texto de quanto falta para o próximo ranking (`Faltam X pts` ou `Patente máxima`).
  - `is-next` / `is-locked` (rankings seguintes): esmaecido com pontuação alvo bem legível (`300 pts`, `800 pts`...); o **próximo ranking imediato** recebe destaque sutil de meta (`PRÓXIMO`).
- **Badges de desbloqueio automáticos:** cada card consulta `mobsUnlockedAtRank(rank.id)` e exibe um selo com o desbloqueio correspondente (ex.: em *Gato de Apartamento*, selo **"Desbloqueia: Mariposa"** — aceso quando conquistado, com cadeado quando ainda não atingido). Novos mobs cadastrados em specs futuras aparecem na trilha automaticamente.
- **Navegação e responsividade:**
  - Ao abrir o modal ou trocar de fila, o card `is-current` é centralizado suavemente (`scrollIntoView({ inline: "center", block: "nearest" })`).
  - Scroll horizontal nativo por swipe (touch) / trackpad / roda + botões `‹` e `›` no cabeçalho da trilha para desktop.
  - Funciona em desktop, mobile retrato e celular deitado (`max-height: 500px`).

### Aviso de desbloqueio no Resultado da Partida (`src/screens/result.ts`)
- Exibe um banner de destaque abaixo da `RankProgressBar` para cada mob que **não estava** liberado antes da partida (`isMobUnlocked(mob, statsAntes) === false`) e passou a estar (`isMobUnlocked(mob, statsDepois) === true`). Assim, quem já tinha *Gato de Apartamento* no Solo não vê o aviso de novo ao subir no Multi (a Dex e o Treino já estavam liberados):
  - *"Novo mob desbloqueado: **Mariposa** — liberada na Dex, no Treino e nas próximas noites!"*

---

## 8. Critérios de aceite

1. **Partida em Tier 1 (*Filhote de Caixa*):** continua 100% igual à spec 009 (`105` baratas, estrelas `40/70/95`, nenhuma Mariposa).
2. **Partida em Tier 2+ (*Gato de Apartamento* ou superior):** `126` mobs (`105` baratas + `21` mariposas), Mariposas nascem apenas pela **Janela** e pela **Cozinha**, estrelas em `48/84/114` e Mariposa rende `15 pts`.
3. **Multiplayer com patentes mistas:** vale a patente Multiplayer do **anfitrião** no início da partida; todos os jogadores recebem o mesmo `NightPlan.tier` e simulam a mesma noite (inclusive em migração de anfitrião).
4. **Combate contra a Mariposa:**
   - Voa em `level 2` (alcançável de cima de móveis altos);
   - Solta **Pó das Asas** que atordoa (`1,0 s`) sem causar dano e respeita imunidade de `2,0 s`;
   - É atraída pela **luz da TV ligada**;
   - Executa **Investida Rasante** até o nível do gato e fica vulnerável no `recover`;
   - Acertar a Mariposa durante aviso ou mergulho **anula o ataque**, evita o dano no gato e derruba ela atordoada no chão.
5. **Dex e Treino:** antes dos `300 pts`, a Mariposa aparece oculta na Dex com aviso de desbloqueio e não aparece no Treino; ao alcançar `300 pts` em Solo **ou** Multi, desbloqueia em ambos.
6. **Trilha de Patentes:** no modal de perfil (`PlayerProfileModal`), o jogador consegue rolar horizontalmente por todas as 7 patentes (Solo e Multi), ver o próximo ranking e o selo de desbloqueio da Mariposa em *Gato de Apartamento*.
7. **Qualidade:** `npm test`, `npm run test:rules` e `npm run build` passam sem erros; regras RTDB em dia com `scripts/build-database-rules.mjs --check`.
