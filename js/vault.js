import { supabase, getUser } from './auth.js';
import { iconFor } from './catalog.js';
import { validateVaultItem } from './validate.js';
import { createThrottle, waitText } from './ratelimit.js';
import { h, showMessage, hideMessage } from './dom.js';

const COLUMNS = 'id,title,description,type,created_at'; // least privilege: never select('*')
const MAX_ITEMS = 100;

let items = [];
const addThrottle = createThrottle({ cooldownMs: 1500, maxAttempts: 10, windowMs: 60_000, lockMs: 30_000 });
const removeThrottle = createThrottle({ cooldownMs: 400, maxAttempts: 20, windowMs: 60_000, lockMs: 20_000 });

const $ = (id) => document.getElementById(id);

export function setVaultMessage(text, type = 'error') {
  const el = $('vault-msg');
  if (!text) hideMessage(el);
  else showMessage(el, text, type);
}

function setLoading(on) {
  const el = $('vault-loading');
  if (el) el.hidden = !on;
}

export function clearVault() {
  items = [];
  setLoading(false);
  setVaultMessage('');
  $('vault-grid')?.replaceChildren();
  const empty = $('vault-empty');
  if (empty) empty.hidden = true;
}

export async function fetchVaultItems() {
  const user = getUser();
  if (!user) {
    clearVault();
    return { ok: true };
  }
  setLoading(true);
  const { data, error } = await supabase
    .from('vault_items')
    .select(COLUMNS)
    .eq('user_id', user.id) // RLS already enforces this; the filter is defence in depth
    .order('created_at', { ascending: false })
    .limit(MAX_ITEMS);
  setLoading(false);
  if (getUser()?.id !== user.id) return { ok: false }; // signed out / switched user mid-request
  if (error) {
    setVaultMessage('Could not load your vault. Please try again.');
    return { ok: false };
  }
  items = data ?? [];
  setVaultMessage('');
  renderVault();
  return { ok: true };
}

function dbErrorText(error, fallback) {
  if (error?.code === '23514') return 'Your vault is full or the item was rejected.';
  if (error?.code === '42501') return 'You are not allowed to do that.';
  return fallback;
}

export async function addVaultItem(raw) {
  const user = getUser();
  if (!user) return { ok: false, error: 'Please sign in to save items to your vault.', code: 'signed-out' };

  const parsed = validateVaultItem(raw);
  if (!parsed.ok) return { ok: false, error: parsed.error };

  const gate = addThrottle.tryAcquire();
  if (!gate.ok) return { ok: false, error: waitText(gate.retryInMs) };

  if (items.length >= MAX_ITEMS) return { ok: false, error: 'Your vault is full (100 items max).' };

  const { title, description, type, url } = parsed.value;
  // user_id comes from the verified session; RLS "with check" rejects any other value.
  const { error } = await supabase
    .from('vault_items')
    .insert({ user_id: user.id, title, description, type, url });
  if (error) return { ok: false, error: dbErrorText(error, 'Could not save the item. Please try again.') };

  await fetchVaultItems();
  return { ok: true };
}

export async function removeVaultItem(id) {
  const user = getUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  if (!Number.isSafeInteger(id)) return { ok: false, error: 'Invalid item.' };

  const gate = removeThrottle.tryAcquire();
  if (!gate.ok) return { ok: false, error: waitText(gate.retryInMs) };

  const { error } = await supabase.from('vault_items').delete().eq('id', id).eq('user_id', user.id);
  if (error) return { ok: false, error: dbErrorText(error, 'Could not remove the item. Please try again.') };

  await fetchVaultItems();
  return { ok: true };
}

export function renderVault() {
  const grid = $('vault-grid');
  const empty = $('vault-empty');
  if (!grid) return;
  grid.replaceChildren();
  if (empty) empty.hidden = items.length > 0;

  for (const item of items) {
    const removeBtn = h('button', {
      type: 'button',
      class: 'btn-icon',
      title: 'Remove',
      'aria-label': `Remove ${item.title}`,
      text: '×',
    });
    removeBtn.addEventListener('click', async () => {
      removeBtn.disabled = true;
      const res = await removeVaultItem(item.id);
      if (!res.ok) {
        removeBtn.disabled = false;
        setVaultMessage(res.error);
      }
    });

    grid.append(
      h(
        'article',
        { class: 'vault-item' },
        h('div', { class: 'vault-item-thumb', 'aria-hidden': 'true', text: iconFor(item.type) }),
        h('div', { class: 'vault-item-info' }, h('h4', { text: item.title }), h('p', { text: item.description || '' })),
        h('div', { class: 'vault-item-actions' }, removeBtn)
      )
    );
  }
}
