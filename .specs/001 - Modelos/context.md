# Spec 001 — Modelos dos Personagens Iniciais

## Contexto do projeto

**Cats of War** é um jogo de batalha de gatos inspirado no estilo de Pokémon Legends Z-A.

| Item          | Definição                          |
| ------------- | ---------------------------------- |
| Estilo visual | HD-2D com pixel art 32x32          |
| Engine        | Phaser                             |
| Build         | Vite + TypeScript                  |
| Plataformas   | Web e Android (APK)                |

## Objetivo

Criar os modelos dos 3 personagens iniciais, com:

- Bio de cada personagem
- Proposta de atributos interessantes para o game

## Personagens

| Nome   | Raça / Pelagem       | Classe    |
| ------ | -------------------- | --------- |
| Chico  | Gato malhado (cinza) | Tank      |
| Nezuko | Gata persa (marrom)  | Stealth   |
| Neskau | Gata siamesa         | Speedster |

### Sistema de atributos

Escala de 1 a 100. Todo personagem soma **360 pontos**: as diferenças vêm da distribuição.

| Atributo    | O que faz                                 | Fórmula                                  | Chico | Nezuko | Neskau |
| ----------- | ----------------------------------------- | ---------------------------------------- | ----- | ------ | ------ |
| Vigor       | HP máximo                                 | `HP = 300 + Vigor × 6`                   | 95    | 50     | 55     |
| Garra       | Dano dos ataques                          | `Dano = DanoBase × (Garra / 60)`         | 60    | 75     | 60     |
| Pelagem     | Defesa                                    | `Redução = Pelagem / (Pelagem + 100)`    | 90    | 45     | 40     |
| Agilidade   | Velocidade de movimento e da esquiva      | `Velocidade = 80 + Agilidade × 1,2 px/s` | 35    | 60     | 95     |
| Furtividade | Dificuldade de ser detectado              | `Detecção = 160 − Furtividade × 1,2 px`  | 30    | 95     | 45     |
| Instinto    | Crítico e percepção de camuflados         | `Crítico = Instinto × 0,3%`              | 50    | 35     | 65     |

**Mecânicas de classe**

- **Tank: Provocação.** Inimigos próximos priorizam o Tank, que recebe metade do knockback.
- **Stealth: Camuflagem.** Pode ficar invisível; atacar ou receber dano revela.
- **Speedster: Embalo.** Acumula velocidade e dano enquanto se move e perde acúmulos ao receber dano.

**Triângulo de vantagens:** Chico vence Neskau · Neskau vence Nezuko · Nezuko vence Chico.

### Chico — Tank

- **Bio:** gato malhado grandalhão criado na feira do bairro, com a orelha esquerda rasgada de uma briga que ele jura ter vencido. Leal, teimoso e comilão; é sempre o primeiro a ficar entre o grupo e o perigo.
- **Habilidades:** Couro de Rua (passiva) · Barrigada · Miado Trovão · **Muralha de Pelos** (especial)
- **Visual:** cinza tigrado, barriga prateada, olhos verdes, coleira azul com plaquinha dourada

### Nezuko — Stealth

- **Bio:** persa marrom de apartamento de luxo que todos acham preguiçosa. À noite atravessa a cidade sem ser vista. Observadora, sarcástica e paciente.
- **Habilidades:** Pelúcia Silenciosa (passiva) · Sumiço · Unhada na Sombra · **Tempestade de Pelos** (especial)
- **Visual:** marrom com juba creme, olhos cobre semicerrados, laço roxo

### Neskau — Speedster

- **Bio:** siamesa creme com pontas chocolate (daí o nome), hiperativa, falante e competitiva. Usa os telhados como pista de corrida e é a mensageira da turma.
- **Habilidades:** Zoomies (passiva) · Arranque · Miau-Miau-Miau · **Três da Manhã** (especial)
- **Visual:** creme com máscara, orelhas, patas e cauda chocolate, olhos azuis, cachecol vermelho

**Animações no preview** (4 frames cada): sentado (balança o rabo), em pé (rabo mexendo) e correndo para direita, esquerda, cima (de costas) e baixo (de frente).

**Movimento por classe:** Chico (Tank) anima 25% mais devagar, com passada mais curta, para mostrar o peso. Neskau (Speedster) anima 40% mais rápido, com passada mais longa. Nezuko (Stealth) corre sem quicar o corpo e quase sem levantar as patas, para parecer estável e silenciosa.

> Detalhes completos (bios, habilidades, recargas e valores derivados) em [characters.json](../../src/data/characters.json).

## Entregáveis

- [x] Bios dos 3 personagens
- [x] Sistema de atributos e valores por personagem
- [x] Preview em HTML, nesta mesma pasta, apresentando os personagens no estilo "dex", para revisão dos designs ([preview.html](./preview.html))
