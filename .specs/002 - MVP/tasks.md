# Tasks — Spec 002: MVP Web

Referência: [context.md](./context.md)

Uma branch `feat/002-<fase>` por fase e um commit por task. No fim, merge em `release/002-mvp`.

## 1. Fundação — `feat/002-fundacao`

- [x] 1.1 Adicionar `.env*` ao `.gitignore` (mantendo um `.env.example` versionado com `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`)
- [x] 1.2 Criar o projeto Vite + TypeScript na raiz, com `server.port = 4200` e `strictPort`
- [x] 1.3 Instalar Phaser 4, `@supabase/supabase-js` e Vitest
- [x] 1.4 Criar a estrutura de pastas do context (`src/screens`, `src/ui`, `src/auth`, `src/game`, `src/styles`, `src/data`)
- [x] 1.5 Mover `characters.json` da spec 001 para `src/data/` e tipar em `src/data/characters.ts`
- [x] 1.6 Hash router com parâmetros de query (`mode`) e testes Vitest das rotas

## 2. Design system — `feat/002-design-system`

- [x] 2.1 Baixar Press Start 2P e VT323 (woff2, OFL) para `public/assets/fonts/` e declarar `@font-face`
- [x] 2.2 `tokens.css`: paleta, cores de classe, escala tipográfica e espaçamento
- [x] 2.3 `base.css`: reset, fundo, fonte padrão, sem suavização, foco visível
- [x] 2.4 Componentes `Button`, `TextField`, `Panel`, `Tabs` e `Alert`
- [x] 2.5 Componentes `Loader`, `Badge`, `StatBar`, `CharacterCard` e `Overlay`
- [x] 2.6 Página `#/ui` (só em dev) com a paleta e todos os componentes em todos os estados
- [x] 2.7 Conferir o contraste AA do texto sobre os painéis

## 3. Sprites — `feat/002-sprites`

- [x] 3.1 Exportar do preview da spec 001 as 6 animações × 3 personagens em PNG (`<id>_<anim>.png`, 4 frames 32x32) para `public/assets/sprites/`
- [x] 3.2 Helper `SpriteAnimator` (canvas DOM) para os sprites animados das telas de menu e seleção, com o FPS ajustado pelo ritmo da classe

## 4. Autenticação — `feat/002-auth`

- [ ] 4.1 Configurar o Supabase Auth pelo MCP (Email ligado, Confirm email, Site URL e Redirect URLs do context). **Pendente:** o Supabase MCP não estava conectado e não há credenciais em `.env.local`
- [x] 4.2 Interface `AuthService` (`signUp`, `signIn`, `signOut`, `resendConfirmation`, `getSession`, `onChange`) e testes com mock
- [x] 4.3 Adaptador `SupabaseAuthService` lendo as variáveis `VITE_*`, com tradução dos erros para PT-BR
- [x] 4.4 Tela `#/login` com as abas Entrar / Criar conta e validação dos campos
- [x] 4.5 Tela `#/verify` com reenvio (bloqueio de 60 s) e voltar ao login
- [x] 4.6 Rota `#/auth/callback` que conclui a sessão e redireciona para `#/menu`
- [x] 4.7 Guardas de rota conforme a tabela do context, com testes Vitest

## 5. Menu e seleção — `feat/002-menu`

- [x] 5.1 Tela `#/menu`: logo, saudação com `display_name`, gato animado, botões Solo / Multiplayer / Sair
- [x] 5.2 Navegação por teclado no menu (setas + Enter)
- [x] 5.3 Tela `#/play`: 3 `CharacterCard`, painel com bio, mecânica e `StatBar`s, seleção por clique e ←/→
- [x] 5.4 Guardar o último personagem no `localStorage`
- [x] 5.5 Botão `Iniciar` (solo) / `Buscar partida` (multi) conforme o `mode`
- [x] 5.6 Overlay de busca simulada: loader, cronômetro, 3–6 s aleatórios, "Partida encontrada!" e `Cancelar`

## 6. Lobby — `feat/002-lobby`

- [x] 6.1 Montar o Phaser na rota `#/lobby` (`pixelArt: true`, escala inteira, redimensionamento) e destruir o jogo ao sair da rota
- [x] 6.2 Mapa da praça gerado em código: tiles de piso/grama, bordas e obstáculos com colisão, câmera seguindo o gato
- [x] 6.3 `movement.ts`: velocidade `80 + Agilidade × 1,2`, normalização na diagonal e escolha da animação pela direção (com testes Vitest)
- [x] 6.4 Carregar as spritesheets e registrar as animações com o FPS por classe; `stand` parado e `sit` após 3 s
- [x] 6.5 Modo multi: os outros 2 gatos como NPCs que passeiam e sentam
- [x] 6.6 HUD em DOM: jogador, personagem, badge, dica de controles e `Sair do lobby` / `Esc`

## 7. Release e testes — `release/002-mvp`

- [x] 7.1 Merge das branches `feat/002-*` em `release/002-mvp`
- [x] 7.2 `npm run test` e `npm run build` sem erros
- [x] 7.3 Testar no Chrome: cadastro → confirmação → callback → menu (feito no modo offline em `localhost:4201`; com Supabase real depende da 4.1)
- [x] 7.4 Testar no Chrome: login com conta não confirmada vai para `#/verify`, erros de credencial e logout
- [x] 7.5 Testar no Chrome: solo e multi (busca, cancelar, encontrar) até o lobby com os 3 personagens
- [x] 7.6 Testar no Chrome: movimento nas 8 direções, colisão, animações, NPCs e sair do lobby; console sem erros
- [x] 7.7 Conferir o layout das telas DOM em 1536 px e 390 px (sem overflow horizontal)
- [x] 7.8 Marcar os entregáveis no `context.md`

## Observações da execução

- A porta 4200 estava ocupada por outro projeto durante a execução; os testes no Chrome rodaram em `localhost:4201`. O `vite.config.ts` continua com 4200 e `strictPort`.
- O login foi testado no modo offline de dev. O fluxo com Supabase real fica para quando a 4.1 for feita.
