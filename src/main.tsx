/** @file Mounts the React application in the HTML root element. Code provenance requires author verification. */

import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

// [AI] Virheraja: jos jokin näkymä kaatuu renderöinnissä, näytetään virhesivu tyhjän ruudun sijaan.
createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);

/** Pyytää service workeria tallentamaan jo latautuneet fontit, jotta ne toimivat offline heti ensimmäisen käynnin jälkeen. */
async function cacheLoadedFonts() {
  const registration = await navigator.serviceWorker.ready;
  await document.fonts.ready;
  const urls = performance
    .getEntriesByType('resource')
    .map((entry) => entry.name)
    .filter((name) => /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(name));
  registration.active?.postMessage({ type: 'cache-fonts', urls });
}

// Service worker vain julkaistussa versiossa: kehityspalvelimella välimuisti näyttäisi vanhaa koodia.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((error) => console.warn('Service worker:', error));
    cacheLoadedFonts().catch((error) => console.warn('Font cache:', error));
  });
}

// Valokeila: kortin (.bg-panel) taustalle piirtyy kursoria seuraava pehmeä valo.
// Sijainti välitetään CSS-muuttujina --mx/--my (ks. index.css). Päivitys kerran ruudunpäivityksessä.
let frame = 0;
document.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    const panel = (e.target as Element | null)?.closest?.('.bg-panel') as HTMLElement | null;
    if (!panel) return;
    const rect = panel.getBoundingClientRect();
    panel.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    panel.style.setProperty('--my', `${e.clientY - rect.top}px`);
  });
}, { passive: true });
