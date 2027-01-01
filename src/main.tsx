import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import {clearStaleAppCachesOnce} from './lib/benchamaCache.ts';
import './index.css';

// Clear stale legacy caches and browser CacheStorage once per version without touching auth sessions
clearStaleAppCachesOnce();

// Prevent pinch-to-zoom and double-tap zoom so the web app behaves like a native mobile app
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  document.addEventListener(
    'gesturestart',
    (e) => {
      e.preventDefault();
    },
    {passive: false}
  );
  document.addEventListener(
    'gesturechange',
    (e) => {
      e.preventDefault();
    },
    {passive: false}
  );
  document.addEventListener(
    'gestureend',
    (e) => {
      e.preventDefault();
    },
    {passive: false}
  );
  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    },
    {passive: false}
  );
  let lastTouchEnd = 0;
  document.addEventListener(
    'touchend',
    (e) => {
      const now = Date.now();
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (!isEditable && now - lastTouchEnd <= 300 && e.touches.length === 0) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    },
    {passive: false}
  );
  window.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    },
    {passive: false}
  );
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
