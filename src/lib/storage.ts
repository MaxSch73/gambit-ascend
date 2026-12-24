// Sichere Wrapper für localStorage/sessionStorage (z. B. Safari-Privatmodus oder defekte Einträge).

/** Gespeicherte Online-Partie je Raum und Sitz. */
export const MATCH_PREFIX = 's27:match:';
export const recKey = (code: string, host: boolean) => MATCH_PREFIX + code + (host ? ':h' : ':g');

export function readText<F extends string | null>(key: string, fallback: F): string | F {
  try {
    const v = globalThis.localStorage.getItem(key);
    return v === null ? fallback : v;
  } catch {
    return fallback;
  }
}

export function writeText(key: string, value: string): boolean {
  try {
    globalThis.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function readJson<T>(key: string, fallback: T, sanitize?: (raw: unknown) => T): T {
  try {
    const raw = globalThis.localStorage.getItem(key);
    if (raw === null) return fallback;
    const parsed: unknown = JSON.parse(raw);
    return sanitize ? sanitize(parsed) : (parsed as T);
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): boolean {
  try {
    globalThis.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function readSession(key: string): string | null {
  try {
    return globalThis.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeSession(key: string, value: string): boolean {
  try {
    globalThis.sessionStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeKey(key: string): void {
  try {
    globalThis.localStorage.removeItem(key);
  } catch {
    // nicht verfügbar
  }
}

/** Alle localStorage-Schlüssel mit diesem Präfix (leer, wenn der Speicher nicht verfügbar ist). */
export function keysWithPrefix(prefix: string): string[] {
  try {
    const ls = globalThis.localStorage;
    const out: string[] = [];
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      if (k !== null && k.startsWith(prefix)) out.push(k);
    }
    return out;
  } catch {
    return [];
  }
}
