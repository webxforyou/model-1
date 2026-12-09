import { initTheme } from './theme.js';
import { initCards } from './cards.js';
import { showMessage, hideMessage, h } from './dom.js';
import { validateEmail, validatePassword, validateName } from './validate.js';
import { createThrottle, waitText, runGuarded } from './ratelimit.js';
import { VAULT_TYPES } from './catalog.js';

const $ = (id) => document.getElementById(id);
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const GENERIC = 'Something went wrong. Please try again.';
const UNAVAILABLE = 'Sign-in is temporarily unavailable. Please reload the page.';

// Optional/heavy modules are loaded dynamically so a CDN hiccup cannot break the whole page.
let authMod = null;
let vaultMod = null;
let inspectorMod = null;
let lenis = null;
let scrollTools = { refresh() {} };
let refreshTimer = 0;
let lastUserId; // undefined = not known yet
let scrollToVaultAfterSignIn = false;
let closeNav = () => {};

const loginThrottle = createThrottle({ cooldownMs: 1500, maxAttempts: 5, windowMs: 60_000, lockMs: 30_000 });
const signupThrottle = createThrottle({ cooldownMs: 3000, maxAttempts: 3, windowMs: 60_000, lockMs: 60_000 });
const magicThrottle = createThrottle({ cooldownMs: 60_000, maxAttempts: 3, windowMs: 600_000, lockMs: 120_000 });

function refreshScrollSoon() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => scrollTools.refresh(), 150);
}

function scrollToTarget(target) {
  if (lenis) lenis.scrollTo(target, { offset: -80 });
  else target.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
}

/* ---------- auth-dependent view switching ---------- */
function applyAuthState(user) {
  document.querySelectorAll('[data-auth="in"]').forEach((n) => { n.hidden = !user; });
  document.querySelectorAll('[data-auth="out"]').forEach((n) => { n.hidden = Boolean(user); });
  refreshScrollSoon();
}

/* ---------- navigation ---------- */
function setupNav() {
  const btn = $('nav-toggle');
  const menu = $('nav-menu');
  closeNav = () => {
    menu.classList.remove('open');
    btn.setAttribute('aria-expanded', 'false');
  };
  btn.addEventListener('click', () => {
    const open = menu.classList.toggle('open');
    btn.setAttribute('aria-expanded', String(open));
  });
  menu.addEventListener('click', (e) => {
    if (e.target.closest('a, button')) closeNav();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu.classList.contains('open')) {
      closeNav();
      btn.focus();
    }
  });
  $('nav-signout').addEventListener('click', async () => {
    if (authMod) await authMod.signOut();
  });
}

function setupAnchors() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const href = a.getAttribute('href');
    if (href === '#') {
      e.preventDefault();
      if (lenis) lenis.scrollTo(0);
      else window.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' });
      return;
    }
    let target = null;
    try {
      target = document.querySelector(href);
    } catch {
      return;
    }
    if (!target || target.closest('[hidden]')) return;
    e.preventDefault();
    scrollToTarget(target);
    try { history.replaceState(null, '', href); } catch { /* ignore */ }
    if (target.id === 'auth') target.querySelector('input:not([hidden])')?.focus({ preventScroll: true });
  });
}

/* ---------- auth forms ---------- */
function setupAuthForms() {
  const msg = $('auth-msg');
  const tabs = [
    { tab: $('tab-login'), panel: $('form-login') },
    { tab: $('tab-signup'), panel: $('form-signup') },
    { tab: $('tab-magic'), panel: $('form-magic') },
  ];

  function select(index) {
    tabs.forEach(({ tab, panel }, i) => {
      const active = i === index;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      panel.hidden = !active;
    });
    hideMessage(msg);
  }
  tabs.forEach(({ tab }, i) => {
    tab.addEventListener('click', () => select(i));
    tab.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const next = (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      select(next);
      tabs[next].tab.focus();
    });
  });

  function bind(form, throttle, parse, run) {
    const submit = form.querySelector('button[type="submit"]');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      hideMessage(msg);
      if (!authMod) {
        showMessage(msg, UNAVAILABLE);
        return;
      }
      const parsed = parse(new FormData(form));
      if (parsed.error) {
        showMessage(msg, parsed.error);
        return;
      }
      await runGuarded(submit, throttle, (ms) => showMessage(msg, waitText(ms)), async () => {
        try {
          await run(parsed.values, form);
        } catch {
          showMessage(msg, GENERIC);
        }
      });
    });
  }

  bind(
    $('form-login'),
    loginThrottle,
    (fd) => {
      const email = validateEmail(fd.get('email'));
      if (!email.ok) return { error: email.error };
      const password = validatePassword(fd.get('password'), 'signin');
      if (!password.ok) return { error: password.error };
      return { values: { email: email.value, password: password.value } };
    },
    async (values, form) => {
      scrollToVaultAfterSignIn = true;
      const { error } = await authMod.signIn(values);
      if (error) {
        scrollToVaultAfterSignIn = false;
        showMessage(msg, authMod.friendlyAuthError(error, 'signin'));
        form.elements.password.value = '';
      } else {
        form.reset();
      }
    }
  );

  bind(
    $('form-signup'),
    signupThrottle,
    (fd) => {
      const name = validateName(fd.get('full_name'));
      if (!name.ok) return { error: name.error };
      const email = validateEmail(fd.get('email'));
      if (!email.ok) return { error: email.error };
      const password = validatePassword(fd.get('password'), 'signup');
      if (!password.ok) return { error: password.error };
      return { values: { fullName: name.value, email: email.value, password: password.value } };
    },
    async (values, form) => {
      const { error } = await authMod.signUp(values);
      // "already registered" is reported like success so the form cannot be used to probe for accounts.
      if (error && error.code !== 'user_already_exists') {
        showMessage(msg, authMod.friendlyAuthError(error, 'signup'));
        form.elements.password.value = '';
        return;
      }
      form.reset();
      showMessage(msg, 'If this email can be registered, a confirmation link is on its way. Check your inbox (and spam).', 'success');
    }
  );

  bind(
    $('form-magic'),
    magicThrottle,
    (fd) => {
      const email = validateEmail(fd.get('email'));
      return email.ok ? { values: { email: email.value } } : { error: email.error };
    },
    async (values, form) => {
      const { error } = await authMod.signInMagicLink(values);
      if (error) {
        showMessage(msg, authMod.friendlyAuthError(error, 'magic'));
        return;
      }
      form.reset();
      showMessage(msg, 'If that address can receive a link, we have sent one. Open it in this same browser.', 'success');
    }
  );

  if (!authMod) {
    showMessage(msg, UNAVAILABLE);
    $('auth').querySelectorAll('button[type="submit"]').forEach((b) => { b.disabled = true; });
  }
}

/* ---------- vault UI ---------- */
function setupVaultUI() {
  const addBtn = $('add-vault-item');
  const form = $('vault-form');
  const submit = form.querySelector('button[type="submit"]');
  VAULT_TYPES.forEach((t) => $('vault-type').append(h('option', { value: t, text: t })));

  const toggle = (show) => {
    form.hidden = !show;
    addBtn.setAttribute('aria-expanded', String(show));
    if (show) $('vault-title').focus();
  };
  addBtn.addEventListener('click', () => {
    if (!authMod?.getUser()) {
      vaultMod?.setVaultMessage('Please sign in to add items.');
      return;
    }
    toggle(form.hidden);
  });
  $('vault-cancel').addEventListener('click', () => {
    form.reset();
    toggle(false);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!vaultMod) return;
    const fd = new FormData(form);
    submit.disabled = true;
    try {
      const res = await vaultMod.addVaultItem({
        title: fd.get('title'),
        description: fd.get('description'),
        type: fd.get('type'),
      });
      if (res.ok) {
        form.reset();
        toggle(false);
        vaultMod.setVaultMessage('Item added.', 'success');
      } else {
        vaultMod.setVaultMessage(res.error);
      }
    } catch {
      vaultMod.setVaultMessage(GENERIC);
    } finally {
      submit.disabled = false;
    }
  });
}

/* ---------- visual layers (optional, never block the app) ---------- */
async function initVisuals() {
  let standalone = null;
  try {
    const mod = await import('./lenis.js');
    standalone = mod.startStandaloneLoop;
    lenis = mod.initLenis();
  } catch {
    lenis = null;
  }

  let gsapOk = false;
  try {
    const g = await import('./gsap.js');
    scrollTools = g.initGSAP(lenis);
    gsapOk = true;
  } catch {
    /* animations unavailable; page stays fully visible */
  }
  if (lenis && !gsapOk && standalone) standalone(lenis);

  try {
    const { initThreeHero } = await import('./three-hero.js');
    await initThreeHero('hero-canvas');
  } catch {
    /* 3D hero unavailable; the gradient background remains */
  }
  window.addEventListener('load', () => scrollTools.refresh(), { once: true });
}

/* ---------- boot ---------- */
async function main() {
  initTheme();
  $('year').textContent = String(new Date().getFullYear());
  setupNav();
  setupAnchors();

  try {
    [authMod, vaultMod, inspectorMod] = await Promise.all([
      import('./auth.js'),
      import('./vault.js'),
      import('./session-inspector.js'),
    ]);
  } catch {
    authMod = null;
    vaultMod = null;
    inspectorMod = null;
  }

  setupAuthForms();
  setupVaultUI();

  initCards({
    isSignedIn: () => Boolean(authMod?.getUser()),
    onSave: async (item) =>
      vaultMod
        ? vaultMod.addVaultItem({ title: item.title, description: item.desc, type: item.type })
        : { ok: false, error: 'The vault is temporarily unavailable.' },
    onRequestSignIn: () => {
      const target = $('auth');
      if (!target.hidden) scrollToTarget(target);
    },
    onModalOpen: () => lenis?.stop(),
    onModalClose: () => lenis?.start(),
  });

  if (authMod) {
    inspectorMod.initSessionInspector();
    authMod.initAuth((event, _session, user) => {
      applyAuthState(user);
      inspectorMod.render();

      const uid = user?.id ?? null;
      if (uid !== lastUserId) {
        lastUserId = uid;
        // Never call supabase from inside the auth callback synchronously (deadlock risk).
        setTimeout(() => (uid ? vaultMod.fetchVaultItems() : vaultMod.clearVault()), 0);
      }
      if (event === 'SIGNED_IN' && scrollToVaultAfterSignIn) {
        scrollToVaultAfterSignIn = false;
        requestAnimationFrame(() => {
          const t = $('vault');
          if (!t.hidden) scrollToTarget(t);
        });
      }
    });
  } else {
    applyAuthState(null);
  }

  initVisuals().catch(() => {});
}

main();
