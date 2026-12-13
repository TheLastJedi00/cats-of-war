#!/usr/bin/env node
// Gera database.rules.json. As regras do Realtime Database são JSON com expressões longas
// e repetidas; aqui elas ficam legíveis e com nomes.
// Gerar: npm run rules:build   Conferir se o JSON está em dia: node scripts/build-database-rules.mjs --check
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const CATS = ["chico", "nezuko", "neskau"];
const ANIMS = ["sit", "stand", "run_right", "run_left", "run_up", "run_down", "jump_right", "jump_left"];
/** Altura máxima do salto aceita na posição (o pulo mais alto tem 16 px). */
const MAX_Z = 32;

const or = (...xs) => xs.map((x) => `(${x})`).join(" || ");
const and = (...xs) => xs.map((x) => `(${x})`).join(" && ");
const oneOf = (expr, values) => or(...values.map((v) => `${expr} == '${v}'`));
/** Raiz do banco depois da escrita, vista de um nó `depth` níveis abaixo dela. */
const newRoot = (depth) => "newData" + ".parent()".repeat(depth);

const VERIFIED = "auth != null && auth.token.email_verified == true";
const CODE_RE = "/^[A-HJ-NP-Z]{4}$/";
const isMember = (room = "$roomId") => `root.child('roomPlayers/' + ${room} + '/' + auth.uid).exists()`;
const MEMBER = and(VERIFIED, isMember());

// Apagar a sala: nenhuma vaga pode ser de outra pessoa (ou a sala está vazia).
const noOtherPlayers = and(
  ...CATS.map((c) => `!data.child('slots/${c}').exists() || data.child('slots/${c}').val() == auth.uid`),
);
// Os 3 gatos ocupados e todos com "Pronto" (lido no estado atual, de status → sala).
const allReady = and(
  ...CATS.map(
    (c) =>
      `data.parent().child('slots/${c}').exists() && ` +
      `root.child('roomPlayers/' + $roomId + '/' + data.parent().child('slots/${c}').val() + '/ready').val() == true`,
  ),
);
const startsAtInRange =
  "newData.parent().child('startsAt').isNumber() && " +
  "newData.parent().child('startsAt').val() >= now + 1500 && newData.parent().child('startsAt').val() <= now + 4500";

const number = { ".validate": "newData.isNumber()" };
const deny = { ".validate": false };

const rules = {
  rules: {
    ".read": false,
    ".write": false,

    // Resumo público das salas: código, estado e vagas. Integrantes e posições ficam em nós separados.
    rooms: {
      ".indexOn": ["lobby"],
      // Só a consulta da busca rápida, com limite.
      ".read": and(
        VERIFIED,
        "query.orderByChild == 'lobby'",
        "query.equalTo == 'public:open'",
        "query.limitToFirst <= 20",
      ),
      $roomId: {
        ".read": VERIFIED,
        ".write": and(
          VERIFIED,
          or("!data.exists() && newData.exists()", and("data.exists() && !newData.exists()", noOtherPlayers)),
        ),
        ".validate": "newData.hasChildren(['code', 'visibility', 'status', 'lobby', 'createdAt'])",
        code: {
          ".validate": and(
            `newData.isString() && newData.val().matches(${CODE_RE})`,
            "!data.exists() || data.val() == newData.val()",
            `${newRoot(3)}.child('codes/' + newData.val()).val() == $roomId`,
          ),
        },
        visibility: {
          ".validate": and(oneOf("newData.val()", ["public", "private"]), "!data.exists() || data.val() == newData.val()"),
        },
        createdAt: { ".validate": or("!data.exists() && newData.val() == now", "data.val() == newData.val()") },
        // "<visibilidade>:<estado>", para a consulta da busca rápida.
        lobby: {
          ".write": MEMBER,
          ".validate":
            "newData.val() == newData.parent().child('visibility').val() + ':' + newData.parent().child('status').val()",
        },
        status: {
          ".write": MEMBER,
          ".validate": and(
            "newData.isString()",
            or(
              "!data.exists() && newData.val() == 'open'",
              "data.val() == newData.val()",
              and("data.val() == 'open' && newData.val() == 'starting'", allReady, startsAtInRange),
              "data.val() == 'starting' && newData.val() == 'open'",
              "data.val() == 'starting' && newData.val() == 'started' && now >= data.parent().child('startsAt').val()",
            ),
          ),
        },
        startsAt: {
          ".write": MEMBER,
          ".validate": "newData.isNumber() && newData.parent().child('status').val() == 'starting'",
        },
        // Cada vaga é um gato. Ocupar: vaga vazia, sala aberta e o próprio uid.
        slots: {
          $cat: {
            ".write": and(
              VERIFIED,
              or(
                "!data.exists() && newData.val() == auth.uid && root.child('rooms/' + $roomId + '/status').val() == 'open'",
                "data.val() == auth.uid && !newData.exists()",
              ),
            ),
            // O gato do jogador (roomPlayers) precisa ser o desta vaga: ninguém segura duas.
            ".validate": and(
              oneOf("$cat", CATS),
              "newData.val() == auth.uid",
              `${newRoot(4)}.child('roomPlayers/' + $roomId + '/' + auth.uid + '/character').val() == $cat`,
            ),
          },
        },
        $other: deny,
      },
    },

    // Integrantes da sala. Só quem está na sala lê; cada um escreve o próprio.
    roomPlayers: {
      $roomId: {
        ".read": MEMBER,
        $uid: {
          ".write": and(VERIFIED, "auth.uid == $uid"),
          ".validate": "newData.hasChildren(['name', 'character', 'ready', 'joinedAt'])",
          name: { ".validate": "newData.isString() && newData.val().length >= 3 && newData.val().length <= 16" },
          character: {
            ".validate": `newData.isString() && ${newRoot(4)}.child('rooms/' + $roomId + '/slots/' + newData.val()).val() == $uid`,
          },
          ready: { ".validate": "newData.isBoolean()" },
          joinedAt: number,
          $other: deny,
        },
      },
    },

    // Posições no lobby. Só integrantes leem; cada um grava a própria.
    roomPos: {
      $roomId: {
        ".read": MEMBER,
        $uid: {
          ".write": and(
            VERIFIED,
            "auth.uid == $uid",
            `!newData.exists() || ${newRoot(3)}.child('roomPlayers/' + $roomId + '/' + $uid).exists()`,
          ),
          ".validate": "newData.hasChildren(['x', 'y', 'vx', 'vy', 'anim', 'seq'])",
          x: number,
          y: number,
          vx: number,
          vy: number,
          seq: number,
          z: { ".validate": `newData.isNumber() && newData.val() >= 0 && newData.val() <= ${MAX_Z}` },
          anim: { ".validate": oneOf("newData.val()", ANIMS) },
          // Spec 008: altura na sala (chão, móvel baixo, móvel alto) e se está escondido.
          level: { ".validate": oneOf("newData.val()", [0, 1, 2]).replace(/'/g, "") },
          hidden: { ".validate": "newData.isBoolean()" },
          $other: deny,
        },
      },
    },

    // Índice dos códigos de sala privada. Procura-se um código por vez; não dá para listar.
    codes: {
      $code: {
        ".read": VERIFIED,
        ".write": and(
          VERIFIED,
          or(
            "!data.exists() && newData.exists()",
            `data.exists() && !newData.exists() && !${newRoot(2)}.child('rooms/' + data.val()).exists()`,
          ),
        ),
        ".validate": `newData.isString() && $code.matches(${CODE_RE}) && ${newRoot(2)}.child('rooms/' + newData.val() + '/code').val() == $code`,
      },
    },

    // Sala atual de cada jogador, para voltar a ela ao recarregar a página.
    userRoom: {
      $uid: {
        ".read": and(VERIFIED, "auth.uid == $uid"),
        ".write": and(VERIFIED, "auth.uid == $uid"),
        ".validate": `newData.isString() && ${newRoot(2)}.child('roomPlayers/' + newData.val() + '/' + $uid).exists()`,
      },
    },
  },
};

const json = JSON.stringify(rules, null, 2) + "\n";
const FILE = "database.rules.json";

if (process.argv.includes("--check")) {
  const current = existsSync(FILE) ? readFileSync(FILE, "utf8").replace(/\r\n/g, "\n") : "";
  if (current !== json) {
    console.error(`${FILE} está diferente do gerador. Rode: npm run rules:build`);
    process.exit(1);
  }
} else {
  writeFileSync(FILE, json);
  console.log(`${FILE} gerado`);
}
