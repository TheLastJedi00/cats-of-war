#!/usr/bin/env node
// Gera database.rules.json. As regras do Realtime Database são JSON com expressões longas
// e repetidas; aqui elas ficam legíveis e com nomes.
// Gerar: npm run rules:build   Conferir se o JSON está em dia: node scripts/build-database-rules.mjs --check
import { existsSync, readFileSync, writeFileSync } from "node:fs";

// Spec 027: Cabral e Coraline.
const CATS = ["chico", "nezuko", "neskau", "cabral", "coraline"];
// Spec 022: vagas da sala (entra-se sem gato; o gato é travado depois).
const SEATS = ["0", "1", "2"];
const PRESENCE = ["online", "room", "match"];
const ANIMS = ["sit", "stand", "run_right", "run_left", "run_up", "run_down", "jump_right", "jump_left"];
/** Altura máxima do salto aceita na posição (o pulo mais alto tem 16 px). */
const MAX_Z = 32;
// Spec 009: partida.
const ENTRIES = ["porta", "janela", "cozinha"];
// Spec 030: "interrupted" (mergulho da mariposa anulado por um golpe).
const ROACH_STATES = ["wander", "chase", "bite_windup", "windup", "charge", "recover", "climb", "investigate", "leave", "interrupted", "dead", "gone"];
// Spec 030: mobs da noite.
const MOBS = ["barata", "mariposa"];
// Spec 027: "summon" (Ninhada em Ação) e a Lentidão.
const ACTIONS = ["hit", "status", "push", "faint", "tag", "slipper_hit", "mess_pts", "summon"];
const STATUSES = ["stun", "blind", "taunt", "slow"];
// Spec 027: itens no chão da Coraline.
const ITEM_KINDS = ["caca", "petisco"];
// Spec 030: "dust" (Pó das Asas da mariposa, com a tontura em `stun`).
const BITES = ["bite", "charge", "dodge", "dust"];
const MESS = ["fall", "kick", "tip", "chin", "tv"];
// Spec 011: sons sincronizados de outros gatos na partida.
const SFX = [
  "jump",
  "jump_bounce",
  "slip",
  "atk_patada",
  "atk_patada_chico",
  "atk_patada_nezuko",
  "atk_patada_neskau",
  "atk_barrigada",
  "atk_miado_trovao",
  "atk_muralha_de_pelos",
  "atk_sumico",
  "atk_unhada_na_sombra",
  "atk_tempestade_de_pelos",
  "atk_arranque",
  "atk_miau_miau_miau",
  "atk_tres_da_manha",
  // Spec 027
  "atk_patada_cabral",
  "atk_patada_coraline",
  "atk_bola_de_pelo",
  "atk_bote_na_presa",
  "atk_surto_laranja",
  "atk_presente_da_rua",
  "atk_sopro_protetor",
  "atk_ninhada_em_acao",
  "item_comer",
];

const or = (...xs) => xs.map((x) => `(${x})`).join(" || ");
const and = (...xs) => xs.map((x) => `(${x})`).join(" && ");
const oneOf = (expr, values) => or(...values.map((v) => `${expr} == '${v}'`));
/** Raiz do banco depois da escrita, vista de um nó `depth` níveis abaixo dela. */
const newRoot = (depth) => "newData" + ".parent()".repeat(depth);

const VERIFIED = "auth != null && auth.token.email_verified == true";
const CODE_RE = "/^[A-HJ-NP-Z]{4}$/";
const isMember = (room = "$roomId") => `root.child('roomPlayers/' + ${room} + '/' + auth.uid).exists()`;
const MEMBER = and(VERIFIED, isMember());

// Apagar a sala: nenhuma vaga nem gato pode ser de outra pessoa (ou a sala está vazia).
const noOtherPlayers = and(
  ...SEATS.map((i) => `!data.child('seats/${i}').exists() || data.child('seats/${i}').val() == auth.uid`),
  ...CATS.map((c) => `!data.child('slots/${c}').exists() || data.child('slots/${c}').val() == auth.uid`),
);
// Pelo menos 2 vagas ocupadas e todos nelas com gato e "Pronto" (lido no estado atual, de status → sala).
const seatExists = (i) => `data.parent().child('seats/${i}').exists()`;
const seatPlayer = (i) => `root.child('roomPlayers/' + $roomId + '/' + data.parent().child('seats/${i}').val())`;
const atLeastTwo = or(
  and(seatExists("0"), seatExists("1")),
  and(seatExists("0"), seatExists("2")),
  and(seatExists("1"), seatExists("2")),
);
const allReady = and(
  atLeastTwo,
  ...SEATS.map(
    (i) =>
      `(!${seatExists(i)} || ` +
      `(${seatPlayer(i)}.child('ready').val() == true && ${seatPlayer(i)}.child('character').exists()))`,
  ),
);
/** `uid` tem uma vaga na sala $roomId, no banco depois da escrita (raiz em `root`). */
const hasSeat = (root, uid) => or(...SEATS.map((i) => `${root}.child('rooms/' + $roomId + '/seats/${i}').val() == ${uid}`));
const startsAtInRange =
  "newData.parent().child('startsAt').isNumber() && " +
  "newData.parent().child('startsAt').val() >= now + 1500 && newData.parent().child('startsAt').val() <= now + 4500";

const number = { ".validate": "newData.isNumber()" };
const string = { ".validate": "newData.isString() && newData.val().length <= 40" };
const deny = { ".validate": false };

// Partida: o anfitrião é quem está em roomMatch/{sala}/host.
const IS_HOST = "root.child('roomMatch/' + $roomId + '/host').val() == auth.uid";
const HOST_ONLY = and(VERIFIED, IS_HOST);
const entryList = "newData.val().matches(/^(porta|janela|cozinha)([|](porta|janela|cozinha))?$/)";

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
        // Spec 022: vagas da sala (no máximo 3 pessoas). Ocupar: vaga vazia, sala aberta e o próprio uid.
        seats: {
          $seat: {
            ".write": and(
              VERIFIED,
              or(
                "!data.exists() && newData.val() == auth.uid && root.child('rooms/' + $roomId + '/status').val() == 'open'",
                "data.val() == auth.uid && !newData.exists()",
              ),
            ),
            // Uma vaga por pessoa, e quem ocupa precisa estar na lista de integrantes.
            ".validate": and(
              oneOf("$seat", SEATS),
              "newData.val() == auth.uid",
              ...SEATS.map((i) => `$seat == '${i}' || ${newRoot(1)}.child('${i}').val() != auth.uid`),
              `${newRoot(4)}.child('roomPlayers/' + $roomId + '/' + auth.uid).exists()`,
            ),
          },
        },
        // Cada gato é travado por um jogador com vaga. Travar: gato livre, sala aberta e o próprio uid.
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
              hasSeat(newRoot(4), "auth.uid"),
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
          // Sem `character` = ainda escolhendo o gato (spec 022). Só entra quem tem vaga.
          ".validate": and("newData.hasChildren(['username', 'ready', 'joinedAt'])", hasSeat(newRoot(3), "$uid")),
          username: { ".validate": "newData.isString() && newData.val().matches(/^[a-zA-Z0-9_]{3,16}$/)" },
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
          // Spec 009: HP na partida (0 = desmaiado).
          hp: { ".validate": "newData.isNumber() && newData.val() >= 0" },
          $other: deny,
        },
      },
    },

    // Partida (spec 009). O anfitrião simula as baratas; cada jogador manda as próprias ações.
    roomMatch: {
      $roomId: {
        ".read": MEMBER,
        // A partida inteira só sai junto com a sala (o último a sair apaga as duas).
        ".write": and(VERIFIED, `!newData.exists() && !${newRoot(2)}.child('rooms/' + $roomId).exists()`),
        host: {
          ".write": and(
            VERIFIED,
            or(
              // Assume a vaga vazia ou a de quem saiu da sala.
              and(
                isMember(),
                "newData.val() == auth.uid",
                "!data.exists() || data.val() == auth.uid || !root.child('roomPlayers/' + $roomId + '/' + data.val()).exists()",
              ),
              // O anfitrião larga a vaga (também ao cair, já fora da sala).
              "!newData.exists() && data.val() == auth.uid",
            ),
          ),
        },
        plan: {
          ".write": and(HOST_ONLY, "!data.exists()"),
          ".validate": "newData.hasChildren(['seed', 'h1', 'h2'])",
          seed: number,
          h1: { ".validate": `newData.isString() && ${oneOf("newData.val()", ENTRIES)}` },
          h2: { ".validate": `newData.isString() && ${entryList}` },
          // Spec 030: patente (1 a 7) que decide os mobs da noite.
          tier: { ".validate": oneOf("newData.val()", [1, 2, 3, 4, 5, 6, 7]).replace(/'/g, "") },
          $other: deny,
        },
        t: { ".write": HOST_ONLY, ...number },
        ended: { ".write": HOST_ONLY, ".validate": "newData.isBoolean()" },
        score: {
          ".write": HOST_ONLY,
          ".validate": "newData.hasChildren(['killed'])",
          killed: number,
          // Spec 030: pontos dos abates e abates de cada mob.
          killPoints: number,
          byMob: {
            $mob: { ".validate": and(oneOf("$mob", MOBS), "newData.isNumber() && newData.val() >= 0") },
          },
          fastClearSec: number,
          byCat: {
            $cat: {
              ".validate": and(oneOf("$cat", CATS), "newData.hasChildren(['killed', 'damage', 'faints', 'chineladas'])"),
              killed: number,
              damage: number,
              faints: number,
              chineladas: number,
              dodges: number,
              damageTaken: number,
              taunts: number,
              crits: number,
              messPct: number,
              whimsWon: number,
              whimPoints: number,
              bellSec: number,
              bellBonus: number,
              $other: deny,
            },
          },
          $other: deny,
        },
        // Spec 024: Guizo Dourado e Caprichos de Gato (publicados pelo anfitrião).
        bell: { ".write": HOST_ONLY },
        whim: { ".write": HOST_ONLY },
        roaches: {
          ".write": HOST_ONLY,
          $id: {
            ".validate": "newData.hasChildren(['x', 'y', 'l', 's', 'h', 'f'])",
            x: number,
            y: number,
            l: { ".validate": oneOf("newData.val()", [0, 1, 2]).replace(/'/g, "") },
            s: { ".validate": oneOf("newData.val()", ROACH_STATES) },
            h: number,
            f: { ".validate": "newData.val() == 0 || newData.val() == 1" },
            ax: number,
            ay: number,
            bx: number,
            by: number,
            // Spec 030: mob (ausente = barata) e o último Pó das Asas.
            m: { ".validate": oneOf("newData.val()", MOBS) },
            px: number,
            py: number,
            pl: { ".validate": oneOf("newData.val()", [0, 1, 2]).replace(/'/g, "") },
            pt: number,
            $other: deny,
          },
        },
        // Golpes dos gatos nas baratas. Cada um manda as próprias; o anfitrião aplica e apaga.
        actions: {
          $id: {
            ".write": and(
              VERIFIED,
              or(and(isMember(), "!data.exists() && newData.exists()"), and(IS_HOST, "!newData.exists()")),
            ),
            ".validate": "newData.hasChildren(['uid', 'type', 'cat', 't']) && newData.child('uid').val() == auth.uid",
            uid: string,
            type: { ".validate": oneOf("newData.val()", ACTIONS) },
            cat: { ".validate": oneOf("newData.val()", CATS) },
            t: number,
            roach: string,
            dmg: number,
            chinelo: { ".validate": "newData.isBoolean()" },
            crit: { ".validate": "newData.isBoolean()" },
            status: { ".validate": oneOf("newData.val()", STATUSES) },
            secs: number,
            dx: number,
            dy: number,
            px: number,
            targetUid: string,
            pct: number,
            $other: deny,
          },
        },
        // Ataques de barata num gato: o anfitrião manda; o gato atingido aplica e apaga.
        bites: {
          $uid: {
            $id: {
              ".write": and(VERIFIED, or(and(IS_HOST, "!data.exists() && newData.exists()"), "auth.uid == $uid && !newData.exists()")),
              ".validate": "newData.hasChildren(['roach', 'kind', 'base', 't'])",
              roach: string,
              kind: { ".validate": oneOf("newData.val()", BITES) },
              base: number,
              t: number,
              dx: number,
              dy: number,
              kb: number,
              stun: { ".validate": "newData.isNumber() && newData.val() >= 0 && newData.val() <= 3" },
              $other: deny,
            },
          },
        },
        // Bagunça (spec 008) pela rede: cada um publica o que derrubou.
        mess: {
          $id: {
            ".write": and(MEMBER, "!data.exists() && newData.exists()"),
            ".validate": "newData.hasChildren(['uid', 'k', 't']) && newData.child('uid').val() == auth.uid",
            uid: string,
            k: { ".validate": oneOf("newData.val()", MESS) },
            t: number,
            id: string,
            x: number,
            y: number,
            dir: { ".validate": "newData.val() == 1 || newData.val() == -1" },
            rot: number,
            $other: deny,
          },
        },
        // Itens no chão da Coraline (spec 027): quem largou publica e apaga; quem come marca `by` uma vez.
        items: {
          $id: {
            ".write": and(
              MEMBER,
              or(
                "!data.exists() && newData.exists() && newData.child('uid').val() == auth.uid && !newData.child('by').exists()",
                "data.exists() && !newData.exists() && data.child('uid').val() == auth.uid",
              ),
            ),
            ".validate": "newData.hasChildren(['uid', 'k', 'v', 'x', 'y', 'l', 't'])",
            uid: string,
            k: { ".validate": oneOf("newData.val()", ITEM_KINDS) },
            v: { ".validate": oneOf("newData.val()", [0, 1, 2]).replace(/'/g, "") },
            x: number,
            y: number,
            l: { ".validate": oneOf("newData.val()", [0, 1, 2]).replace(/'/g, "") },
            t: number,
            by: {
              ".write": and(MEMBER, "!data.exists() && newData.exists()"),
              ".validate": "newData.isString() && newData.val() == auth.uid",
            },
            $other: deny,
          },
        },
        // Sons de ataques e ações de outros gatos (spec 011).
        sfx: {
          $id: {
            ".write": and(MEMBER, "!data.exists() && newData.exists()"),
            ".validate": "newData.hasChildren(['uid', 's', 't']) && newData.child('uid').val() == auth.uid",
            uid: string,
            s: { ".validate": oneOf("newData.val()", SFX) },
            t: number,
            $other: deny,
          },
        },
        $other: deny,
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

    // Spec 022: presença (online, numa sala ou na partida). Lê-se uma pessoa por vez; ninguém lista.
    presence: {
      $uid: {
        ".read": VERIFIED,
        ".write": and(VERIFIED, "auth.uid == $uid"),
        ".validate": "newData.hasChildren(['s', 'at'])",
        s: { ".validate": oneOf("newData.val()", PRESENCE) },
        at: { ".validate": "newData.val() == now" },
        $other: deny,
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
