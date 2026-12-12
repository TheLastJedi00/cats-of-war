# Tasks — Spec 001: Modelos dos Personagens Iniciais

Referência: [context.md](./context.md)

## 1. Sistema de atributos

- [x] 1.1 Definir a lista de atributos base (ex.: HP, Ataque, Defesa, Velocidade, Furtividade, Agilidade)
- [x] 1.2 Definir a escala dos valores (ex.: 1–100 ou 1–10) e a soma total por personagem, para manter o equilíbrio
- [x] 1.3 Definir como cada atributo afeta o gameplay (dano, esquiva, detecção, cooldowns)
- [x] 1.4 Definir as mecânicas próprias de cada classe (Tank, Stealth, Speedster)

## 2. Personagens

### Chico — Tank (gato malhado)

- [x] 2.1 Escrever a bio (personalidade, origem, motivação)
- [x] 2.2 Distribuir os atributos
- [x] 2.3 Definir a habilidade passiva e as habilidades ativas
- [x] 2.4 Definir a paleta de cores e o conceito visual do sprite 32x32

### Nezuko — Stealth (gata persa)

- [x] 2.5 Escrever a bio
- [x] 2.6 Distribuir os atributos
- [x] 2.7 Definir a habilidade passiva e as habilidades ativas
- [x] 2.8 Definir a paleta de cores e o conceito visual do sprite 32x32

### Neskau — Speedster (gata siamesa)

- [x] 2.9 Escrever a bio
- [x] 2.10 Distribuir os atributos
- [x] 2.11 Definir a habilidade passiva e as habilidades ativas
- [x] 2.12 Definir a paleta de cores e o conceito visual do sprite 32x32

### Equilíbrio

- [x] 2.13 Comparar os três personagens e ajustar os valores (forças e fraquezas claras, nenhum dominante)

## 3. Dados

- [x] 3.1 Criar `characters.json` (ou `.ts`) com bios, atributos e habilidades, num formato reaproveitável depois no Phaser
- [x] 3.2 `build-preview.mjs`: regenera o `preview.html` a partir do `characters.json` + `preview.template.html`

## 4. Preview HTML estilo dex

- [x] 4.1 Montar o layout da dex (lista lateral, ficha do personagem selecionado)
- [x] 4.2 Desenhar um placeholder do sprite em pixel art 32x32 de cada personagem (CSS/canvas, escalado sem suavização)
- [x] 4.3 Mostrar bio, classe e raça
- [x] 4.4 Mostrar os atributos em barras ou gráfico radar
- [x] 4.5 Mostrar as habilidades
- [x] 4.6 Aplicar o visual retrô/pixel (fonte pixel, bordas, cores por classe)
- [x] 4.7 Garantir que funcione em desktop e mobile (testado no Chrome: desktop 1536px e simulação de 390px, sem overflow horizontal)
- [x] 4.8 Salvar como `preview.html` nesta pasta, sem dependências externas

## 5. Revisão

- [ ] 5.1 Revisar os designs no preview
- [ ] 5.2 Aplicar ajustes de bio, atributos e visual
- [ ] 5.3 Fechar a spec e marcar os entregáveis no `context.md`

## 6. Melhorias pedidas na revisão

- [x] 6.1 Trocar as pelagens: Chico passa a ser cinza tigrado e Nezuko marrom com juba creme
- [x] 6.2 Animação sentado: só o rabo balança (4 frames)
- [x] 6.3 Animação em pé, de perfil, com o rabo mexendo (4 frames)
- [x] 6.4 Animação correndo para a direita e para a esquerda (perfil, 4 frames)
- [x] 6.5 Animação andando para cima (de costas) e para baixo (de frente) (4 frames)
- [x] 6.6 Botão para baixar a spritesheet PNG da animação atual
- [x] 6.7 Conferir as animações no navegador (6 animações × 3 personagens, fps por classe e teclado conferidos, sem erros no console)
- [x] 6.8 Ritmo de animação por classe: Tank 0,75× e passada curta · Speedster 1,4× e passada longa · Stealth sem quique e patas baixas
- [x] 6.9 Nezuko de frente/costas: as patas alternam a cada passo (o corpo continua sem quicar), e o pelo extra da persa não cobre mais as patas
