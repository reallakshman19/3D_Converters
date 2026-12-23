// Guarded startup for the standalone FormatConverters app.
import { importWithRetry } from './core/load-retry.js?v=load-retry-1';

function startupMount() {
  return document.getElementById('app') || document.getElementById('app-layout') || document.getElementById('app-shell') || document.body;
}

function reportStartupError(error) {
  console.error('FormatConverters startup error', error);
  const root = startupMount();
  if (!root) return;
  document.getElementById('app-loading-overlay')?.classList.remove('is-visible'); // it would cover the message
  root.innerHTML = '<div class="tab-error"><h2>FormatConverters startup error</h2><pre>' + String(error?.message || error) + '</pre></div>';
}

async function startStandaloneApp() {
  const module = await importWithRetry(() => import('./core/app.js?v=20261214-pua1-r10-1'));
  await module.init(startupMount());
}

startStandaloneApp().catch(reportStartupError);
