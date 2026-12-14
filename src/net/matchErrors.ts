import { getCharacter } from "../data/characters";
import type { CatId, MatchErrorCode } from "./MatchService";

const MESSAGES: Record<MatchErrorCode, string> = {
  room_not_found: "Sala não encontrada. Confira as 4 letras.",
  room_full: "Essa sala já está cheia (3 jogadores).",
  character_taken: "Esse gato já foi escolhido nessa sala.",
  room_started: "A partida dessa sala já começou.",
  invalid_code: "O código tem 4 letras (sem I e O).",
  no_session: "Sua sessão expirou. Entre de novo.",
  network: "Sem conexão com o servidor. Verifique sua internet e tente de novo.",
  unknown: "Algo deu errado ao falar com o servidor. Tente de novo.",
};

/** Mensagem em PT-BR; para gato ocupado, sugere os livres. */
export function matchMessage(code: MatchErrorCode, freeCats: CatId[] = []): string {
  if (code !== "character_taken" || freeCats.length === 0) return MESSAGES[code];
  const names = freeCats.map((id) => getCharacter(id).name);
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} ou ${names.at(-1)}`;
  return `${MESSAGES.character_taken} Escolha ${list}.`;
}
