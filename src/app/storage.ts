type StorageApi = Pick<StorageManager, "persisted" | "persist">;

/**
 * Pede ao navegador para não apagar os dados do site (onde fica a sessão) por falta de espaço.
 * Sem prompt próprio; se a API não existir ou o navegador negar, segue sem erro.
 */
export async function requestPersistentStorage(
  storage: StorageApi | undefined = globalThis.navigator?.storage,
): Promise<boolean> {
  if (!storage?.persist || !storage.persisted) return false;
  try {
    if (await storage.persisted()) return true;
    return await storage.persist();
  } catch {
    return false;
  }
}
