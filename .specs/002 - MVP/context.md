# Spec 002 — MVP Web

## Objetivo

Ter um **MVP jogável na web**, simples e bonito, que cubra o fluxo completo de entrada no jogo:

```
Login ──► Menu principal ──► Escolher personagem / Buscar partida ──► Lobby (andar com o gato)
```

O foco é **web (desktop)**. A interface precisa funcionar até 390 px de largura, mas os controles de toque e o APK Android ficam para outra spec.

## Decisões

| Item | Decisão | Motivo |
| --- | --- | --- |
| Build | Vite + TypeScript na raiz do repositório | Stack definida na spec 001 |
| Porta de dev | `localhost:4200` | Regra do projeto (front) |
| Telas de interface (login, menu, seleção) | HTML + CSS (DOM), sem framework | Formulários e acessibilidade são mais simples no DOM; zero dependência extra |
| Lobby | Phaser 4 (`pixelArt: true`) | Engine definida na spec 001; versão 4 por ser a atual e mantida |
| Navegação | Hash router próprio (`#/login`, `#/menu`, `#/play`, `#/lobby`) | Funciona em qualquer hospedagem estática sem configurar rewrite |
| Autenticação | Supabase Auth (e-mail + senha com confirmação por e-mail) | **Provisório**: depois vamos centralizar no Firebase |
| Isolamento do provedor | Interface `AuthService` + adaptador `SupabaseAuthService` | A troca para Firebase mexe só no adaptador, nenhuma tela muda |
| Multiplayer | **Simulado** | A busca de partida é fake (timer). Multiplayer real fica para outra spec |
| Dados dos personagens | `characters.json` da spec 001 movido para `src/data/` | Fonte única de verdade para seleção e lobby |
| Sprites | Spritesheets PNG 32x32 exportadas do preview da spec 001 para `public/assets/sprites/` | Reaproveita as 6 animações já aprovadas |
| Fontes | Press Start 2P + VT323, hospedadas no projeto (`public/assets/fonts/`, licença OFL) | Sem chamada a CDN externa |
| Testes | Vitest para a lógica pura (rotas/guardas, fórmula de velocidade, `AuthService` com mock) + testes manuais no Chrome | Não há backend próprio nesta spec |

## Pré-requisitos

- **Projeto Supabase** criado, com URL e *anon key* em `.env.local` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
- **Supabase MCP** conectado ao Claude Code para configurar o Auth (confirmação de e-mail, Site URL e Redirect URLs). Se o MCP não estiver disponível, a configuração é feita pelo painel do Supabase, com os mesmos valores da seção [Autenticação](#1-login).
- Os arquivos `.env*` **não** podem ir para o git (hoje o `.env` da raiz está fora do `.gitignore`).

## Telas

### 1. Login

Rota: `#/login`. Card central sobre o fundo com o logo **CATS OF WAR**.

- **Abas:** `Entrar` | `Criar conta`.
- **Entrar:** e-mail, senha, botão `Entrar`.
- **Criar conta:** nome de jogador (3–16 caracteres, salvo em `user_metadata.display_name`), e-mail, senha (mín. 8 caracteres), confirmar senha, botão `Criar conta`.
- Validação no cliente antes de enviar, com a mensagem de erro embaixo do campo.
- Erros do Supabase traduzidos para PT-BR (credenciais inválidas, e-mail já cadastrado, muitas tentativas).

**Verificação de e-mail**

- Após criar a conta, a tela `#/verify` mostra: "Enviamos um link para **email@...**. Confirme para entrar." com o botão `Reenviar e-mail` (bloqueado por 60 s depois de cada envio) e o link `Voltar ao login`.
- O link do e-mail volta para a raiz do site (`http://localhost:4200/?code=...`, fluxo PKCE). O app troca o código pela sessão, limpa a URL e abre `#/auth/callback`, que mostra a confirmação e segue para `#/menu`. Tokens no hash não funcionariam com o hash router.
- Login de uma conta sem e-mail confirmado leva para `#/verify`.

**Configuração do Supabase Auth**

| Configuração | Valor |
| --- | --- |
| Provedor | Email |
| Confirm email | Ligado |
| Site URL | `http://localhost:4200` |
| Redirect URLs | `http://localhost:4200/**` |

**Modo offline (só em dev):** sem `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY`, o app usa o `OfflineAuthService`, que guarda as contas no `localStorage` e mostra na tela de verificação um link para simular a confirmação. Em produção, sem essas variáveis, o login fica indisponível com um aviso.

**Guardas de rota**

| Situação | Rotas liberadas | Qualquer outra rota leva para |
| --- | --- | --- |
| Sem sessão | `#/login`, `#/auth/callback` | `#/login` |
| E-mail aguardando confirmação (após cadastro ou login sem confirmar) | `#/verify`, `#/login`, `#/auth/callback` | `#/verify` |
| Sessão confirmada | todas, menos `#/login` e `#/verify` | `#/menu` |

Com a confirmação de e-mail ligada, o Supabase não cria sessão para conta não confirmada; por isso o estado "aguardando confirmação" vem do e-mail pendente guardado na aba.

### 2. Menu principal

Rota: `#/menu`.

- Logo grande, saudação "Olá, **<nome>**" e um gato animado (sentado, balançando o rabo) ao lado.
- Botões empilhados:
  - `Solo` → `#/play?mode=solo`
  - `Multiplayer` → `#/play?mode=multi`
  - `Sair` → encerra a sessão e volta para `#/login`
- Navegação por teclado (setas + Enter) com o item focado destacado.

### 3. Escolher personagem / Buscar partida

Rota: `#/play?mode=solo|multi`. Uma tela só.

- **Três cards** (Chico, Nezuko, Neskau) com o sprite animado, nome, badge da classe na cor da classe e 3 atributos de destaque. O card selecionado fica com a borda da cor da classe e o sprite troca para a animação "em pé".
- Painel do personagem selecionado: bio curta, mecânica da classe e as 6 barras de atributos.
- Seleção por clique ou pelas setas ←/→. O último personagem escolhido fica salvo no `localStorage`.
- Botão de ação:
  - **Solo:** `Iniciar` → `#/lobby`.
  - **Multi:** `Buscar partida` → abre o overlay de busca.
- `Voltar` → `#/menu`.

**Busca simulada (multi)**

- Overlay com loader em pixel art, "Buscando partida…" e um cronômetro `00:00`.
- Depois de um tempo aleatório entre 3 e 6 s, mostra "Partida encontrada!" por 1 s e entra em `#/lobby?mode=multi`.
- Botão `Cancelar` fecha o overlay e mantém a seleção.

### 4. Lobby

Rota: `#/lobby?mode=solo|multi`. Cena Phaser ocupando a tela inteira, com escala inteira dos pixels (sem suavização).

- **Mapa:** praça simples gerada em código, com piso e grama em tiles 32x32, bordas com colisão e alguns obstáculos (caixotes, banco). Mapa maior que a tela, com a câmera seguindo o gato.
- **Movimento:** WASD ou setas, 8 direções, com a velocidade normalizada na diagonal.
  - Velocidade pela fórmula da spec 001: `80 + Agilidade × 1,2 px/s` (Chico 122 · Nezuko 152 · Neskau 194).
  - Animações: `run_right` / `run_left` / `run_up` / `run_down` conforme a direção (na diagonal vale a horizontal), `stand` parado e `sit` depois de 3 s parado.
  - FPS das animações multiplicado pelo ritmo de cada classe (spec 001: Tank 0,75×, Speedster 1,4×).
- **Multi (simulado):** os outros dois gatos aparecem como NPCs que passeiam até pontos aleatórios do mapa e às vezes sentam. Sem rede.
- **HUD (DOM sobre o canvas):** nome do jogador, personagem + badge da classe, dica de controles (some após 5 s) e botão `Sair do lobby` (ou `Esc`) → `#/menu`.

## Design system

### Paleta

Tema escuro, roxo noturno, continuando o visual do preview da spec 001.

| Token | Hex | Uso |
| --- | --- | --- |
| `--color-deep` | `#0b0a14` | Fundo da página, sombras das bordas pixeladas |
| `--color-bg` | `#141221` | Fundo das telas |
| `--color-panel` | `#1e1b30` | Cards e painéis |
| `--color-panel-2` | `#2a2542` | Inputs, hover de cards |
| `--color-line` | `#3a3458` | Bordas e divisores |
| `--color-ink` | `#f2ecff` | Texto principal |
| `--color-muted` | `#9a93b8` | Texto secundário, placeholders |
| `--color-primary` | `#ff5d73` | Ação principal (botão primário, foco) |
| `--color-primary-dark` | `#c23a52` | Sombra/pressionado do primário |
| `--color-gold` | `#ffd166` | Destaques, título do logo, item selecionado no menu |
| `--color-success` | `#5fd38d` | Mensagens de sucesso |
| `--color-danger` | `#f26368` | Erros (clareado de #e5484d para passar no contraste AA sobre os painéis) |
| `--class-tank` | `#4a90e2` | Classe Tank (Chico) |
| `--class-stealth` | `#9b6bdf` | Classe Stealth (Nezuko) |
| `--class-speedster` | `#f5a623` | Classe Speedster (Neskau) |

O texto principal sobre `--color-panel` deve ter contraste de pelo menos 4,5:1 (WCAG AA).

### Tipografia

| Papel | Fonte | Tamanhos (px) |
| --- | --- | --- |
| Logo, títulos, botões, badges | Press Start 2P | 8 · 16 · 24 · 32 (sempre múltiplos de 8, para não borrar) |
| Textos, labels, inputs, bio, mensagens | VT323 | 20 · 24 · 32 |

- `-webkit-font-smoothing: none` e `image-rendering: pixelated` em sprites e canvas.
- Espaçamento numa grade de 4 px (`--space-1` = 4 px … `--space-8` = 32 px).

### Componentes padrão

Todos em `src/ui/`, feitos com CSS puro e com a "borda pixelada" (degraus com `box-shadow`, sem `border-radius`).

| Componente | Variações / estados |
| --- | --- |
| `Button` | `primary`, `secondary`, `ghost` · hover, foco (contorno dourado), pressionado (desce 2 px), desabilitado, carregando |
| `TextField` | label, placeholder, erro (borda + mensagem), mostrar/ocultar senha |
| `Panel` | card com título opcional |
| `Tabs` | usado no login |
| `Alert` | `info`, `success`, `error` |
| `Loader` | patinha pixelada animada (3 frames) |
| `Badge` | classe do personagem, na cor da classe |
| `StatBar` | barra de atributo segmentada (estilo da dex) |
| `CharacterCard` | sprite animado + nome + badge, com estado selecionado |
| `Overlay` | fundo escurecido + painel central (busca de partida) |

A rota `#/ui` (só em modo dev) mostra todos os componentes e a paleta, para revisão visual.

## Estrutura de pastas

```
/
├─ index.html
├─ vite.config.ts            # server.port = 4200
├─ public/assets/
│  ├─ fonts/                 # PressStart2P, VT323 (woff2)
│  └─ sprites/               # <id>_<anim>.png (4 frames 32x32)
└─ src/
   ├─ main.ts
   ├─ router.ts              # hash router + guardas
   ├─ styles/                # tokens.css, base.css, components.css
   ├─ ui/                    # componentes
   ├─ screens/               # login, verify, menu, play, lobby
   ├─ auth/                  # AuthService.ts, SupabaseAuthService.ts
   ├─ game/                  # LobbyScene.ts, movement.ts, npc.ts
   └─ data/characters.json
```

## Fora de escopo

- Migração para Firebase
- Multiplayer real (rede, salas, sincronização)
- Combate, habilidades e HUD de batalha
- Recuperar senha e login social
- Controles de toque e build Android
- Deploy

## Entregáveis

- [x] Projeto Vite + TS rodando em `localhost:4200`
- [x] Design system: paleta, tipografia, componentes e página `#/ui`
- [ ] Login e cadastro com Supabase e verificação de e-mail (código pronto e testado no modo offline; falta configurar o projeto Supabase)
- [x] Menu principal com Solo, Multiplayer e Sair
- [x] Tela de escolha de personagem com busca de partida simulada
- [x] Lobby em Phaser com movimentação dos 3 personagens
