# Cats of War

Jogo web de gatos em pixel art. Vite + TypeScript, Phaser no lobby e Firebase (Auth, Firestore e Realtime Database).

## Rodando

```bash
npm install
cp .env.example .env.local   # preencha a configuração web do Firebase
npm run dev                  # http://localhost:4200
```

## Emuladores do Firebase

Em desenvolvimento o app usa os emuladores locais, sem tocar no projeto real (`VITE_USE_EMULATORS=true`).

Precisa de:
- [Firebase CLI](https://firebase.google.com/docs/cli) (`npm i -g firebase-tools`);
- **Java 21 ou mais novo**. Se o Java do sistema for mais antigo, aponte `COW_JAVA_HOME` no `.env.local` para um JDK 21+.

```bash
npm run emulators   # Auth :9099, Firestore :8080, Realtime Database :9000, painel em http://127.0.0.1:4000
```

Os emuladores usam o projeto `demo-cats-of-war` e começam vazios a cada subida, já com 3 contas de teste confirmadas:

| E-mail | Senha |
| --- | --- |
| `gato1@cats.test` | `gato1-senha` |
| `gato2@cats.test` | `gato2-senha` |
| `gato3@cats.test` | `gato3-senha` |

### Testando com 3 jogadores

Com `VITE_AUTH_PER_TAB=true`, cada aba guarda o próprio login:

1. `npm run emulators` num terminal e `npm run dev` em outro.
2. Abra 3 abas em `http://localhost:4200` e entre com uma conta de teste em cada.

## Testes

```bash
npm test             # testes do cliente (Vitest + jsdom)
npm run test:rules   # regras do Firestore e do Realtime Database, nos emuladores
npm run build        # checagem de tipos + build de produção
```

## Specs

O planejamento fica em [`.specs/`](.specs/), uma pasta por spec, com `context.md` e `tasks.md`.
