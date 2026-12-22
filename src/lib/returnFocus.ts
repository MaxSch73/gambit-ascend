// Fokusrückgabe für Dialoge und Menüs ohne eigene Fokusfalle, als Attachment: {@attach returnFocus(...)}.

const usable = (el: Element | null): el is HTMLElement =>
  el instanceof HTMLElement && el !== document.body && el.isConnected && !el.matches(':disabled') && el.getClientRects().length > 0;

/**
 * Beim Schließen geht der Fokus an den Auslöser zurück. Ist der weg oder gesperrt, an das erste nutzbare Ziel aus `fallbacks`;
 * mit `opener: false` immer dorthin. Liegt der Fokus inzwischen woanders, bleibt er dort.
 */
export function returnFocus(fallbacks: string[], { opener = true }: { opener?: boolean } = {}) {
  return (el: Element) => {
    const from = opener ? document.activeElement : null;
    // erst wenn die Seite umgebaut ist: dann stehen neue Knöpfe und Sperren fest
    return () => void setTimeout(() => {
      const at = document.activeElement;
      if (at && at !== document.body && !el.contains(at)) return;
      const to = usable(from) ? from : fallbacks.map((f) => document.querySelector(f)).find(usable);
      to?.focus({ preventScroll: true });
    });
  };
}

/**
 * Fokus nach dem Öffnen. Verzögert, damit der auslösende Mausklick ihn nicht gleich wieder wegnimmt; erneut versucht,
 * solange die Einblend-Animation das Ziel noch unsichtbar (und damit nicht fokussierbar) hält.
 */
export function takeFocus(selector: string, delay = 0) {
  return (el: Element) => {
    let id: ReturnType<typeof setTimeout>;
    let tries = 0;
    const go = () => {
      const to = el.querySelector<HTMLElement>(selector);
      to?.focus({ preventScroll: true });
      if (document.activeElement !== to && ++tries < 20) id = setTimeout(go, 30);
    };
    id = setTimeout(go, delay);
    return () => clearTimeout(id);
  };
}
