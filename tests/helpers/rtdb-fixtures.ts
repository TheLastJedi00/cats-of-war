import type { RulesTestEnvironment } from "@firebase/rules-unit-testing";
import firebase from "firebase/compat/app";
import "firebase/compat/database";
import { verified } from "./rules-env";

export type Cat = "chico" | "nezuko" | "neskau";
export const TS = () => firebase.database.ServerValue.TIMESTAMP;

export interface RoomSeed {
  id?: string;
  code?: string;
  visibility?: "public" | "private";
  status?: "open" | "starting" | "started";
  startsAt?: number;
  /** quem ocupa cada gato */
  players?: Partial<Record<Cat, string>>;
  ready?: boolean;
}

/** Cria uma sala direto no banco (sem regras), com os integrantes informados. */
export async function seedRoom(env: RulesTestEnvironment, seed: RoomSeed = {}): Promise<string> {
  const id = seed.id ?? "room1";
  const code = seed.code ?? "KTZQ";
  const visibility = seed.visibility ?? "public";
  const status = seed.status ?? "open";
  const players = seed.players ?? { chico: "alice" };
  const slots: Record<string, string> = {};
  const roomPlayers: Record<string, unknown> = {};
  const userRoom: Record<string, string> = {};
  for (const [cat, uid] of Object.entries(players)) {
    slots[cat] = uid!;
    roomPlayers[uid!] = { username: uid, character: cat, ready: seed.ready ?? false, joinedAt: 1 };
    userRoom[uid!] = id;
  }
  await env.withSecurityRulesDisabled(async (ctx) => {
    await ctx.database().ref().update({
      [`rooms/${id}`]: {
        code,
        visibility,
        status,
        lobby: `${visibility}:${status}`,
        createdAt: 1,
        ...(seed.startsAt !== undefined ? { startsAt: seed.startsAt } : {}),
        slots,
      },
      [`codes/${code}`]: id,
      [`roomPlayers/${id}`]: roomPlayers,
      ...Object.fromEntries(Object.entries(userRoom).map(([u, r]) => [`userRoom/${u}`, r])),
    });
  });
  return id;
}

/** Banco de um usuário com e-mail confirmado. */
export const dbAs = (env: RulesTestEnvironment, uid: string, token = verified(`${uid}@cats.test`)) =>
  env.authenticatedContext(uid, token).database();

/** Escrita de quem entra numa sala ocupando o gato `cat`. */
export function joinUpdate(roomId: string, uid: string, cat: Cat, username = uid) {
  return {
    [`rooms/${roomId}/slots/${cat}`]: uid,
    [`roomPlayers/${roomId}/${uid}`]: { username, character: cat, ready: false, joinedAt: TS() },
    [`userRoom/${uid}`]: roomId,
  };
}

/** Escrita de quem cria uma sala. */
export function createUpdate(roomId: string, uid: string, cat: Cat, code = "BRSX", visibility: "public" | "private" = "private") {
  return {
    [`rooms/${roomId}`]: {
      code,
      visibility,
      status: "open",
      lobby: `${visibility}:open`,
      createdAt: TS(),
      slots: { [cat]: uid },
    },
    [`codes/${code}`]: roomId,
    [`roomPlayers/${roomId}/${uid}`]: { username: uid, character: cat, ready: false, joinedAt: TS() },
    [`userRoom/${uid}`]: roomId,
  };
}

/** Escrita de quem sai de uma sala em que ainda há outros jogadores. */
export function leaveUpdate(roomId: string, uid: string, cat: Cat) {
  return {
    [`rooms/${roomId}/slots/${cat}`]: null,
    [`roomPlayers/${roomId}/${uid}`]: null,
    [`roomPos/${roomId}/${uid}`]: null,
    [`userRoom/${uid}`]: null,
  };
}

export const pos = (extra: Record<string, unknown> = {}) => ({ x: 100, y: 80, vx: 0, vy: 0, anim: "stand", seq: 1, ...extra });
