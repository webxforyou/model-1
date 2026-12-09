// Client-side throttling: stops accidental double-clicks and casual spamming.
// This is a UX guard only; real rate limits live in Supabase (see README / SECURITY-AUDIT.md).

export function createThrottle({ cooldownMs = 1500, maxAttempts = 6, windowMs = 60_000, lockMs = 30_000 } = {}) {
  let attempts = [];
  let last = 0;
  let lockedUntil = 0;
  return {
    tryAcquire() {
      const now = Date.now();
      if (now < lockedUntil) return { ok: false, retryInMs: lockedUntil - now };
      if (now - last < cooldownMs) return { ok: false, retryInMs: cooldownMs - (now - last) };
      attempts = attempts.filter((t) => now - t < windowMs);
      if (attempts.length >= maxAttempts) {
        lockedUntil = now + lockMs;
        attempts = [];
        return { ok: false, retryInMs: lockMs };
      }
      attempts.push(now);
      last = now;
      return { ok: true };
    },
  };
}

export function waitText(ms) {
  return `Please wait ${Math.max(1, Math.ceil(ms / 1000))}s before trying again.`;
}

// Runs `task` only if the throttle allows it; disables the button while it runs.
export async function runGuarded(button, throttle, onBlocked, task) {
  const gate = throttle.tryAcquire();
  if (!gate.ok) {
    onBlocked(gate.retryInMs);
    return undefined;
  }
  if (button) {
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
  }
  try {
    return await task();
  } finally {
    if (button) {
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  }
}
