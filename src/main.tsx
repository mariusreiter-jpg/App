import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Service Worker für 100 % Offline-PWA registrieren (nicht in der lokalen Android-APK-WebView)
if (
  typeof window !== 'undefined' &&
  window.location.hostname !== 'appassets.androidplatform.net'
) {
  registerSW({ immediate: true });
}

createRoot(document.getElementById('root')!).render(<App />);
