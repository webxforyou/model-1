# Security & Code Audit — WebXForYou (`model-1`)

Scope: every file you supplied (3 HTML, 6 CSS, 10 JS, README). **`.gitattributes` was not in the files I received**, so I wrote a
safe replacement rather than auditing yours. Everything below is verified by a syntax check of all JS, an ID/import
cross-check, and a headless-browser smoke test (26 checks) against a stubbed Supabase. See "What was NOT tested".

## 1. Findings fixed

### Critical / High
| # | File | Problem | Fix |
|---|---|---|---|
| H1 | `index.html` | Hero `<section>`, `<div>`, `<canvas>` never closed before `#features`; closing tags + canvas + overlay + hero content sat after `</html>`. Broke layout, stacking, clicks. | Rebuilt document structure; hero fully closed before features. |
| H2 | `layout.css` | `.modal { display:flex }` overrides the UA `dialog:not([open]){display:none}` → the closed dialog is visible on the page. Global `margin:0` also removed `<dialog>` centring. | `.modal[open]{display:flex}`, `margin:auto`. |
| H3 | `layout.css` | `.hero-overlay` (z-index 1, full size) sat above the canvas and swallowed all pointer events → hero 3D could never react to the pointer. | `pointer-events:none`; hero listens on the section. |
| H4 | `main.js` | `document.querySelector('#')` (brand link `href="#"`) throws a SyntaxError on click; handlers attached once to links that were hidden/changed later. | Delegated click handler, `#` handled, hidden targets ignored. |
| H5 | `animations.css` + `gsap.js` | CSS `.reveal{opacity:0}` and `gsap.from` fought over opacity/transform; `toggleActions:'reverse'` + CSS `.visible` never added → invisible content. | CSS no longer hides anything; GSAP is the only animator, one-shot, `clearProps` afterwards. |
| H6 | `lenis.js` + `gsap.js` | Two `raf` loops driving Lenis; deprecated package `@studio-freight/lenis` with obsolete options (`smooth`, `direction`, `mouseMultiplier`). | `lenis@1.1.20`, current options, single loop on `gsap.ticker`; standalone loop only if GSAP fails to load. |
| H7 | `cards.js` | New `WebGLRenderer` + rAF loop per modal open, never cancelled/disposed (GPU/memory leak, context exhaustion). | One preview at a time; cancel rAF, dispose geometry/material/renderer, `forceContextLoss`, invalidate in-flight loads, on every close path. |
| H8 | `auth-callback.html` | Read the code from the URL **hash**; Supabase PKCE puts `?code=` in the **query**, so the exchange never ran. Redirected to `index.html` via string replace; echoed raw error text. | PKCE client; reads query + hash; scrubs URL first; fixed friendly messages; redirects to `./`. |
| H9 | `404.html` | `href="/"` → leaves the project site; relative CSS breaks on nested missing paths. | Absolute `/model-1/` URLs. |
| H10 | `vault.js`, `cards.js` | `innerHTML` with interpolated DB / data values (stored XSS if a title contains markup); `escapeHtml` was the only barrier. | All rendering via `createElement`/`textContent` (`dom.js`). Verified with an `<img onerror>` title. |
| H11 | `main.js`/`cards.js` | "Save to vault" while signed out/not ready: silent failure or unhandled rejection; modal closed before the save finished; `window.webxVaultAdd` global. | Dependency-injected `onSave`; inline status, sign-in prompt, disabled while saving, errors surfaced. Global removed. |

### Medium
| # | File | Problem | Fix |
|---|---|---|---|
| M1 | `index.html`/`main.js` | `aria-hidden` doesn't hide: auth/vault/session all rendered for everyone. | Real `hidden` attribute toggled by auth state; `[hidden]{display:none!important}`; ScrollTrigger refreshed after changes. |
| M2 | `main.js`/`session-inspector.js` | `import { user, session }` (live bindings are valid ES, but easy to misuse, and the inspector captured DOM nodes at import time). | Getters `getUser()/getSession()`; DOM looked up at init. |
| M3 | `main.js` | Fetching from Supabase inside `onAuthStateChange` (known deadlock pattern); duplicate fetch via `getSession()` + event; stale fetch after sign-out. | Deferred with `setTimeout`, one source of truth (`INITIAL_SESSION`), user-id guard on responses. |
| M4 | `auth.js` | `error.message` shown raw (user enumeration, internals); no validation; password rules `minlength=6`. | `friendlyAuthError`; sign-up always reports the same success text; 10–72 char passwords. |
| M5 | `session-inspector.js` | Showed 36 chars of both tokens; `innerHTML` for output; `e.message` in UI. | Masked tokens (last 4), DOM building, fixed error text, 5 s refresh cooldown. |
| M6 | `three-hero.js` | Unused `raycaster`; listeners never removed; incremental rotation mixed with absolute pointer lerp (pulls off-axis); lights far too dim in three ≥ r155 (PointLight intensity 2 with physical decay); runs when off-screen. | Tilt on group / spin on mesh; raycaster used for click interaction (spin-up, pulse, colour cycle); real `destroy()`; ResizeObserver; IntersectionObserver pause; context-loss handling; reduced-motion. |
| M7 | `layout.css` | Hamburger drew a single bar (missing middle `<span>`, both pseudo-elements stacked); body fade animation created a stacking context; nav order put the theme button mid-bar. | Rebuilt hamburger and header layout; removed body fade. |
| M8 | `theme.js` | OS-theme listener overrode an explicit user choice; stored value unvalidated; flash of wrong theme. | Listener respects stored choice; validated; `theme-boot.js`. |
| M9 | all JS | CDN failure (esm.sh) killed `main.js` entirely. | Three, GSAP, Lenis, and auth/vault modules loaded dynamically with fallbacks; content visible by default. |

### Low / hygiene
`config.js`: unused `CDN` and `APP` removed; unpinned `gsap`, `@supabase/supabase-js@2` pinned exactly; labels linked with `for`/`id`; `autocomplete`, `maxlength`; ARIA tabs with arrow keys; `<dialog>` closes on backdrop/Esc and restores focus; `prefers-reduced-motion` honoured; `.gitignore`, `.gitattributes`, `.nojekyll` added; favicon request noise removed.

## 2. Requirement-by-requirement status

Legend: **Code** = enforced in this repo · **Config** = you must do it in Supabase/GitHub · **Host** = impossible on GitHub Pages.

| # | Requirement | Status |
|---|---|---|
| 1 | Hide API keys | **Code:** only URL + publishable key; `config.js` throws if it sees `sb_secret_` or a `service_role` JWT. Honest note: a publishable/anon key is *meant* to be public — it cannot be "hidden" in a static site. RLS is the protection. |
| 2 | Env vars | **Code/Docs:** none needed or possible client-side; `.env*` git-ignored; see README. |
| 3 | Admin routes | **Code:** none exist (no roles, flags, hidden endpoints). If you add one, enforce it in RLS / Edge Functions, never in JS. |
| 4 | Authentication | **Code:** PKCE, explicit one-shot code exchange, loading/disabled states, safe errors, session restore via `INITIAL_SESSION`, sign-out clears UI + vault. **Config:** require e-mail confirmation, set min password length, enable leaked-password protection (Pro plan feature), consider CAPTCHA. |
| 5 | Access control | **Code+DB:** `user_id` from verified session (never user input); owner filter on reads/deletes; **DB:** RLS select/insert/delete `to authenticated`, `anon` revoked, no UPDATE. Run `schema.sql`. |
| 6 | Sanitise forms | **Code:** trim, NFC, strip control/bidi chars, length/format/allow-list checks (`validate.js`). **DB:** CHECK constraints mirror them. |
| 7 | XSS | **Code:** no `innerHTML`/`eval`/inline handlers/inline styles anywhere (grep-verified); strict CSP meta. JWT payload shown via `textContent`. |
| 8 | Rate limiting | **Code:** per-action cooldown + burst lock + disabled buttons (UX only — trivially bypassed). **Config:** see §4. |
| 9 | API endpoints | **Code:** explicit columns, `.limit()`, error objects checked, no tokens/stack traces logged or shown. |
| 10 | CORS | See §5. Nothing to configure for your setup. |
| 11 | Security headers | **Code:** CSP + referrer via `<meta>`. **Host:** see §3. |
| 12 | Debug mode | **Code:** zero `console.*`, no flags, no backdoors (grep-verified). |
| 13 | Dependencies | **Code:** versions pinned in one place per library; dead code removed. Verify latest versions yourself (I could not reach the npm registry from my sandbox). |
| 14 | Exposed files | **Code:** `.gitignore`/`.gitattributes` added, no backups/debug files/`node_modules`. |
| 15 | DB & passwords | **Code:** no password handling beyond passing it to Supabase over HTTPS; never logged/stored; cleared after failed attempts. Hashing is Supabase's (GoTrue, bcrypt). RLS on; parameterised via the client library. |
| 16 | Git history | §6. |
| 17 | Audit | This document. |
| 18 | No mistakes | Syntax + import/ID checks and the smoke test pass; see limits below. |

### Residual risks (be aware)
1. **Session in `localStorage`** (Supabase's browser default). Any XSS could steal it; the strict CSP and no-`innerHTML` rule are the mitigation. This is inherent to static sites.
2. **Third-party CDN (`esm.sh`) is in your trust base.** Version pinning limits drift, but not a CDN compromise. Vendoring the files into the repo removes this.
3. **`<meta>` CSP is weaker than a header** (no `frame-ancestors`, `report-uri`, `sandbox`), so clickjacking can't be blocked on Pages.
4. Client throttling is cosmetic; only Supabase-side limits are real.

## 3. Security headers on GitHub Pages
GitHub Pages cannot set custom response headers. What works from `<meta>` (done): `Content-Security-Policy` (except `frame-ancestors`, `report-*`, `sandbox`), `referrer`.
What does **not** work in `<meta>`: `X-Frame-Options`, `frame-ancestors`, `X-Content-Type-Options`, `Permissions-Policy`, `Strict-Transport-Security`. GitHub Pages already enforces HTTPS (tick *Enforce HTTPS*) and sends `X-Content-Type-Options: nosniff` for its own responses.
To get the full set, put a free proxy in front (e.g. Cloudflare with a custom domain → Transform Rules / Response Header Rules), or move to Cloudflare Pages / Netlify (`_headers` file):
```
/*
  Content-Security-Policy: default-src 'none'; script-src 'self' https://esm.sh; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://iukvybfmrszrvmvpvmws.supabase.co; base-uri 'self'; form-action 'self'; object-src 'none'; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains
```
(`X-Frame-Options: DENY` is the legacy twin of `frame-ancestors 'none'`.)

## 4. Rate limiting / abuse protection (Supabase side — do this)
Dashboard → **Authentication → Rate Limits**: review limits for sign-ups/sign-ins (per IP), OTP/magic links (per hour), e-mail sends, and token refresh; lower them to what a small portal needs. Defaults and editable ranges change over time and by plan — check the page and Supabase's "Rate limits" docs rather than trusting numbers from me.
**Authentication → Attack Protection:** enable **CAPTCHA** (Cloudflare Turnstile is free). Then pass the widget token as `options.captchaToken` in `signInWithPassword`, `signUp`, `signInWithOtp` (this needs a small script/CSP addition for the Turnstile domain; ask me if you want it wired in).
**Authentication → Providers → Email:** enable *Confirm email*, set a minimum password length ≥ 10 and character requirements, and set a minimum interval between OTP e-mails. Configure custom SMTP (the built-in sender is heavily limited and meant for testing).
Edge/API layer: if you add an Edge Function, rate-limit per user id / IP inside it (or via Cloudflare rules) and validate input again server-side.

## 5. CORS
Browsers send a cross-origin request from `https://webxforyou.github.io` to `https://iukvybfmrszrvmvpvmws.supabase.co`. Supabase's Auth and REST (PostgREST) APIs answer the preflight and permit browser origins, so **there is nothing to configure and no allow-list to maintain**; that is by design, because access control is the apikey + the user's JWT + RLS, not the Origin header (non-browser clients ignore CORS anyway). The thing that *is* origin-restricted is the Auth **Redirect URL allow-list** (already set).
Verify in DevTools → Network: requests to `*.supabase.co` return `200/201` with `access-control-allow-origin`. A CORS error there almost always means a typo in the URL or a blocked request, not a missing setting.
For a future Edge Function you must send the headers yourself: `Access-Control-Allow-Origin: https://webxforyou.github.io` (not `*` for authenticated calls), `Access-Control-Allow-Headers: authorization, x-client-info, apikey, content-type`, answer `OPTIONS` with 204, and still verify the JWT inside the function.
Also note: your CSP `connect-src` already restricts which origins *your* page may call.

## 6. Git history secret scan (Git Bash; PowerShell variants below)
```bash
cd /d/Web-Sites/Models/model-1
# 1) Tracked files now
git grep -nIE "sb_secret_|service_role|eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}|postgres(ql)?://[^ ]+:[^ ]+@|BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY"
# 2) Entire history, every branch, added/removed lines
git log --all -p -G"sb_secret_|service_role|PRIVATE KEY|postgres(ql)?://" --oneline | head -200
# 3) Sensitive files ever committed
git log --all --diff-filter=A --name-only --pretty=format: | sort -u | grep -Ei "(^|/)(\.env|.*\.pem|.*\.key|.*secret.*|.*credentials.*)$"
# 4) Dedicated scanners (best coverage)
gitleaks detect --source . --log-opts="--all" -v
trufflehog git file://. --only-verified
# 5) Untracked-but-present risky files
git status --ignored --short
```
PowerShell for (1) across history: `git rev-list --all | ForEach-Object { git grep -nIE "sb_secret_|service_role" $_ }`.
Expected result for this repo: only your `sb_publishable_…` key in `js/config.js` (public by design). Any JWT hit must be decoded — if its `role` claim is `service_role`, it is a leak.
**If a secret is found:** (1) rotate it first (Dashboard → Project Settings → API Keys: revoke/rotate the secret key; for a leaked JWT secret or DB password, rotate those too); (2) only then rewrite history: `git filter-repo --replace-text replacements.txt` (or BFG), `git push --force --all`, and ask collaborators to re-clone; (3) assume the old value is compromised regardless of cleanup, because forks/caches may keep it.

## 7. Verification checklist
**Supabase:** run `supabase/schema.sql`; run its three verify queries (RLS on, 3 policies `to authenticated`, `anon` has no grants); Security Advisor shows no issues; URL Configuration as in README; Email provider: confirm e-mail on.
**Local (same sub-path, see README):**
1. Page loads with no red errors in the Console; no CSP violations.
2. Signed out: only Home/Features/Showcase/Sign in in the nav; auth card visible; vault/session hidden.
3. Hero: move the mouse (knot tilts), click the knot (spin + colour change). Toggle OS "reduce motion" → static.
4. Click a card → modal centred; preview spins; Esc / × / backdrop close it. Open/close 10×, DevTools → Performance monitor: GPU memory/JS heap stay flat.
5. Save while signed out → inline "Please sign in…" + Sign in button.
6. Sign up → generic "check your inbox" message; click the e-mail link in the same browser → lands on `/model-1/` signed in, URL has no `code`.
7. Magic link tab → same. Wrong password → "Invalid email or password." Hammer the button → "Please wait…".
8. Signed in: vault shows; Save from modal; + Add item (try `<b>x</b>` as title → shown literally); remove item; Refresh session; Sign out.
9. Second account: confirm it cannot see the first account's items (and in SQL Editor `select * from vault_items` as `anon` role returns nothing).
10. `/model-1/does-not-exist` → 404 page, Go home → `/model-1/`.
**GitHub Pages:** push; wait for the Pages build; repeat 1–10 at `https://webxforyou.github.io/model-1/`. Hard-reload (Ctrl+Shift+R) after each deploy.

## 8. What was NOT tested
- Real WebGL rendering (Three.js hero / modal preview), real GSAP/Lenis animation: my sandbox cannot reach `esm.sh`. The smoke test deliberately ran with those CDNs blocked, proving the page stays fully usable without them; the 3D/animation code itself is syntax-checked and written to documented APIs but needs your eyes in a browser.
- Real Supabase round-trips (tested against a stub with the same call shapes), real e-mail delivery, and CDN version existence (`lenis@1.1.20`, `supabase-js@2.45.4`, `gsap@3.12.5` — if esm.sh 404s on any, change the version in the single import line).
- Visual polish on your GPU: if the knot looks too dark/bright, adjust the two `PointLight` intensities in `js/three-hero.js`.
