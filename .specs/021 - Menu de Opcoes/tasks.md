# Tasks — Spec 021: Menu de Opções

Referência: [context.md](./context.md) · depende das specs 011, 012, 018, 019 e 020

Uma branch `feat/021-<fase>` por fase e um commit por task. No fim, merge em `release/021-menu-de-opcoes`.

## 0. Validação

- [x] 0.1 Respostas: Tela cheia **fica no menu principal**; ☰ ganha **Música e Efeitos** e o login **perde** o botão de som; Opções é um **modal** sobre o menu
- [x] 0.2 Revisão deste context.md por você

## 1. Mudo separado — `feat/021-mudo`

- [x] 1.1 Testes de `src/audio/musicMute.ts` (chave, migração, ouvintes)
- [x] 1.2 `src/audio/musicMute.ts`
- [x] 1.3 Testes de `LoopMusic` com o mudo da música (efeitos não mexem na música); specs 013 e 020 continuam passando
- [x] 1.4 `LoopMusic` ouve `isMusicMuted`/`onMusicMuteChange`

## 2. Toggles — `feat/021-toggles`

- [x] 2.1 Testes de `MusicToggle`/`SfxToggle` (rótulos, `aria-pressed`, som de ligar/desligar)
- [x] 2.2 `src/ui/SoundToggle.ts`: `MusicToggle`, `SfxToggle`, `toggleMusic`, `toggleSfx`
- [x] 2.3 `GameMenu`: Música e Efeitos no lugar do Som (teste + código)
- [x] 2.4 Login sem o `SoundToggle`

## 3. Opções — `feat/021-opcoes`

- [x] 3.1 Testes de `src/ui/OptionsMenu.ts` (itens, Instalar condicional, foco, setas, Voltar/Esc)
- [x] 3.2 `src/ui/OptionsMenu.ts`: Instalar app (Experimental), Música, Efeitos sonoros, Sair da conta, Voltar
- [x] 3.3 `src/screens/menu.ts`: lista Jogar, Dex, Tela cheia, Opções; tirar Instalar, Som e o Sair da conta de fora da lista

## 4. Release e testes — `release/021-menu-de-opcoes`

- [x] 4.1 Merge das branches `feat/021-*` em `release/021-menu-de-opcoes`
- [x] 4.2 `npm test` e `npm run build` sem erros
- [x] 4.3 No Chrome (com os emuladores): os casos da seção Testes do `context.md`. Feito em dev na 4201 (o Vite do projeto; a 4200 é outro projeto), com o `gato1` e uma sonda no `HTMLMediaElement`. Conferidos: login sem botão de som; com `muted=1` antigo e sem a chave nova, Música e Efeitos começam Off e nada toca; menu com Jogar, Dex e Opções (Tela cheia escondida no desktop), dica do Opções; modal com Instalar app (Experimental) visível no Chrome, Música On toca a música do menu com os efeitos desligados, Efeitos On/Off não mexem na música, Música Off pausa e On volta; Sair da conta abre a confirmação e Esc fecha só ela; ↑/↓ no modal; Esc fecha e o foco volta ao Opções; ☰ da praça com Música e Efeitos, estado salvo no reload; partida solo com Música Off sem música de batalha na noite, e Música On no ☰ da partida toca a de batalha; Sair da conta pelas Opções volta ao login; sem erros no console. O pedido nativo de instalar não foi aberto (diálogo do navegador). Ajuste feito no teste: "Efeitos sonoros: On" quebrava em duas linhas no ☰, que passou a usar "Efeitos: On/Off"
- [x] 4.4 Marcar os entregáveis no `context.md` e abrir o PR (#24)
