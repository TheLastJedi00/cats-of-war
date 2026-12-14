import type { CatId, JoinedRoom, MatchService } from "../../src/net/MatchService";

// Spec 022: entra-se na sala sem gato e trava-se o gato depois. Atalhos dos testes para os dois passos.
export const createWith = async (m: MatchService, cat: CatId): Promise<JoinedRoom> => m.pickCharacter(await m.createRoom(), cat);
export const joinWith = async (m: MatchService, code: string, cat: CatId): Promise<JoinedRoom> =>
  m.pickCharacter(await m.joinByCode(code), cat);
export const quickWith = async (m: MatchService, cat: CatId): Promise<JoinedRoom> => m.pickCharacter(await m.quickMatch(), cat);
