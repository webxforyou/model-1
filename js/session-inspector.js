import { getSession, getUser, refreshSession, signOut } from './auth.js';
import { h } from './dom.js';
import { createThrottle, waitText, runGuarded } from './ratelimit.js';

const refreshThrottle = createThrottle({ cooldownMs: 5000, maxAttempts: 5, windowMs: 60_000, lockMs: 30_000 });
let note = '';

const $ = (id) => document.getElementById(id);

function decodeJWT(token) {
  if (!token) return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

// Never show usable token material: only length and the last 4 characters.
function maskToken(token) {
  return token ? `••••••••${token.slice(-4)} (${token.length} chars)` : '—';
}

const row = (label, value) => h('p', {}, h('strong', { text: `${label}: ` }), value);

export function render() {
  const badge = $('status-badge');
  const body = $('inspector-body');
  const session = getSession();
  const user = getUser();
  if (!body || !badge) return;

  if (!session) {
    badge.textContent = 'No session';
    badge.className = 'status-badge signed-out';
    body.replaceChildren(h('p', { class: 'muted', text: 'Not signed in.' }));
    return;
  }

  const expired = Boolean(session.expires_at) && Date.now() >= session.expires_at * 1000;
  badge.textContent = expired ? 'Session expired' : 'Signed in';
  badge.className = `status-badge${expired ? ' signed-out' : ''}`;

  const payload = decodeJWT(session.access_token);
  const expires = session.expires_at ? new Date(session.expires_at * 1000).toLocaleString() : '—';

  body.replaceChildren(
    row('User', user?.email || 'unknown'),
    row('User ID', user?.id || '—'),
    row('Expires at', `${expires}${expired ? ' (expired)' : ''}`),
    row('Access token (JWT)', maskToken(session.access_token)),
    h(
      'details',
      {},
      h('summary', { text: 'Decoded access token payload' }),
      h('pre', { text: payload ? JSON.stringify(payload, null, 2) : 'Unable to decode.' })
    ),
    row('Refresh token', maskToken(session.refresh_token)),
    note ? h('p', { class: 'muted', role: 'status', text: note }) : null
  );
}

export function initSessionInspector() {
  const refreshBtn = $('btn-refresh-session');
  const signOutBtn = $('btn-sign-out');

  refreshBtn?.addEventListener('click', () => {
    runGuarded(
      refreshBtn,
      refreshThrottle,
      (ms) => {
        note = waitText(ms);
        render();
      },
      async () => {
        note = '';
        try {
          const { error } = await refreshSession();
          if (error) note = 'Refresh failed. Please sign in again.';
        } catch {
          note = 'Refresh failed. Please try again.';
        }
        render();
      }
    );
  });

  signOutBtn?.addEventListener('click', async () => {
    signOutBtn.disabled = true;
    try {
      await signOut();
    } finally {
      signOutBtn.disabled = false;
    }
  });

  render();
}
