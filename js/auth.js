import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { SUPABASE_URL, SUPABASE_ANON_KEY, AUTH_CALLBACK_URL } from './config.js';

// PKCE: e-mail links carry a one-time ?code= (not tokens in the URL hash).
// detectSessionInUrl is off: auth-callback.html performs the exchange explicitly, exactly once.
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    flowType: 'pkce',
    detectSessionInUrl: false,
    persistSession: true,
    autoRefreshToken: true,
    storageKey: 'webxforyou-auth',
  },
});

// Module-local state exposed through getters (never import mutable bindings by value).
let currentSession = null;
export const getSession = () => currentSession;
export const getUser = () => currentSession?.user ?? null;

export function initAuth(onChange) {
  const { data } = supabase.auth.onAuthStateChange((event, sess) => {
    currentSession = sess;
    onChange?.(event, sess, sess?.user ?? null);
  });
  return data.subscription;
}

export async function signIn({ email, password }) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return { error };
}

export async function signUp({ email, password, fullName }) {
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName }, emailRedirectTo: AUTH_CALLBACK_URL },
  });
  return { error };
}

export async function signInMagicLink({ email }) {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: AUTH_CALLBACK_URL },
  });
  return { error };
}

export async function signOut() {
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  return { error };
}

export async function refreshSession() {
  const { error } = await supabase.auth.refreshSession();
  return { error };
}

export async function exchangeCode(code) {
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  return { error };
}

// Maps backend errors to safe, non-enumerating messages. Raw error text is never shown.
export function friendlyAuthError(error, context = 'generic') {
  if (!error) return '';
  const code = String(error.code || '');
  if (error.status === 429 || /rate_limit/.test(code)) {
    return 'Too many requests. Please wait a few minutes and try again.';
  }
  if (code === 'email_not_confirmed') return 'Please confirm your email address first (check your inbox).';
  if (code === 'weak_password') return 'That password is too weak. Use a longer, less common password.';
  if (context === 'signin') return 'Invalid email or password.';
  if (code === 'signup_disabled') return 'Sign-ups are currently disabled.';
  return 'Something went wrong. Please try again.';
}
