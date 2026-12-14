# Tasks — Spec 017: Sessão persistente e refresh token

Referência: [context.md](./context.md) · depende das specs 003, 010 e 012

Uma branch `feat/017-<fase>` por fase e um commit por task. No fim, merge em `release/017-sessao`.

## 0. Validação

- [x] 0.1 Respostas: o login se perde no **site/PWA publicado**; sessão **sem prazo** (só cai ao sair ou por revogação); dev com sessão por aba fica como está
- [x] 0.2 Revisão deste context.md por você

## 1. Diagnóstico — `feat/017-diagnostico`

- [x] 1.1 Conferir a persistência do bundle publicado (certa) e reproduzir no Chrome do PC: logar, fechar a aba, reabrir `/` → menu direto. Falta saber em qual aparelho/navegador o site publicado perde o login
- [x] 1.2 ~~Teste de emulador de persistência~~: descartado (no Node a sessão fica em memória compartilhada e o teste passaria sem persistência); conferido no Chrome
- [x] 1.3 Registrar a causa achada no `context.md` (e corrigir aqui se for pontual, com teste)

## 2. Abrir no menu — `feat/017-abertura`

- [x] 2.1 Testes: `homeFor(status)` e `Router` com fallback por status (`/` e rota desconhecida direto ao destino; rota conhecida com sessão abre direto)
- [x] 2.2 `homeFor` no `guard.ts`; `Router` recebe o fallback como função; `main.ts` usa `homeFor`
- [x] 2.3 Tela de carregamento ("Abrindo a casa…") enquanto `auth.init()` roda, com limite de 8 s (teste do limite)

## 3. Renovação — `feat/017-refresh`

- [x] 3.1 Testes: `refresh()` (sucesso mantém; erro de sessão sai e marca `expired`; erro de rede mantém; no máximo 1× a cada 5 min) e teste de emulador: conta desativada → `refresh()` desloga
- [x] 3.2 `refresh()` e `lastSignOutReason()` no `AuthService` e no `FirebaseAuthService`
- [x] 3.3 `main.ts` chama `refresh()` ao voltar ao app (`visibilitychange`)
- [x] 3.4 Tela de login mostra "Sua sessão expirou. Entre de novo." quando o motivo for `expired`
- [x] 3.5 `navigator.storage.persist()` após login e na abertura já logado
- [x] 3.6 Aviso de expirada também quando o Firebase descarta a sessão na abertura (marca `cow:session`)

## 4. Release e testes — `release/017-sessao`

- [x] 4.1 Merge das branches `feat/017-*` em `release/017-sessao`
- [x] 4.2 `npm test` e `npm run build` sem erros
- [x] 4.3 No Chrome (`npm run preview` na 4200, sem sessão por aba): fechar e reabrir em `/`, `#/dex` e link de sala → menu/rota direto; offline ao voltar → continua logado; conta desativada no emulador → login com aviso; sair numa aba leva a outra ao login. Feito em dev na 4300 (a 4200 estava ocupada) com `VITE_AUTH_PER_TAB=false`. O aviso não aparecia quando o Firebase descartava a sessão na abertura: corrigido com a marca `cow:session`. O "offline ao voltar" ficou só no teste automático (o Chrome do teste não desliga a rede)
- [ ] 4.4 Conferir no site publicado depois do deploy (Chrome desktop, Android e PWA)
- [x] 4.5 Marcar os entregáveis no `context.md` e abrir o PR (#19)
