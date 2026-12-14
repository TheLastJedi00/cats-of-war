# Spec 017 — Sessão persistente e refresh token

Depende das specs 003 (Firebase Auth), 010 (username) e 012 (PWA).

## Objetivo

1. **Abrir já no menu:** quem tem sessão válida abre o jogo (site, PWA instalado, link compartilhado) direto no **menu inicial**, sem passar pela tela de login.
2. **Refresh token:** a sessão se renova sozinha enquanto o refresh token for válido; o jogador só volta ao login quando a sessão acaba de verdade (saiu, trocou a senha, conta desativada ou token revogado).

## Como está hoje

| Item | Hoje | Problema |
| --- | --- | --- |
| Persistência | `initializeAuth` com `[indexedDBLocalPersistence, browserLocalPersistence]` (`src/firebase.ts`); o Firebase guarda o refresh token no IndexedDB e renova o ID token (1 h) sozinho | Na teoria a sessão já sobrevive a fechar o navegador, mas **no site publicado o jogador está tendo que logar de novo**. A causa ainda não foi reproduzida |
| Abertura | `start()` espera `auth.init()` (`authStateReady`) com a tela vazia; depois o `Router` monta a rota | Sem retorno visual enquanto a sessão é restaurada |
| Rota inicial | `/` (ou rota desconhecida) cai no fallback fixo `/login`; a guarda então manda o verificado para `/menu` | Duas trocas de rota na abertura; o caminho "logado" depende de passar pelo `/login` |
| Renovação | Só a automática do SDK, com o app aberto | Ao voltar do segundo plano (celular, aba esquecida) nada confere se a sessão ainda vale; um token revogado só é notado quando uma chamada ao Firestore/RTDB falha |
| Sessão que cai | `onAuthStateChanged` reaplica as guardas (vai para `/login`) | Ok, mas sem aviso de por que saiu |
| Dev (`VITE_AUTH_PER_TAB=true`) | `browserSessionPersistence`: o login fica no F5 e sai ao fechar a aba | Proposital (3 abas = 3 jogadores) |

### Diagnóstico (fase 1)

- **Bundle publicado** (`cats-of-war.web.app`, 14/12/2026): `DEV:false`, então `perTab` e emuladores ficam desligados e a persistência é `[indexedDBLocalPersistence, browserLocalPersistence]`. A configuração está certa.
- **Chrome no PC** (dev com `VITE_AUTH_PER_TAB=false`, mesmo código de persistência): logar, fechar a aba e abrir `/` numa aba nova → **menu direto**, sessão salva no navegador.
- **Teste automático de persistência no Node:** descartado. No Node o Firebase guarda a sessão em memória compartilhada entre apps do mesmo processo (o teste passaria mesmo sem persistência), e com jsdom o build de navegador do Firebase não aceita o `localStorage` dele. A conferência fica no Chrome (fase 4).
- **Conclusão:** o código não perde a sessão num navegador comum. O login perdido vem do **ambiente** do jogador (lista abaixo) e de a sessão nunca ser conferida ao voltar ao app. As fases 2 e 3 deixam a abertura e a renovação explícitas; falta saber em qual aparelho/navegador acontece para fechar a causa.

Causas prováveis no site publicado:

- o navegador apaga o armazenamento do site (Safari/iOS depois de 7 dias sem uso, modo anônimo, limpeza de dados, falta de espaço);
- o **PWA instalado no iPhone** tem armazenamento separado do Safari: logar no Safari não loga o app da tela inicial (e vice-versa);
- **navegador interno** do WhatsApp/Instagram (link compartilhado) não divide a sessão com o Chrome/Safari;
- algum caminho do app derruba a sessão ou abre o login antes da sessão terminar de carregar.

## Decisões

| Item | Decisão | Motivo |
| --- | --- | --- |
| Refresh token | Continua o do **Firebase Auth** (guardado no IndexedDB, renovação automática). Nada de token próprio nem refresh token em `localStorage` escrito à mão | O SDK já faz rotação e revogação com segurança; um esquema próprio só repetiria isso com mais risco |
| Duração da sessão | **Indefinida**: só cai ao **Sair**, trocar a senha, conta desativada/apagada ou token revogado no console | Resposta da validação. Sem prazo por inatividade |
| Diagnóstico primeiro | Fase 1 reproduz no site publicado (Chrome desktop, Chrome Android, PWA instalado) e registra a causa no topo do PR | O código atual já deveria manter a sessão; corrigir sem achar a causa pode não resolver |
| Rota inicial | O fallback do `Router` passa a depender do status: **verificado → `/menu`**, sem verificar → `/verify`, anônimo → `/login`. `/` e rotas desconhecidas vão direto ao destino certo | Abre no menu sem passar pelo `/login`. Uma função só (`homeFor(status)`) no `guard.ts`, reaproveitada pela guarda |
| Deep links | Rotas conhecidas continuam abrindo direto se a sessão vale (ex.: `#/lobby?code=…` do convite da spec 012) | Não quebrar o convite por link |
| Tela de abertura | Enquanto a sessão é restaurada, um `Loader` ("Abrindo a casa…") sobre o fundo do skyline, no lugar da tela vazia | Evita tela preta e evita piscar o login |
| Restauração lenta | Se `authStateReady` passar de **8 s** (rede ruim), segue com o que tiver no cache: o usuário salvo entra no menu; sem usuário, login | A restauração do Firebase é local; a rede só pesa na renovação. Não prender o jogador no carregamento |
| Renovação ao voltar | Na abertura e ao voltar ao app (`visibilitychange` para visível), no máximo **1× a cada 5 min**, `AuthService.refresh()` chama `getIdToken(true)` (troca forçada do token). Se falhar por rede, a próxima volta tenta de novo | Só a troca forçada nota revogação e conta desativada; sem forçar, o SDK só renova perto de vencer (até 1 h depois). Pega isso logo, e não no meio de uma partida |
| Falha na renovação | Erros de sessão (`auth/user-token-expired`, `auth/user-disabled`, `auth/user-not-found`, `auth/invalid-user-token`) → **sai** e vai ao login com o aviso "Sua sessão expirou. Entre de novo." **Erro de rede → continua logado** | Offline não pode deslogar ninguém |
| Sessão descartada pelo Firebase | Uma marca `cow:session` (no `localStorage`; `sessionStorage` no dev por aba) fica enquanto há sessão. Se a sessão some **sem Sair** (o Firebase descarta sozinho um token revogado/conta desativada, já na abertura), conta como `expired`. Sair (nesta ou em outra aba) apaga a marca antes | Achado no teste do Chrome: na abertura o Firebase descarta a sessão inválida antes do `refresh()` rodar, e o aviso não aparecia |
| Contrato | `AuthService` ganha `refresh(): Promise<AuthStatus>` e um motivo de saída (`lastSignOutReason(): "expired" \| null`) para a tela de login mostrar o aviso | As telas seguem sem conhecer o Firebase |
| Armazenamento persistente | Após login (e na abertura, se já logado), pedir `navigator.storage.persist()` quando existir. Sem prompt próprio, sem erro se negado | Reduz a chance do navegador apagar o IndexedDB por falta de espaço |
| Várias abas | Login/saída numa aba reflete nas outras (o SDK já avisa; a guarda já reage pelo `onChange`) | Só conferir |
| Sem e-mail confirmado | Continua indo para `/verify` mesmo com sessão | Regra da spec 003 |
| Dev por aba | Fica como está (sessão por aba; fechar a aba sai) | Resposta da validação |

## Testes

- **Automáticos:**
  - `homeFor(status)`: verificado → `/menu`, sem verificar → `/verify`, anônimo → `/login`;
  - `Router` com fallback por status: `/` e rota desconhecida vão direto ao destino, sem passar pelo `/login`; rota conhecida com sessão abre direto;
  - `refresh()`: sucesso mantém; erro de sessão sai e marca `expired`; erro de rede mantém o login; não chama mais de 1× a cada 5 min;
  - abertura: com `authStateReady` demorando mais que 8 s, segue com o usuário do cache;
  - emulador: login → recarregar o app (nova instância do `FirebaseAuthService` com persistência local) → status `verified` sem novo login; conta desativada no emulador → `refresh()` desloga.
- **No Chrome:**
  - site local (`npm run preview`, sem sessão por aba): logar, fechar a aba, abrir `/` → menu direto, sem piscar o login;
  - o mesmo com `#/dex` e com link de convite de sala;
  - offline (DevTools) ao voltar para a aba → continua no menu;
  - revogar/desativar a conta no emulador e voltar à aba → login com o aviso de sessão expirada;
  - **site publicado:** reproduzir o problema antes e conferir depois (Chrome desktop e Android, PWA instalado).

## Fora de escopo

- Prazo de expiração por inatividade.
- "Lembrar de mim" opcional na tela de login.
- Login com Google/Apple ou sem senha.
- Juntar a sessão do Safari com a do PWA do iPhone ou com navegadores internos de apps (limitação do sistema; fica documentado).
- APK Android (spec 004, pendente).

## Entregáveis

- [x] Causa do login perdido investigada e registrada no PR (código certo; falta saber o aparelho/navegador)
- [x] Abertura com sessão válida direto no menu (inclusive `/` e PWA), com tela de carregamento no lugar da tela vazia
- [x] Renovação ao voltar ao app, saída só por erro de sessão (nunca por falta de rede) e aviso de sessão expirada no login
- [x] Pedido de armazenamento persistente
- [ ] Conferir no site publicado depois do deploy
