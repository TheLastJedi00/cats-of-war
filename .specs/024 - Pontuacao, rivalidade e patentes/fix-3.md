# Fix 024.3 — Caprichos junto com as hordas e card compacto no celular

Problemas vistos em partidas depois do merge da spec 024 (e dos fixes 024 em `fix.md` e `fix-2.md`):

1. Os Caprichos de Gato começam em momentos ruins: quase sempre com a horda já derrotada, esperando a próxima.
2. O card do Capricho é grande demais no celular: cobre até metade da tela e o gato quando ele sobe até o alto da sala.

A spec 024 já está em `main`: a correção vai no branch `fix/024-caprichos-nas-hordas` com PR para `main`.

---

## 1. Caprichos começam fora das hordas

**Problema:** o Capricho começa quase sempre na hora errada: com a horda já derrotada e todo mundo esperando a próxima. "Hora do Chinelo", "Gato Arisco" e "Controle de Horda" dependem de baratas na sala, então o Capricho vira 20 s de espera.

**Causa:** os horários são fixos e não seguem as hordas. `WHIM_TIMES_S = [PREP_S + 45, PREP_S + 135]` (00:45 e 02:15), enquanto as hordas entram em 00:00, 01:00, 02:00 e 03:00 (`PREP_S + i · HOUR_S` em `night.ts`). Aos 45 s de cada hora, a horda daquela hora (10 a 30 baratas, entrando em 6 a 9 s) normalmente já foi derrotada. O que é sorteado é só **qual** Capricho; o **quando** não muda.

**Correção:** o Capricho começa **junto com uma horda**.

| Item | Antes | Agora |
| --- | --- | --- |
| Quando | 00:45 e 02:15 | Com a **2ª e a 4ª horda** (01:00 e 03:00): `WHIM_HORDES = [1, 3]` e `WHIM_TIMES_S` derivado de `hordes()` (`PREP_S + i · HOUR_S`), não mais de números soltos |
| Aviso | 3 s antes (`WHIM_WARN_S = 3`) | O mesmo aviso da horda: **5 s** (`WHIM_WARN_S = WARN_S`). Um anúncio só (item 2) |
| Duração | 20 s | 20 s (cobre a entrada da horda, de 6 a 9 s, e a briga) |
| Por que não 00:00 | — | A 1ª horda é a abertura da noite (o jogador ainda está se posicionando); a 2ª e a 4ª espalham os dois Caprichos pela noite e a 4ª, a maior (15 por entrada), termina às 03:20, antes do amanhecer |

O sorteio do tipo (`planWhims`) não muda. Nada muda na rede: o Capricho é calculado pelo `MatchSim` do host a partir do relógio, e os clientes leem o estado dele.

**Testes** (`whims.test.ts`): cada Capricho começa no mesmo segundo de uma horda (`hordes()[i].at`); o aviso começa junto com o aviso da horda (`at - WARN_S`); o 2º termina antes do fim da noite; os testes que usam `WHIM_TIMES_S` continuam valendo.

**Arquivos:** `src/match/whims.ts`, `src/match/whims.test.ts`.

## 2. Card do Capricho grande demais no celular

**Problema:** no celular, o card do Capricho ocupa até metade da tela (título, regra em duas linhas, placar e barra) e fica no meio do topo. Quando o gato sobe até o alto da sala, a câmera para no limite e o gato fica no topo da tela, embaixo do card.

**Correção:** no celular o Capricho vira uma **faixa compacta de canto**, e o aviso se junta ao aviso da horda.

| Parte | Como fica |
| --- | --- |
| Aviso (5 s antes) | **Dentro do card "Vem horda!"**, numa linha a mais: `★ Capricho: Hora do Chinelo`. Some o card separado de aviso (com o item 1 os dois avisos sempre coincidem) |
| Ativo, no celular (`max-height: 500px` deitado e `max-width: 600px` em pé) | Faixa de **uma linha** no **canto superior direito**, abaixo do ☰, longe do centro: `★ Hora do Chinelo · 0/2 · 14s`, com a barra de progresso de 3 px embaixo. Largura máxima de 240 px; nome cortado com reticências se não couber. A regra não aparece (já foi lida no aviso) |
| Ativo, no desktop | Como hoje (card no centro do topo, com regra e placar), que não cobre o gato |
| Placar do Multi | No celular, só o líder e os pontos dele na mesma linha (`Bia 3`); a lista completa continua no desktop |
| Limite | No celular o card nunca passa de **15% da altura da tela** (teste visual nos dois tamanhos) |

**Teste no Chrome:** celular deitado 844×390 e em pé 390×760, noite solo e Multi: aviso dentro do card da horda; durante o Capricho, gato andando até o topo da sala sem nada por cima dele.

**Arquivos:** `src/screens/matchHud.ts` (linha do Capricho no aviso da horda, faixa compacta), `src/styles/screens.css` (`.night__whim` no celular).

## 3. Verificação

- `npm test` e `npm run build`.
- Noite solo no Chrome (desktop): os 2 Caprichos começam com a 2ª e a 4ª horda, com o aviso dentro do card "Vem horda!".
- Celular deitado (844×390) e em pé (390×760): faixa do Capricho no canto, sem cobrir o gato no topo da sala.
