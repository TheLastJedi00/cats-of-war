export const USERNAME_RE: RegExp;

export interface LegacyUser {
  uid: string;
  username?: string;
  displayName?: string;
  email?: string;
}

export interface MigrationAction {
  uid: string;
  username: string;
  needsUserUpdate: boolean;
  needsReservation: boolean;
  needsAuthUpdate: boolean;
}

export function toUsername(raw: string): string;
export function planUsernameMigration(
  users: LegacyUser[],
  existingUsernames: Map<string, string>,
): MigrationAction[];
