# WebXForYou — Client Portal & 3D Showcase (`model-1`)

Static HTML + CSS + vanilla ES modules, hosted free on **GitHub Pages** at
`https://webxforyou.github.io/model-1/`. Backend: **Supabase** (Auth + Postgres with Row Level Security).
No build step. Libraries load from `esm.sh` with pinned versions.

## Files

| Path | Purpose |
|---|---|
| `index.html` | Portal: hero, features, showcase, auth, vault, session inspector |
| `auth-callback.html` + `js/auth-callback.js` | Handles the e-mail link (`?code=`), exchanges it once, scrubs the URL, redirects to `./` |
| `404.html` | Custom 404 (absolute `/model-1/...` URLs because it is served for any missing path) |
| `css/*.css` | Theme tokens, layout, cards/modal, vault, inspector, Lenis base rules |
| `js/config.js` | **Public** Supabase URL + publishable key only (guards against secret keys) |
| `js/auth.js` | Supabase client (PKCE), auth helpers, safe error mapping |
| `js/vault.js` | Vault CRUD (explicit columns, owner filter, throttled) |
| `js/validate.js`, `js/ratelimit.js`, `js/dom.js` | Input validation, client throttling, XSS-safe DOM helper |
| `js/catalog.js` | Showcase items / vault types (single source) |
| `js/main.js` | Orchestration, nav, auth forms, view switching |
| `js/cards.js`, `js/three-hero.js`, `js/three-loader.js` | 3D cards/modal preview and hero stage (lazy-loaded Three.js) |
| `js/lenis.js`, `js/gsap.js` | Smooth scroll + reveals (one shared ticker) |
| `js/theme.js`, `js/theme-boot.js` | Theme toggle; boot script avoids a light-theme flash |
| `supabase/schema.sql` | Hardened table, constraints, RLS, grants, item cap |
| `SECURITY-AUDIT.md` | Findings, requirement-by-requirement status, header/CORS/rate-limit guidance, git scans |

## Setup

1. **Database:** run `supabase/schema.sql` in the Supabase SQL Editor (safe to re-run on your existing table).
2. **Auth URL config** (Dashboard → Authentication → URL Configuration):
   Site URL `https://webxforyou.github.io/model-1/`; Redirect URLs:
   `https://webxforyou.github.io/model-1/`, `https://webxforyou.github.io/model-1/auth-callback.html`.
   For local testing also add `http://localhost:5500/model-1/**`-style URLs you actually use (see below).
3. **Config:** `js/config.js` already holds your URL + publishable key. Never put a `service_role` / `sb_secret_` key in the repo.
4. **GitHub Pages:** Settings → Pages → Deploy from branch `main` / root.

### Local testing under the same sub-path
Pages serves under `/model-1/`, and `404.html` uses absolute `/model-1/` URLs, so serve the **parent** folder:

```powershell
cd D:\Web-Sites\Models
npx serve .            # or: python -m http.server 5500
# open http://localhost:3000/model-1/   (or :5500)
```
Add that exact local URL + `auth-callback.html` to Supabase Redirect URLs, otherwise e-mail links fall back to the Site URL.

### Configuration model (no env vars needed)
A static site has no secret storage: anything shipped to the browser is public. Only public identifiers live in
`js/config.js`; security comes from RLS. There must be no `.env` in the repo (`.gitignore` blocks it). If you later add
a build step or a server-side component, keep secrets in that platform's secret store (GitHub Actions secrets, Supabase
Edge Function secrets) — never in the repo.

## Behaviour notes
- Magic links and e-mail confirmation use PKCE: **open the link in the same browser** that requested it.
- Sign-out is `scope: 'local'` (this browser only).
- There is no password-reset flow yet (would need `resetPasswordForEmail` + an update-password view).
- Pinned CDN versions: `@supabase/supabase-js@2.45.4`, `three@0.160.0`, `gsap@3.12.5`, `lenis@1.1.20`. Bump deliberately
  after checking `npm view <pkg> version` and re-testing. For maximum supply-chain safety, download the pinned builds into
  a `vendor/` folder and import them from there (then drop `https://esm.sh` from the CSP).
