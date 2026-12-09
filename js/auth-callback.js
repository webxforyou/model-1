import { exchangeCode } from './auth.js';

const status = document.getElementById('auth-status');
const back = document.getElementById('back-link');

function fail(text) {
  status.textContent = text;
  status.classList.add('is-error');
  back.hidden = false;
}

async function handleCallback() {
  // PKCE flow: Supabase redirects here with ?code=... (errors may arrive in the query or the hash).
  const query = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const code = query.get('code');
  const hasError = query.has('error') || hash.has('error') || query.has('error_code') || hash.has('error_code');

  // Remove code / tokens from the address bar and history immediately.
  try {
    window.history.replaceState(null, '', window.location.pathname);
  } catch {
    /* ignore */
  }

  if (hasError) {
    fail('This link is invalid or has expired. Please request a new one.');
    return;
  }
  if (!code || code.length > 2048) {
    window.location.replace('./'); // nothing to exchange: go to the app
    return;
  }

  let result;
  try {
    result = await exchangeCode(code);
  } catch {
    result = { error: true };
  }
  if (result.error) {
    fail('We could not complete your sign-in. Open the link in the same browser where you requested it, or request a new link.');
    return;
  }
  window.location.replace('./'); // relative to /model-1/auth-callback.html => /model-1/
}

handleCallback();
