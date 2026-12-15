# Fix 024 — Correções de UI e regra do jogador ocioso

Correções feitas depois do teste da spec 024 no navegador (desktop 1280×720, celular deitado 844×390 e celular em pé 390×760). Nada mudou na mecânica do Guizo nem dos Caprichos.

## 1. Bugs

| # | Problema | Correção | Arquivos |
| --- | --- | --- | --- |
| 1 | **Resultado cortado no celular deitado.** A grade de duas colunas da spec 014 (placar \| gatos) continuava ativa no cartão novo e espremia cada etapa numa coluna de ~260 px: pódio e tabela cortados na lateral. | No cartão novo (`.result__card--v2`) a grade antiga é desligada. Cada etapa tem layout próprio no celular deitado: **Casa** com estrelas e título à esquerda e placar à direita; **Pódio** com os degraus à esquerda e a tabela à direita. | `src/styles/screens.css`, `src/screens/result.ts` (classes `result__step--house`, `--awards`, `--podium`, `--solo`, `--rank`) |
| 2 | **"Destaque da noite" sobre o painel de Hordas** no desktop (os dois no canto superior direito). | O Destaque fica logo abaixo do painel de Hordas (posição calculada no `matchHud` quando a lista de hordas ou o tamanho da tela muda). Continua oculto no celular. | `src/screens/matchHud.ts`, `src/styles/screens.css` |
| 3 | **Capricho sumia durante o aviso de horda** (ex.: Capricho das 00:45 vai até 01:05; o aviso da horda das 01:00 aparece de 00:57 a 01:00). | A faixa do Capricho continua visível e desce para logo abaixo do aviso de horda enquanto ele está na tela. | `src/screens/matchHud.ts` |

## 2. Visual fora do padrão do app

| Antes | Agora |
| --- | --- |
| Ícones dos prêmios e do Gato Alfa em **emoji** (🛡 🩴 💥 👑 ⚡) e bolinha "●" para o Guizo | Ícones **pixel art 12×12 em SVG** (`PixelIcon` em `src/ui/RankBadge.ts`): escudo, seta de salto, chinelo, pena, faísca, caco de vaso, coroa e guizo |
| Cartas, faixa do Capricho, aviso do Guizo, desafios solo e "Subiu de patente" com `border` lisa e fundos `rgba` | Bordas pixeladas do app (`--frame` + `--pixel-border`) e cores dos tokens |
| Prêmios Surpresa empilhados no desktop | Duas cartas lado a lado (empilham só em tela estreita), com virada em passos |
| Pódio em prata/ouro/bronze | Degraus na **cor da classe** de cada gato (Tank, Stealth, Speedster), como no preview |
| Placar com 340 px: "Limpeza rápida (32 s × 2)" quebrava em duas linhas e o selo NOVO caía para baixo | Placar mais largo; a conta "(6 × 25)" fica num trecho à parte, em cinza, que **some no celular em pé**; selo NOVO apagado quando o bônus é zero |
| "Total da Casa 1365", "915 / 1600" | Separador de milhar pt-BR: "1.365", "915 / 1.600" |
| "Abates +0" sem apagar como as outras linhas zeradas | Mesma regra das outras linhas |
| `max-height: 520px` no resultado e no HUD | `max-height: 500px`, igual ao resto do app (`tokens.css`) |
| Aviso do Guizo no meio da sala no celular deitado | Embaixo, no centro, entre o joystick e os golpes |

## 3. Jogador ocioso não pontua (estrela como base)

**Problema:** ficar parado e camuflado a noite inteira (0 baratas, 0★, "Perderam a casa") rendia **+150 de Noite intacta** na casa e **+40 de patente Solo** (+20 da base + 20 por não desmaiar). Dava para subir de patente sem jogar.

**Regra nova:** os bônus de "não desmaiar" só valem com **1★ ou mais** (40+ baratas derrotadas). Constante `MIN_STARS_FOR_CLEAN_BONUS = 1` e função `earnsCleanBonus()` em `src/match/score.ts`.

| Bônus | Antes | Agora |
| --- | --- | --- |
| Noite intacta (casa) | +150 com 0 desmaios | +150 com 0 desmaios **e 1★+** |
| Sem desmaio (patente Multi) | +15 | +15 **com 1★+** |
| Sem desmaios (patente Solo) | +20 | +20 **com 1★+** |

Com 0★ a linha aparece apagada com "(precisa de 1★)". A **Base da Casa continua garantida** (0★ = +20 Solo / +25 Multi), então "pontuar sempre" segue valendo, mas uma noite parada rende só o mínimo: **Solo 0★ ocioso: +40 → +20**.

## 4. Testes

- `src/match/score.test.ts`: casos novos para Noite intacta com 0★ (0 e 39 baratas não ganham, 40 ganha) e para "Sem desmaio" com 0★ no Multi e no Solo.
- Tipagem (`tsc --noEmit`) ok e **657 testes passando**.
- Conferido no navegador com dados simulados: resultado Multi (desktop e celular deitado, etapa por etapa), Solo e Solo ocioso (celular em pé), HUD com Destaque + Hordas + aviso de horda + Capricho + aviso do Guizo (desktop e celular deitado).

## Não testado

- Partida multiplayer real (Guizo na cena, tapa de gato, Destaque ao vivo): precisa de uma sala com 2 ou 3 contas.
