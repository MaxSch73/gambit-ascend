// Darstellung (Automatisch, Hell, Dunkel) vor dem ersten Zeichnen festlegen, darum eine eigene Datei im <head> jeder Seite:
// ein Inline-Skript verböte die Content-Security-Policy. Setzt <html data-scheme>, die Farben dazu stehen in src/app.css.
(() => {
  const device = matchMedia('(prefers-color-scheme: dark)');
  let choice = 'auto';
  try { choice = localStorage.getItem('s27:scheme') || 'auto'; } catch { /* privates Fenster: dem Gerät folgen */ }
  const apply = () => {
    const scheme = choice === 'light' || choice === 'dark' ? choice : device.matches ? 'dark' : 'light';
    document.documentElement.dataset.scheme = scheme;
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', scheme); // Canvas-Farbe vor dem Laden der Stile
    // Browserleiste in --table, das auch das Brett-Theme tönt; vor dem Laden der Stile gelten die Grundwerte
    const table = getComputedStyle(document.documentElement).getPropertyValue('--table').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', table || (scheme === 'dark' ? '#0f1930' : '#dde6e4'));
    dispatchEvent(new Event('ga:scheme'));
  };
  addEventListener('ga:scheme-choice', (e) => { choice = e.detail; apply(); });
  device.addEventListener('change', apply);
  apply();
})();
