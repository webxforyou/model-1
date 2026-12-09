// WebXForYou configuration.
//
// Only PUBLIC client identifiers belong in this file:
//   - the Supabase project URL
//   - the Supabase publishable (or legacy "anon") key
// These are designed to be visible in a browser. Your data is protected by
// Row Level Security (see supabase/schema.sql), NOT by hiding this key.
//
// NEVER put a service_role key, a "sb_secret_..." key, a JWT secret, a database
// password or any other private credential in this repository.

export const SUPABASE_URL = 'https://iukvybfmrszrvmvpvmws.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_cf2oGmO_0k3iqOYmBJUhQA_s5SrBy9D';

// Where Supabase sends users after they click an e-mail link. Resolved relative to
// the current page so it works under the GitHub Pages sub-path (/model-1/) and locally.
export const AUTH_CALLBACK_URL = new URL('auth-callback.html', window.location.href).href;

// Fail loudly if a private key is ever pasted here by mistake.
(function assertPublicKeyOnly() {
  const key = String(SUPABASE_ANON_KEY);
  if (/^sb_secret_/i.test(key)) {
    throw new Error('SECURITY: a Supabase secret key must never be used in client code.');
  }
  const parts = key.split('.');
  if (parts.length === 3) {
    let role = '';
    try {
      role = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))).role;
    } catch {
      role = '';
    }
    if (role === 'service_role') {
      throw new Error('SECURITY: a service_role key must never be used in client code.');
    }
  }
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(SUPABASE_URL)) {
    throw new Error('SUPABASE_URL must look like https://<project-ref>.supabase.co');
  }
})();
