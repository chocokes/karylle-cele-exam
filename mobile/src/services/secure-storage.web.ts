/**
 * Browsers have no hardware keystore; tokens are kept in localStorage for this origin only.
 * (Access tokens are short-lived and refresh tokens rotate on every use.)
 */
export const secureStorage = {
  get: async (key: string) => {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  set: async (key: string, value: string) => {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      /* storage unavailable (private mode) */
    }
  },
  remove: async (key: string) => {
    try {
      globalThis.localStorage?.removeItem(key);
    } catch {
      /* ignore */
    }
  },
};
