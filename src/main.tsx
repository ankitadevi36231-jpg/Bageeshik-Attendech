import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

async function warmAppShellCache() {
  if (!('caches' in window) || navigator.onLine === false) return;
  try {
    const cache = await caches.open('bagishik-app-shell-v1');
    const origin = window.location.origin;
    const urls = new Set<string>([
      '/',
      '/index.html',
      '/manifest.webmanifest',
      '/pwa-192x192.png',
      '/pwa-512x512.png',
      '/apple-touch-icon.png',
      '/icon.svg',
      '/assets/aistudio/image_dfa97cdf.png',
    ]);

    if (import.meta.env.DEV) {
      urls.add('/@vite/client');
      urls.add('/@react-refresh');
      urls.add('/src/main.tsx');
    }

    if (typeof performance !== 'undefined') {
      const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
      for (const entry of entries) {
        if (!entry.name.startsWith(origin)) continue;
        const parsed = new URL(entry.name);
        if (
          parsed.pathname.startsWith('/api/') ||
          parsed.pathname.startsWith('/dev-sw.js') ||
          parsed.pathname.startsWith('/sw.js') ||
          parsed.pathname.startsWith('/workbox-')
        ) {
          continue;
        }
        urls.add(`${parsed.pathname}${parsed.search}`);
      }
    }

    await Promise.allSettled(
      Array.from(urls).map(async (u) => {
        const existing = await cache.match(u, {ignoreVary: true});
        if (existing) return;
        const resp = await fetch(u, {credentials: 'same-origin'});
        if (resp.ok) {
          await cache.put(u, resp.clone());
        }
      })
    );
  } catch {
    // Ignore background warm-cache failures cleanly
  }
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onRegisteredSW() {
      navigator.serviceWorker.ready.then(() => {
        warmAppShellCache();
      });
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
