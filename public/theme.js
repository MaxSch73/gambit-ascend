// Darstellung (Automatisch, Hell, Dunkel) vor dem ersten Zeichnen festlegen, darum eine eigene Datei im <head> jeder Seite:
// ein Inline-Skript verböte die Content-Security-Policy. Setzt <html data-scheme>, die Farben dazu stehen in src/app.css.
(() => {
  const device = matchMedia('(prefers-color-scheme: dark)');
  let choice = 'auto';
  try { choice = localStorage.getItem('s27:scheme') || 'auto'; } catch { /* privates Fenster: dem Gerät folgen */ }
  const apply = () => {
    const scheme = choice === 'light' || choice === 'dark' ? choice : device.matches ? 'dark' : 'light';
    document.documentElement.dataset.scheme = scheme;
    // Canvas-Farbe vor dem Laden der Stile und Browserleiste (Werte wie --table; in der App tönt sie das Brett-Theme)
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', scheme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', scheme === 'dark' ? '#0f1930' : '#dde6e4');
    dispatchEvent(new Event('ga:scheme'));
  };
  addEventListener('ga:scheme-choice', (e) => { choice = e.detail; apply(); });
  device.addEventListener('change', apply);
  apply();
})();
