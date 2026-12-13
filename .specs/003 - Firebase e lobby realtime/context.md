# Spec 003 — Migração para o Firebase e lobby em tempo real

## Objetivo

1. **Trocar o Supabase pelo Firebase** enquanto ainda não há usuários: login, verificação de e-mail e dados no projeto Firebase **Cats of War**.
2. **Multiplayer de verdade no lugar do simulado:**
   - formar e encontrar partidas;
   - lobby em que os 3 integrantes andam juntos em tempo real;
   - vagas, escolha de gato sem repetição, "Pronto" e contagem.
3. **Ambiente de teste com 3 jogadores** numa máquina só, sem depender de e-mail.

```
Login (Firebase Auth) ─► Menu ─► Multiplayer ─► Buscar partida ──┐
                                             ├► Criar sala ──────┼─► Lobby da sala (3 vagas) ─► 3/3 prontos ─► Partida pronta
                                             └► Entrar com código┘
```

O combate continua fora: "Partida pronta" é uma tela de chegada que confirma que os 3 foram juntos.

## Decisões

| Item | Decisão | Motivo |
| --- | --- | --- |
| Provedor | **Firebase** (projeto Cats of War, plano Spark) no lugar do Supabase | Centralizar no Firebase, como planejado desde a spec 002, aproveitando que não há usuários |
| Login | Firebase Auth, e-mail e senha + verificação de e-mail | O envio de verificação do Firebase não tem o limite apertado do SMTP padrão do Supabase |
| Isolamento | Novo adaptador `FirebaseAuthService` atrás do `AuthService` | As telas não mudam |
| Dados persistentes | **Firestore**: perfil do jogador (`users/{uid}`) | Dados que ficam; consultas e regras por documento |
| Estado da sala e movimento | **Realtime Database**: salas, vagas, presença e posições | Cobrado por banda, não por escrita: 3 jogadores a 8 posições/s esgotariam as 20 mil escritas/dia do Firestore em ~15 min |
| Jogador que cai | `onDisconnect` do Realtime Database libera a vaga | Nativo; dispensa heartbeat e limpeza agendada |
| Disputa por vaga e gato | Transação no nó da vaga (`slots/{gato}`) + regras de segurança | Cada vaga **é** um gato: a sala tem no máximo 3 jogadores e nunca dois gatos iguais |
| Cloud Functions | **Não usar** | Exigem o plano Blaze; tudo é resolvido com transações e regras |
| Matchmaking | Busca rápida + **Criar sala** com código de 4 letras + **Entrar com código** | Escolhido na especificação |
| Personagens | Um de cada por sala | Escolhido na especificação |
| Autoridade | Cada cliente é dono da própria posição | É um lobby, sem disputa; servidor autoritativo fica para a spec de combate |
| Abstração de rede | Interfaces `MatchService` e `RoomChannel`, com adaptadores Realtime Database | Mesmo padrão do `AuthService` |
| Testes de backend | **Firebase Emulator Suite** (Auth, Firestore, Realtime Database) + `@firebase/rules-unit-testing` com Vitest | Roda local sem Docker; TDD das regras antes de publicar |
| Teste com 3 jogadores | Contas criadas no **emulador de Auth** (sem e-mail) + **sessão por aba** em dev | Escolhido na especificação; o emulador dispensa criar contas no projeto real |
| Supabase | Removido do código: dependência, adaptador, variáveis | Não fica nada pela metade |
| Modo offline de dev | Removido | O emulador de Auth cobre o mesmo uso, com o comportamento real do Firebase |

## Pré-requisitos

- **Projeto Firebase Cats of War** com:
  - *Authentication → Sign-in method → E-mail/senha* ligado;
  - **Firestore** criado (modo produção);
  - **Realtime Database** criado (já existe).
- **Configuração web** do app (Configurações do projeto → Seus apps → Web) em `.env.local`. Esses valores são públicos; a segurança vem das regras.
- **Java (JDK 21 recomendado)** instalado, exigido pelos emuladores. A Firebase CLI já está instalada (15.22.4).
- `firebase login` feito na máquina, para publicar as regras (`firebase deploy --only firestore:rules,database`).
- O PR #3 (mensagens de erro do Supabase) pode ser fechado sem merge, porque esse código sai nesta spec.

## Login com Firebase

### Fluxo

- **Criar conta:** `createUserWithEmailAndPassword` → `updateProfile({ displayName })` → documento `users/{uid}` no Firestore → `sendEmailVerification` com `url` de retorno para `${origin}/#/auth/callback`.
- **Entrar:** `signInWithEmailAndPassword`. O Firebase cria sessão mesmo sem e-mail confirmado; o app trata isso como "aguardando confirmação".
- **Tela `#/verify`:**
  - mantém `Reenviar e-mail` (com espera de 60 s);
  - ganha o botão `Já confirmei`, que chama `user.reload()` e, se confirmado, vai para o menu;
  - `Usar outra conta` faz logout.
- **Retorno do link:** o Firebase confirma o e-mail na página dele e volta para `#/auth/callback`, que faz `reload()` e segue para `#/menu`.
- **Sair:** `signOut`.

### Guardas de rota

| Situação | Rotas liberadas | Qualquer outra rota leva para |
| --- | --- | --- |
| Sem sessão | `#/login`, `#/auth/callback` | `#/login` |
| Sessão com e-mail não confirmado | `#/verify`, `#/login`, `#/auth/callback` | `#/verify` |
| Sessão confirmada | todas, menos `#/login` e `#/verify` | `#/menu` |

### Erros traduzidos

| Código do Firebase | Mensagem |
| --- | --- |
| `auth/invalid-credential`, `auth/wrong-password`, `auth/user-not-found` | E-mail ou senha incorretos. |
| `auth/email-already-in-use` | Já existe uma conta com esse e-mail. |
| `auth/invalid-email` | E-mail inválido (embaixo do campo). |
| `auth/weak-password` | Senha fraca. |
| `auth/too-many-requests` | Muitas tentativas. Espere um pouco. |
| `auth/network-request-failed` | Sem conexão. |

### Firestore

- `users/{uid}`: `{ displayName, createdAt, lastCharacter }`.
- **Regras:** cada usuário lê e escreve só o próprio documento; `displayName` com 3 a 16 caracteres; `createdAt` não muda depois de criado.

## Salas no Realtime Database

### Estrutura

```
/rooms/{roomId}
    code:        "KTZQ"
    visibility:  "public" | "private"
    status:      "open" | "starting" | "started"
    createdAt:   <timestamp do servidor>
    startsAt:    <timestamp do servidor, só durante a contagem>
    slots/
        chico:   "<uid>"        ← cada vaga é um gato
        nezuko:  "<uid>"
        neskau:  "<uid>"
    players/{uid}
        name, character, ready, joinedAt
    pos/{uid}
        x, y, vx, vy, anim, seq
/codes/{CODE}:          "<roomId>"         ← índice do código
/openRooms/{roomId}:    { createdAt, free: { chico: true, ... } }   ← índice da busca rápida
/userRoom/{uid}:        "<roomId>"         ← sala atual (volta ao recarregar)
```

### Operações (`MatchService`)

| Operação | Como |
| --- | --- |
| **Buscar partida** | Lê `/openRooms` (mais antigas primeiro) e tenta, por transação, ocupar `slots/{gato}` na primeira sala com o gato livre. Se perder a disputa, tenta a próxima. Se não houver, cria uma sala pública |
| **Criar sala** | Gera um código e grava `/codes/{CODE}` só se não existir (tenta outro se colidir). Cria a sala privada já ocupando a vaga do gato |
| **Entrar com código** | `/codes/{CODE}` → sala. Erros: sala não encontrada, sala cheia, gato ocupado, partida já começou |
| **Trocar de gato** | Transação na vaga nova; se der certo, libera a antiga e zera o "Pronto" |
| **Pronto** | Grava `players/{uid}/ready`. Quem perceber 3/3 prontos muda `status` para `starting` com `startsAt = agora + 3 s` (transação) |
| **Sair** | Libera a vaga, apaga `players/{uid}`, `pos/{uid}` e `userRoom/{uid}`; atualiza `/openRooms`. Sala sem ninguém é apagada |
| **Cair** | Ao entrar na sala, o cliente registra `onDisconnect` para fazer a mesma limpeza do "Sair" |

`/openRooms` é só um índice para achar salas rápido; quem decide a vaga é a transação em `slots`.

### Regras de segurança

As regras vão em `database.rules.json`, com testes:

- **Vagas** (`slots/$gato`):
  - `$gato` só pode ser `chico`, `nezuko` ou `neskau`;
  - ocupar só se a vaga estiver vazia, o valor for o próprio `auth.uid` e a sala estiver `open`;
  - liberar só a própria vaga.
- **`players/$uid`:** só o próprio jogador, e só se ocupar a vaga do gato informado.
- **`pos/$uid`:** só o próprio jogador, se for integrante; números válidos e `anim` dentro da lista de animações.
- **Leitura:**
  - `players` e `pos`: só integrantes da sala;
  - `slots`, `status` e `code`: qualquer usuário logado, para a busca e a entrada por código.
- **`status`:**
  - `open → starting`: só com as 3 vagas ocupadas e os 3 prontos;
  - `starting → open`: alguém cancelou;
  - `starting → started`: quando já passou o `startsAt`.
- **`codes/$code`:** criar só se não existir; 4 letras A–Z sem I e O.
- **E-mail confirmado:** tudo exige `auth.token.email_verified == true`.

## Tempo real no lobby

### Envio de posição

- Grava `pos/{uid}` **8 vezes por segundo só enquanto anda**, 1 vez ao parar e 1 a cada 2 s parado.
- `seq` crescente; quem recebe descarta mensagens mais antigas.
- **Banda estimada:** com os 3 andando, ~26 MB por hora de lobby. O Spark dá 10 GB/mês, ou seja, centenas de horas.
- **Conexões:** o Spark permite 100 simultâneas, o que dá ~33 salas cheias ao mesmo tempo. Basta para a fase de testes.

### Outros jogadores na tela

- **Sprite e nome:** cada integrante remoto vira um sprite com o nome em cima.
- **Interpolação:** a posição mostrada fica ~120 ms atrás da última recebida e anda suave entre os pontos. Acima de 300 ms sem atualização, segue pela velocidade (`vx`, `vy`) por até 250 ms e para.
- **Animação:** vem do dado (`anim`); o FPS segue o ritmo da classe (spec 001).
- **Saída:** quem sai some com uma fumacinha de 3 frames.

### Mecânica do lobby

- **HUD da sala:**
  - **código** com `Copiar`;
  - **3 vagas** com nome, gato e `Pronto` / `Esperando`, ou "Vaga livre";
  - botões `Pronto` / `Cancelar pronto` e `Sair da sala`.
- **Trocar de gato:** painel com os 3 gatos e os ocupados desabilitados; troca o sprite na hora e zera o "Pronto".
- **Contagem:** 3/3 prontos inicia `3, 2, 1` sincronizado pelo `startsAt` do servidor. Para se alguém cancelar ou sair.
- **Fim da contagem:** `started` e tela **Partida pronta** (`#/match`).
- **Recarregar a página** no lobby volta para a mesma sala, via `/userRoom/{uid}`.

## Telas

- **Multiplayer (`#/play?mode=multi`):**
  - a escolha do gato continua;
  - o botão de ação vira `Buscar partida`, `Criar sala` e `Entrar com código` (campo de 4 letras);
  - os erros aparecem em PT-BR no overlay ou no campo, mostrando os gatos livres quando o escolhido estiver ocupado.
- **Lobby (`#/lobby?room=<id>`):**
  - a mesma praça da spec 002;
  - no modo multi, os NPCs simulados saem e entram os jogadores reais;
  - o solo continua sem rede.
- **Partida pronta (`#/match?room=<id>`):** os 3 gatos em pé, o nome de cada um, o texto "Combate chega numa próxima spec." e `Voltar ao menu`.

## Ambiente de desenvolvimento e testes

- **`VITE_USE_EMULATORS=true`:** o app conecta nos emuladores (Auth 9099, Firestore 8080, Realtime Database 9000, UI 4000). Sem a variável, usa o projeto real.
- **`VITE_AUTH_PER_TAB=true`** (só em dev): persistência `browserSessionPersistence`, ou seja, cada aba tem o próprio login. 3 abas = 3 jogadores.
- **Contas de teste:**
  - `npm run emulators` sobe os emuladores com dados de exemplo importados de `firebase/seed/`, incluindo 3 contas já confirmadas (`gato1`, `gato2` e `gato3` `@cats.test`);
  - as senhas ficam no `firebase/seed/README.md`;
  - só existem no emulador.
- **Testes de regras:** `npm run test:rules` roda `firebase emulators:exec` com o Vitest e `@firebase/rules-unit-testing`.
- **Testes de cliente:** `npm test` continua com Vitest (interpolação, tradução de erros, guardas).

## Estrutura nova

```
firebase.json, .firebaserc
firestore.rules, firestore.indexes.json
database.rules.json
firebase/seed/               # dados do emulador (3 contas de teste)
src/
├─ firebase.ts               # initializeApp + conexão com emuladores
├─ auth/FirebaseAuthService.ts
├─ net/
│  ├─ MatchService.ts         # interface
│  ├─ RtdbMatchService.ts
│  ├─ RoomChannel.ts          # interface (jogadores, posições, estado da sala)
│  ├─ RtdbRoomChannel.ts
│  └─ interpolation.ts
├─ game/RemoteCat.ts
└─ screens/match.ts
tests/rules/                 # firestore.rules e database.rules.json
```

**Sai:** `@supabase/supabase-js`, `SupabaseAuthService`, `OfflineAuthService`, `game/matchmaking.ts` (busca simulada), `npc.ts` no modo multi e as variáveis `VITE_SUPABASE_*`.

## Fora de escopo

- Combate e regras da partida
- Servidor autoritativo / anti-trapaça
- Cloud Functions e plano Blaze
- App Check
- Chat
- Login social
- Recuperar senha
- Controles de toque

## Entregáveis

- [x] Login, cadastro e verificação de e-mail com Firebase Auth, e Supabase removido (cadastro real no projeto ainda não testado)
- [x] Perfil no Firestore com regras testadas
- [x] Salas no Realtime Database com regras testadas
- [x] Busca rápida, criar sala e entrar com código
- [x] Lobby com 3 jogadores se movendo em tempo real
- [x] Vagas, troca de gato sem repetição, "Pronto" e contagem até "Partida pronta"
- [x] Emuladores com 3 contas de teste e sessão por aba funcionando
