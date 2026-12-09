// Client-side validation / normalisation. This improves UX and blocks malformed input early;
// the database CHECK constraints and RLS (supabase/schema.sql) are the real enforcement.
import { VAULT_TYPES } from './catalog.js';

// control chars, zero-width and bidi-override characters
// eslint-disable-next-line no-control-regex
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩﻿]/g;
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;
const NAME_RE = /^[\p{L}\p{M}0-9 .'’-]+$/u;

export function cleanText(value) {
  return String(value ?? '')
    .normalize('NFC')
    .replace(INVISIBLE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ok = (value) => ({ ok: true, value });
const fail = (error) => ({ ok: false, error });
const byteLength = (s) => new TextEncoder().encode(s).length;

export function validateEmail(raw) {
  const value = cleanText(raw).toLowerCase();
  if (!value) return fail('Please enter your email address.');
  if (value.length > 254 || !EMAIL_RE.test(value)) return fail('Please enter a valid email address.');
  return ok(value);
}

// Passwords are never trimmed or altered. Supabase hashes them server-side (bcrypt);
// bcrypt only uses the first 72 bytes, hence the cap.
export function validatePassword(raw, mode = 'signin') {
  const value = typeof raw === 'string' ? raw : '';
  if (!value) return fail('Please enter your password.');
  if (mode === 'signin') {
    if (value.length > 128) return fail('Invalid email or password.');
    return ok(value);
  }
  if (value.length < 10) return fail('Use at least 10 characters for your password.');
  if (byteLength(value) > 72) return fail('Password is too long (max 72 bytes).');
  if (new Set(value).size < 4) return fail('Choose a less repetitive password.');
  return ok(value);
}

export function validateName(raw) {
  const value = cleanText(raw);
  if (!value) return fail('Please enter your full name.');
  if (value.length > 80) return fail('Name must be 80 characters or fewer.');
  if (!NAME_RE.test(value)) return fail('Name may only contain letters, numbers, spaces and . \' -');
  return ok(value);
}

export function validateVaultItem(raw) {
  const title = cleanText(raw?.title);
  const description = cleanText(raw?.description ?? raw?.desc);
  const type = cleanText(raw?.type);
  const url = cleanText(raw?.url);

  if (!title) return fail('Please give the item a title.');
  if (title.length > 80) return fail('Title must be 80 characters or fewer.');
  if (description.length > 280) return fail('Description must be 280 characters or fewer.');
  if (type && !VAULT_TYPES.includes(type)) return fail('Please choose a valid type.');
  if (url) {
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      return fail('Please enter a valid URL.');
    }
    if (!['http:', 'https:'].includes(parsed.protocol) || url.length > 2048) {
      return fail('URL must start with http:// or https://');
    }
  }
  return ok({ title, description, type, url });
}
