// Tastatur für alle Radiogruppen, Tablisten und Auswahllisten der App (WAI-ARIA APG): ein Tab-Stopp je Gruppe (der gewählte Eintrag),
// Pfeiltasten, Pos1 und Ende wählen den nächsten Eintrag. Einmal in App.svelte installiert, gilt für jede Gruppe mit
// `role="radiogroup"`, `role="tablist"` bzw. `role="listbox"` und Einträgen `role="radio"`, `role="tab"` bzw. `role="option"`, ohne Zutun der Bildschirme.

const GROUP = '[role="radiogroup"], [role="tablist"], [role="listbox"]';
const ITEM = '[role="radio"], [role="tab"], [role="option"]';

/** Ziel-Index für eine Taste, `null` für Tasten, die die Gruppe nicht betreffen. Am Ende geht es vorne weiter. */
export function rovingIndex(key: string, i: number, n: number): number | null {
  if (n <= 0) return null;
  switch (key) {
    case 'ArrowRight': case 'ArrowDown': return (i + 1) % n;
    case 'ArrowLeft': case 'ArrowUp': return (i - 1 + n) % n;
    case 'Home': return 0;
    case 'End': return n - 1;
    default: return null;
  }
}

const enabled = (el: HTMLElement) => !(el as HTMLButtonElement).disabled && el.getAttribute('aria-disabled') !== 'true';
const isOn = (el: HTMLElement) => el.getAttribute('aria-checked') === 'true' || el.getAttribute('aria-selected') === 'true';
/** Einträge genau dieser Gruppe (verschachtelte Gruppen ausgenommen). */
const items = (g: Element) => [...g.querySelectorAll<HTMLElement>(ITEM)].filter((el) => el.closest(GROUP) === g);

/** Nur der gewählte (sonst der erste bedienbare) Eintrag jeder Gruppe ist per Tab erreichbar. */
export function syncTabStops(root: ParentNode) {
  for (const g of root.querySelectorAll(GROUP)) {
    const all = items(g);
    const usable = all.filter(enabled);
    const stop = usable.find(isOn) ?? usable[0];
    for (const el of all) el.tabIndex = el === stop ? 0 : -1;
  }
}

function onKey(e: KeyboardEvent) {
  if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
  const t = e.target as HTMLElement | null;
  const g = t?.closest?.(GROUP);
  if (!t || !g) return;
  const its = items(g).filter(enabled);
  const i = its.indexOf(t);
  const j = i < 0 ? null : rovingIndex(e.key, i, its.length);
  if (j === null) return;
  e.preventDefault();
  e.stopPropagation(); // Pfeiltasten der Partie (Zugliste) nicht mitbewegen
  its[j].focus();
  its[j].click(); // Auswahl folgt dem Fokus, wie bei nativen Radios
}

/** Installiert Tastatur und Tab-Stopps für das ganze Dokument; Rückgabe räumt auf. */
export function installRoving(doc: Document = document) {
  let raf = 0;
  const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; syncTabStops(doc); }); };
  const mo = new MutationObserver(schedule);
  mo.observe(doc.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-checked', 'aria-selected', 'disabled'] });
  doc.addEventListener('keydown', onKey);
  schedule();
  return () => { mo.disconnect(); doc.removeEventListener('keydown', onKey); cancelAnimationFrame(raf); };
}
