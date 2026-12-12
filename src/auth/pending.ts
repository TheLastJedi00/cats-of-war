const KEY = "cow.pendingEmail";

/** E-mail aguardando confirmação, guardado na aba atual. */
export const pending = {
  get: () => sessionStorage.getItem(KEY),
  set: (email: string) => sessionStorage.setItem(KEY, email),
  clear: () => sessionStorage.removeItem(KEY),
};
