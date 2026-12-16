import type { RulesTestEnvironment } from "@firebase/rules-unit-testing";
import firebase from "firebase/compat/app";
import "firebase/compat/database";
import { verified } from "./rules-env";

export type Cat = "chico" | "nezuko" | "neskau" | "cabral" | "coraline";
/** Vaga padrão de um gato nos testes (spec 022): chico 0, nezuko 1, neskau 2; spec 027: cabral 0, coraline 1. */
const SEAT: Record<Cat, string> = { chico: "0", nezuko: "1", neskau: "2", cabral: "0", coraline: "1" };
export const seatOf = (cat: Cat) => SEAT[cat];
export const TS = () => firebase.database.ServerValue.TIMESTAMP;

export interface RoomSeed {
  id?: string;
  code?: string;
  visibility?: "public" | "private";
  status?: "open" | "starting" | "started";
  startsAt?: number;
  /** quem ocupa cada gato */
  players?: Partial<Record<Cat, string>>;
  /** Spec 022: quem está na sala ainda escolhendo o gato (pega as vagas livres). */
  pickers?: string[];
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
  const seats: Record<string, string> = {};
  const userRoom: Record<string, string> = {};
  for (const [cat, uid] of Object.entries(players)) {
    slots[cat] = uid!;
    seats[seatOf(cat as Cat)] = uid!;
    roomPlayers[uid!] = { username: uid, character: cat, ready: seed.ready ?? false, joinedAt: 1 };
    userRoom[uid!] = id;
  }
  for (const uid of seed.pickers ?? []) {
    const free = ["0", "1", "2"].find((s) => !seats[s])!;
    seats[free] = uid;
    roomPlayers[uid] = { username: uid, ready: false, joinedAt: 1 };
    userRoom[uid] = id;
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
        seats,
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

/** Spec 022: escrita de quem entra na sala sem gato, pegando a vaga `seat`. */
export function enterUpdate(roomId: string, uid: string, seat: string, username = uid) {
  return {
    [`rooms/${roomId}/seats/${seat}`]: uid,
    [`roomPlayers/${roomId}/${uid}`]: { username, ready: false, joinedAt: TS() },
    [`userRoom/${uid}`]: roomId,
  };
}

/** Spec 022: escrita de quem já está na sala e trava o gato `cat`. */
export function pickUpdate(roomId: string, uid: string, cat: Cat) {
  return {
    [`rooms/${roomId}/slots/${cat}`]: uid,
    [`roomPlayers/${roomId}/${uid}/character`]: cat,
    [`roomPlayers/${roomId}/${uid}/ready`]: false,
  };
}

/** Escrita de quem entra numa sala já ocupando o gato `cat` (vaga padrão do gato). */
export function joinUpdate(roomId: string, uid: string, cat: Cat, username = uid, seat = seatOf(cat)) {
  return {
    [`rooms/${roomId}/seats/${seat}`]: uid,
    [`rooms/${roomId}/slots/${cat}`]: uid,
    [`roomPlayers/${roomId}/${uid}`]: { username, character: cat, ready: false, joinedAt: TS() },
    [`userRoom/${uid}`]: roomId,
  };
}

/** Escrita de quem cria uma sala (vaga 0, com o gato `cat` ou sem gato). */
export function createUpdate(roomId: string, uid: string, cat: Cat | null, code = "BRSX", visibility: "public" | "private" = "private") {
  return {
    [`rooms/${roomId}`]: {
      code,
      visibility,
      status: "open",
      lobby: `${visibility}:open`,
      createdAt: TS(),
      seats: { 0: uid },
      ...(cat ? { slots: { [cat]: uid } } : {}),
    },
    [`codes/${code}`]: roomId,
    [`roomPlayers/${roomId}/${uid}`]: { username: uid, ...(cat ? { character: cat } : {}), ready: false, joinedAt: TS() },
    [`userRoom/${uid}`]: roomId,
  };
}

/** Escrita de quem sai de uma sala em que ainda há outros jogadores. */
export function leaveUpdate(roomId: string, uid: string, cat: Cat | null, seat = cat ? seatOf(cat) : "0") {
  return {
    [`rooms/${roomId}/seats/${seat}`]: null,
    ...(cat ? { [`rooms/${roomId}/slots/${cat}`]: null } : {}),
    [`roomPlayers/${roomId}/${uid}`]: null,
    [`roomPos/${roomId}/${uid}`]: null,
    [`userRoom/${uid}`]: null,
  };
}

export const pos = (extra: Record<string, unknown> = {}) => ({ x: 100, y: 80, vx: 0, vy: 0, anim: "stand", seq: 1, ...extra });
