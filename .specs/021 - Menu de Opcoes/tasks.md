# Tasks — Spec 021: Menu de Opções

Referência: [context.md](./context.md) · depende das specs 011, 012, 018, 019 e 020

Uma branch `feat/021-<fase>` por fase e um commit por task. No fim, merge em `release/021-menu-de-opcoes`.

## 0. Validação

- [x] 0.1 Respostas: Tela cheia **fica no menu principal**; ☰ ganha **Música e Efeitos** e o login **perde** o botão de som; Opções é um **modal** sobre o menu
- [x] 0.2 Revisão deste context.md por você

## 1. Mudo separado — `feat/021-mudo`

- [ ] 1.1 Testes de `src/audio/musicMute.ts` (chave, migração, ouvintes)
- [ ] 1.2 `src/audio/musicMute.ts`
- [ ] 1.3 Testes de `LoopMusic` com o mudo da música (efeitos não mexem na música); specs 013 e 020 continuam passando
- [ ] 1.4 `LoopMusic` ouve `isMusicMuted`/`onMusicMuteChange`

## 2. Toggles — `feat/021-toggles`

- [ ] 2.1 Testes de `MusicToggle`/`SfxToggle` (rótulos, `aria-pressed`, som de ligar/desligar)
- [ ] 2.2 `src/ui/SoundToggle.ts`: `MusicToggle`, `SfxToggle`, `toggleMusic`, `toggleSfx`
- [ ] 2.3 `GameMenu`: Música e Efeitos no lugar do Som (teste + código)
- [ ] 2.4 Login sem o `SoundToggle`

## 3. Opções — `feat/021-opcoes`

- [ ] 3.1 Testes de `src/ui/OptionsMenu.ts` (itens, Instalar condicional, foco, setas, Voltar/Esc)
- [ ] 3.2 `src/ui/OptionsMenu.ts`: Instalar app (Experimental), Música, Efeitos sonoros, Sair da conta, Voltar
- [ ] 3.3 `src/screens/menu.ts`: lista Jogar, Dex, Tela cheia, Opções; tirar Instalar, Som e o Sair da conta de fora da lista

## 4. Release e testes — `release/021-menu-de-opcoes`

- [ ] 4.1 Merge das branches `feat/021-*` em `release/021-menu-de-opcoes`
- [ ] 4.2 `npm test` e `npm run build` sem erros
- [ ] 4.3 No Chrome (com os emuladores): os casos da seção Testes do `context.md`
- [ ] 4.4 Marcar os entregáveis no `context.md` e abrir o PR
