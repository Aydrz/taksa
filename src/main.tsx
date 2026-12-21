import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { registerSW } from 'virtual:pwa-register';
import './styles/app.css';
import App from './App';

if (Capacitor.isNativePlatform()) {
  // Capacitor serves fresh bundled assets directly from the APK on https://localhost.
  // Never keep a Workbox Service Worker active on native Android/iOS, or APK upgrades
  // can stay trapped serving stale cached JS bundles.
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    void navigator.serviceWorker
      .getRegistrations()
      .then(async (regs) => {
        await Promise.all(regs.map((r) => r.unregister()));
        if (typeof caches !== 'undefined') {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
        if (hadController && !sessionStorage.getItem('taksa_native_sw_cleaned')) {
          sessionStorage.setItem('taksa_native_sw_cleaned', '1');
          window.location.reload();
        }
      })
      .catch(() => {});
  }
} else {
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      void updateSW(true);
    },
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
