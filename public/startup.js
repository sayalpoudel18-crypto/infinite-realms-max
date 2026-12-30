// Small independent entry point: no store access and no automatic retry loop.
// The static status is present even if this script itself cannot download.
const panel = document.getElementById('startup');
const status = document.getElementById('startup-status');
const retry = document.getElementById('startup-retry');
const app = document.getElementById('app');
const controls = ['theme-toggle', 'worlds'].map(id => document.getElementById(id));
retry.hidden = false;
retry.addEventListener('click', () => {
  retry.disabled = true;
  location.reload(); // Preserves guest query, share fragment and current storage.
});
const delayed = setTimeout(() => {
  status.textContent = 'Still loading. You can wait or reload the game.';
}, 8000);
try {
  await import('./game.js');
  panel.hidden = true;
  app.setAttribute('aria-busy', 'false');
  for (const control of controls) control.disabled = false;
} catch {
  // A partially evaluated module is not safe to interact with. A manual
  // reload retries the complete document/module graph, not a story action.
  app.hidden = true;
  app.setAttribute('aria-busy', 'false');
  status.textContent = 'The game could not load. Check your connection, then reload.';
  document.getElementById('st').textContent = '● Game not loaded';
} finally {
  clearTimeout(delayed);
}
