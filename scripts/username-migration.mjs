export const USERNAME_RE = /^[a-zA-Z0-9_]{3,16}$/;

/**
 * Converte um nome livre (ex.: "Gato Um") em um username válido (`^[a-zA-Z0-9_]{3,16}$`),
 * substituindo espaços por `_`, removendo acentos/símbolos e respeitando o tamanho.
 */
export function toUsername(raw) {
  const normalized = String(raw ?? "")
    .trim()
    .replace(/\s+/g, "_")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_]/g, "");

  const base = normalized.slice(0, 16) || "Gato";
  return base.length >= 3 ? base : base.padEnd(3, "_");
}

/**
 * Monta o plano idempotente de migração de `displayName` → `username`.
 * `existingUsernames` é um Map<username, uid> com as reservas já existentes em `usernames/`.
 */
export function planUsernameMigration(users, existingUsernames) {
  const taken = new Map(existingUsernames);
  const actions = [];

  for (const u of users) {
    const hasValidUsername = typeof u.username === "string" && USERNAME_RE.test(u.username);
    const hasLegacyDisplayName = typeof u.displayName === "string" && u.displayName.length > 0;
    const ownsCurrent = hasValidUsername && taken.get(u.username) === u.uid;

    if (ownsCurrent && !hasLegacyDisplayName) {
      continue;
    }

    let chosen;
    if (hasValidUsername && (!taken.has(u.username) || taken.get(u.username) === u.uid)) {
      chosen = u.username;
    } else {
      const source = u.username || u.displayName || (u.email ? u.email.split("@")[0] : "") || "Gato";
      const base = toUsername(source);
      chosen = base;
      let n = 2;
      while (taken.has(chosen) && taken.get(chosen) !== u.uid) {
        const suffix = `_${n}`;
        chosen = `${base.slice(0, 16 - suffix.length)}${suffix}`;
        n += 1;
      }
    }

    const alreadyReservedBySelf = taken.get(chosen) === u.uid;
    taken.set(chosen, u.uid);

    actions.push({
      uid: u.uid,
      username: chosen,
      needsUserUpdate: !hasValidUsername || u.username !== chosen || hasLegacyDisplayName,
      needsReservation: !alreadyReservedBySelf,
      needsAuthUpdate: true,
    });
  }

  return actions;
}
