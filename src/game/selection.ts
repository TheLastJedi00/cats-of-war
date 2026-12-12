import { CHARACTERS, getCharacter, type Character } from "../data/characters";

const KEY = "cow.character";

/** Último personagem escolhido (padrão: o primeiro). */
export function selectedCharacter(): Character {
  return getCharacter(localStorage.getItem(KEY) ?? CHARACTERS[0].id);
}

export function selectCharacter(id: string): void {
  localStorage.setItem(KEY, getCharacter(id).id);
}
