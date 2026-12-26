import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

// Register lightweight service worker for PWA installability & offline shell
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}

declare global {
  interface Window {
    __IMRAN_MOUNTED__?: boolean;
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  try {
    createRoot(rootEl).render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>
    );
    window.__IMRAN_MOUNTED__ = true;
  } catch (err) {
    console.error('IMRAN AI mount error:', err);
    const wrap = document.createElement('div');
    wrap.style.cssText =
      'min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#09090b;color:#f4f4f5;font-family:system-ui,sans-serif;text-align:center;padding:24px;';
    const title = document.createElement('h1');
    title.textContent = 'IMRAN AI gagal dimulakan';
    title.style.cssText = 'font-size:20px;margin:0 0 8px;';
    const desc = document.createElement('p');
    desc.textContent = err instanceof Error ? err.message : 'Berlaku ralat semasa membuka aplikasi.';
    desc.style.cssText = 'font-size:13px;color:#a1a1aa;max-width:340px;margin:0 0 18px;';
    const btn = document.createElement('button');
    btn.textContent = 'Muat Semula Aplikasi';
    btn.style.cssText =
      'background:#7c3aed;color:#fff;border:0;border-radius:10px;padding:10px 20px;font-size:13px;font-weight:600;cursor:pointer;';
    btn.onclick = () => window.location.reload();
    wrap.appendChild(title);
    wrap.appendChild(desc);
    wrap.appendChild(btn);
    rootEl.replaceChildren(wrap);
  }
}

