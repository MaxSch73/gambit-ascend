<script lang="ts">
  // Registriert den Service Worker (nur im Build) und meldet eine wartende neue Version.
  // Umgeschaltet wird erst auf Klick, damit keine laufende Partie mitten im Zug neu lädt.
  import { t } from './i18n';
  import { prefs } from './prefs.svelte';

  let waiting = $state<ServiceWorker | null>(null);
  const sw = 'serviceWorker' in navigator ? navigator.serviceWorker : null;

  if (import.meta.env.PROD && sw) {
    sw.register('./sw.js')
      .then((reg) => {
        // controller gesetzt = es lief schon eine Version, also ist das ein Update und kein Erstbesuch
        const track = (w: ServiceWorker | null) =>
          w?.addEventListener('statechange', () => {
            if (w.state === 'installed' && sw.controller) waiting = w;
          });
        if (reg.waiting && sw.controller) waiting = reg.waiting;
        track(reg.installing); // Update kann schon vor diesem Listener begonnen haben
        reg.addEventListener('updatefound', () => track(reg.installing));
        setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
      })
      .catch(() => {});
  }

  function reload() {
    sw?.addEventListener('controllerchange', () => location.reload());
    waiting?.postMessage('skip');
  }
</script>

{#if waiting}
  <div class="update" role="status">
    <span>{t(prefs.lang).updateReady}</span>
    <button type="button" onclick={reload}>{t(prefs.lang).updateReload}</button>
  </div>
{/if}

<style>
  .update {
    position: fixed;
    left: 50%;
    bottom: max(16px, env(safe-area-inset-bottom));
    transform: translateX(-50%);
    z-index: 1000;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 8px 8px 16px;
    background: var(--panel-2);
    border: 1px solid var(--line);
    border-radius: var(--r-m);
    color: var(--ink);
    font-size: 14px;
    box-shadow: 0 6px 24px rgb(0 0 0 / 0.35);
    white-space: nowrap;
  }
  button {
    padding: 6px 12px;
    border: 0;
    border-radius: var(--r-s);
    background: var(--ink);
    color: var(--ink-dark);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
</style>
