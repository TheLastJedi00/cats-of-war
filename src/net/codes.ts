/** Letras dos códigos de sala: A–Z sem I e O, que se confundem com 1 e 0. */
export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";
export const CODE_LENGTH = 4;

export function generateCode(random: () => number = Math.random): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)];
  return code;
}

/** Código digitado → formato do banco (maiúsculas, sem espaços), ou null se não for válido. */
export function normalizeCode(input: string): string | null {
  const code = input.replace(/\s+/g, "").toUpperCase();
  if (code.length !== CODE_LENGTH) return null;
  return [...code].every((ch) => CODE_ALPHABET.includes(ch)) ? code : null;
}
