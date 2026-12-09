// Anonymous step tracking with Vercel Web Analytics.
// Each step is sent as a page view on a made-up path (e.g. /funnel/signup-submitted),
// so it shows up in the Pages list in Vercel without any personal data.
import { pageview } from '@vercel/analytics';

const slug = s => String(s || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'unknown';

function send(path) {
  try { pageview({ route: path, path }); } catch { /* analytics must never break the app */ }
}

// A page inside the app, e.g. "Transactions" -> /app/transactions. Repeats are skipped.
let lastPage = '';
export function trackPage(name) {
  const path = `/app/${slug(name)}`;
  if (path === lastPage) return;
  lastPage = path;
  send(path);
}

// A screen before sign-in, e.g. "signup" -> /auth/signup.
let lastAuth = '';
export function trackAuthScreen(mode) {
  const path = `/auth/${slug(mode)}`;
  if (path === lastAuth) return;
  lastAuth = path;
  send(path);
}

// A funnel step. With once=true it is counted once per browser, so each person counts one time.
export function trackStep(step, { once = false } = {}) {
  const path = `/funnel/${slug(step)}`;
  if (once) {
    try { const k = `pocket.step.${path}`; if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); } catch { /* still send */ }
  }
  send(path);
}
