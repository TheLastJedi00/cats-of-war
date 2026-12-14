# Spec 021 — Menu de Opções

Depende das specs 011 (mudo), 012 (instalar app), 014/016 (tela cheia), 018 (Sair da conta e menu ☰), 019 (som dos botões) e 020 (música do menu e item Som).

## Objetivo

Reduzir os botões do menu principal juntando as configurações num item **Opções**, que abre um modal com **Instalar app (Experimental)**, **Música**, **Efeitos sonoros** e **Sair da conta**. O único "Som: On/Off" vira **dois controles separados**: um para a música e outro para os efeitos.

## Menu principal

| Hoje | Depois |
| --- | --- |
| Jogar | Jogar |
| Dex | Dex |
| Instalar app (quando dá para instalar) | → Opções |
| Tela cheia (quando oferecida) | **Fica** no menu principal (validado) |
| Som: On/Off | → Opções, dividido em Música e Efeitos sonoros |
| Sair da conta (vermelho, fora da lista) | → Opções, último item |
| — | **Opções** (novo), último item da lista |

Fica: **Jogar, Dex, Tela cheia (se oferecida), Opções**. As setas ↑/↓ passam só pela lista (o Sair da conta não está mais embaixo dela).

| Item | Dica |
| --- | --- |
| Opções | "Instalar app, música, efeitos e conta." |

## Modal Opções

Abre sobre o menu, como o modal Jogar (spec 015): `Overlay` com título **Opções**, sem rota nova, e a música do menu continua tocando.

| Ordem | Item | Comportamento |
| --- | --- | --- |
| 1 | **Instalar app (Experimental)** | Só aparece quando dá para instalar (mesma regra da spec 012). Abre o pedido nativo ou, no iPhone/iPad, o passo a passo por cima das Opções; o "Entendi" volta o foco para este item |
| 2 | **Música: On/Off** | Liga ou desliga só a música (menu e batalha) |
| 3 | **Efeitos sonoros: On/Off** | Liga ou desliga só os efeitos (golpes, mobs e sons da interface) |
| 4 | **Sair da conta** | Vermelho com ícone (`LogoutButton`, spec 018), separado dos outros; pede confirmação como hoje |
| — | **Voltar** | Fecha o modal (som de voltar); Esc e tocar fora também fecham. O foco volta para o item Opções |

- Cada item mostra o rótulo e uma dica curta embaixo, no estilo dos itens do modal Jogar:
  - Instalar app (Experimental): "Atalho na tela inicial, abre em tela cheia."
  - Música: "Música do menu e das partidas."
  - Efeitos sonoros: "Golpes, mobs e sons dos botões."
  - Sair da conta: "Encerra a sessão neste aparelho."
- O foco começa no primeiro item visível; ↑/↓ passam pelos itens e pelo Voltar.
- Os rótulos seguem o estado na hora, mude onde mudar (☰ incluído).

## Música e Efeitos separados

| Item | Decisão | Motivo |
| --- | --- | --- |
| Dois estados | `musicMuted` e `sfxMuted`, cada um salvo no `localStorage` | Quem quer ouvir os golpes sem música (ou o contrário) |
| Chaves | Efeitos usam a chave de hoje (`cats-of-war:muted`); Música ganha `cats-of-war:music-muted` | Não perde a escolha de quem já desligou o som |
| Migração | Sem a chave da música, ela **copia** a de hoje: quem estava com Som: Off continua com tudo desligado | Ninguém é surpreendido por música depois de atualizar |
| Motor | `LoopMusic` (spec 020) passa a ouvir o mudo da **música** (`isMusicMuted`/`onMusicMuteChange`), não o dos efeitos. Menu e batalha usam o mesmo | Um controle para as duas músicas |
| Efeitos | O motor de efeitos (spec 011) segue com o mudo de hoje; os sons da interface (spec 019) também obedecem a ele | Botões são efeitos |
| Som de ligar/desligar | Os dois toggles tocam `ui_toggle_on`/`ui_toggle_off` (`data-sfx="off"`, sem som duplo). No Efeitos, o "desligar" é poupado pelo corte (spec 019); ao ligar, toca depois de tirar o mudo. Na Música, o som só toca se os efeitos estiverem ligados | Mesma resposta de hoje, sem tocar efeito com efeitos desligados |
| Destravar áudio | Os dois toggles chamam `unlockAudio()`, como o Som de hoje | Primeiro toque pode ser neles |

## Outros lugares do som

| Onde | Hoje | Depois |
| --- | --- | --- |
| Menu ☰ (praça, partida, treino) | Som: On/Off | **Música: On/Off** e **Efeitos: On/Off** no lugar do Som (validado) |
| Login | `SoundToggle` abaixo do formulário (spec 020) | **Sai** (validado): a música se desliga em Opções, depois de entrar |
| Menu principal | Item Som (spec 020) | Sai: vai para Opções |

O `SoundToggle` vira dois: `MusicToggle` e `SfxToggle` (mesmo visual de botão secundário, `aria-pressed` e `title`), usados no ☰. No ☰ o rótulo é o curto **"Efeitos: On/Off"**: "Efeitos sonoros: On" quebrava em duas linhas no painel. Em Opções os itens seguem o estilo do modal Jogar (título e dica), com as mesmas funções `toggleMusic`/`toggleSfx`.

**Modais empilhados:** a confirmação do Sair da conta abre por cima das Opções. O `Overlay` passa a reagir a Esc e Tab só no modal de cima (antes, um Esc fechava os dois), e o foco inicial pula botões escondidos (o Instalar, quando não dá para instalar).

## Estrutura

```
src/audio/
├─ sfx.ts          # mudo dos efeitos (como hoje)
├─ musicMute.ts    # isMusicMuted, setMusicMuted, onMusicMuteChange + migração da chave
├─ musicMute.test.ts
└─ music.ts        # LoopMusic ouve o mudo da música
src/ui/
├─ SoundToggle.ts  # MusicToggle, SfxToggle, toggleMusic, toggleSfx, rótulos
└─ OptionsMenu.ts  # modal Opções (abre/fecha, foco, setas)
src/screens/menu.ts # Jogar, Dex, Tela cheia, Opções
```

## Testes

- **Vitest**:
  - `musicMute`: salva e lê a chave; migração (sem chave da música e `muted=1` → música desligada; `muted=0` → ligada); avisa ouvintes;
  - `LoopMusic`: desligar a música pausa na hora (como o mudo de hoje); desligar efeitos **não** mexe na música; os testes das specs 013 e 020 passam com o mudo novo;
  - `SoundToggle`: rótulos "Música: On/Off", "Efeitos sonoros: On/Off" e o curto "Efeitos: On/Off" (☰); toggle da música não toca som com efeitos desligados; efeitos tocam o "desligar" poupado;
  - `OptionsMenu`: Instalar some quando não dá para instalar; ordem dos itens; Voltar/Esc fecham e devolvem o foco ao Opções; setas passam pelos itens;
  - `GameMenu`: tem Música e Efeitos no lugar do Som.
- **No Chrome** (sonda no `HTMLMediaElement`, como na spec 020):
  - menu principal mostra só Jogar, Dex, (Tela cheia) e Opções; setas e dicas;
  - Opções: Instalar (Experimental) aparece/some conforme o navegador; Música Off pausa a música do menu e On volta; Efeitos Off silencia os botões e a música continua;
  - estados salvos ao recarregar; com `muted=1` antigo e sem a chave nova, tudo começa desligado;
  - Sair da conta em Opções pede confirmação e volta ao login; login sem botão de som;
  - ☰ da praça e da partida: Música e Efeitos funcionam e o rótulo em Opções acompanha; música de batalha obedece à Música.

## Fora de escopo

- Volume em níveis (slider) para música ou efeitos
- Tela própria de Opções (rota)
- Mover Tela cheia para Opções
- Botão de som no login

## Entregáveis

- [x] Menu principal com Jogar, Dex, Tela cheia e Opções
- [x] Modal Opções com Instalar app (Experimental), Música, Efeitos sonoros e Sair da conta
- [x] Música e efeitos com mudo separado, salvos e com migração do Som de hoje
- [x] ☰ com Música e Efeitos; login sem botão de som
