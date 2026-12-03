# Security & Authorization Audit — Svastha One

**Audit Type:** Non-destructive black-box + white-box security verification against live servers (`:3000`, `:3001`) and source code. No production exploitation or destructive queries were performed.

---

## 1. Security Controls Verified (`PASS`)

| Control | Verification Method & Observed Result | Status |
|---|---|---|
| **Password Hashing** | [`src/lib/auth.js#L8-L19`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/src/lib/auth.js#L8-L19) uses per-user 16-byte random salt + `scryptSync` (64 bytes) + `timingSafeEqual`; dummy hash verified on non-existent email to mitigate timing enumeration. | **PASS** |
| **Session Management & Cookies** | Opaque 24-byte token + HMAC-SHA256 signature (`sv_staff`, `sv_patient`), DB-backed expiry (`12h` staff, `30d` patient), `HttpOnly`, `SameSite=Lax`, `Secure` in prod. Verified `POST /logout` (`3000`) and `POST /p/logout` (`3001`) invalidate server session and subsequent `GET /app` / `GET /p` redirect to login (`302`). | **PASS** |
| **HTTP Security Headers** | Observed on every response (`:3000` & `:3001`): `Content-Security-Policy` (`default-src 'self'; script-src 'self'; frame-ancestors 'none'; object-src 'none'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`, `Cache-Control: private, no-store` on dynamic/auth routes. | **PASS** |
| **CSRF / Cross-Origin Protection** | [`src/middleware.js#L32-L41`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/src/middleware.js#L32-L41) checks `Sec-Fetch-Site` and `Origin` vs `Host`. Live `POST /login` with `Origin: https://evil.test` returned **`403 Cross-site request blocked`**. | **PASS** |
| **Open Redirect Prevention** | Tested `POST /login` (`next=//evil.com` → `302 /app`) and `POST /lang` (`back=//evil.com`, `https://evil.com`, `/\evil.com` → `302 /`). Regex `/^\/(?![/\\])/` safely blocks protocol-relative and backslash redirects. | **PASS** |
| **XSS Escaping** | `GET /app/patients?q=<script>alert(1)</script>` returned `200` with `&lt;script&gt;` HTML-escaped and zero raw `<script>` injection (`src/lib/html.js`). | **PASS** |
| **RBAC Enforcement (GET & POST)** | Tested all 8 demo profiles across 27 GET routes + unauthorized POST bypasses (`desk` posting doc/Rx/teeth → `403`; `dentist` posting delete → `403`; `admin` posting doc → `403`; Core plan accessing Retain features → `402`). | **PASS** |
| **Cross-Tenant Isolation** | Kaveri owner (`owner@kaveri-demo.test`) requesting Sunrise patient, invoice, lab order, consent form, and document PDF IDs returned **`404 Not Found`** on every endpoint. | **PASS** |
| **Portal Separation** | `:3000/p/login` → `404`; `:3001/app`, `:3001/login`, `:3001/c/sunrise-dental` → `404`; `:3000/onboarding` → `403` when DB has clinics. | **PASS** |
| **Signed File Links & Encryption at Rest** | Unsigned `/files/:id` returned **`404`**. Files encrypted at rest (`src/lib/files.js`), MIME sniffed via magic bytes (`src/lib/files.js`), served with restrictive sandbox CSP. | **PASS** |
| **WhatsApp Webhook Auth** | `GET /webhooks/whatsapp` with wrong `hub.verify_token` → `403`; valid token (`change-me`) → `200`; `POST /webhooks/whatsapp` without `X-Webhook-Secret` / `?secret=` → `401`. | **PASS** |
| **OTP Enumeration & Rate Limiting** | `POST /p/login` redirects identically to `/p/verify` for unknown phones; rate limited (`3/15m` per phone, `12/15m` per IP) and max 5 verify attempts; dev OTP flash suppressed in production. | **PASS** |
| **Error Disclosure** | Malformed IDs and query strings (`/app/patients/nonexistent_id`, `/p/consent/invalid-token-12345`, `/app/finance?month=9999-99`) returned clean `404`/`403`/`200` pages with **zero stack traces** leaked. | **PASS** |

---

## 2. Security & Operational Risks / Observations

1. **Production Environment Secrets (Configuration Advisory — Expected in Dev):**
   - Current `.env` uses development placeholders (`SESSION_SECRET=change-me-in-production`, `WEBHOOK_SECRET=change-me`) and omits `FILE_KEY` / `SETUP_TOKEN`.
   - [`src/config.js#L30-L34`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/src/config.js#L30-L34) **blocks startup in `NODE_ENV=production`** if `SESSION_SECRET`, `FILE_KEY`, or `WEBHOOK_SECRET` are weak/default (`< 16` chars or starting with `change-me` / `dev-`). Must generate `openssl rand -hex 32` values before production deployment.
2. **In-Memory Rate Limiter Scope ([`src/lib/auth.js#L56-L65`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/src/lib/auth.js#L56-L65)):**
   - Rate limiting uses an in-memory `Map` per Node process; works well for single-instance deployment, though restarting the process clears limits and Clinic App (`3000`) and Patient Portal (`3001`) maintain separate in-memory maps.
3. **Service Worker Cache Exclusion ([`public/sw.js#L25`](file:///Users/aswin/Documents/Code/Dev/Svastha/svastha-one/public/sw.js#L25)) — RESOLVED:**
   - Added `prescriptions` to the navigation cache-exclusion regex (`/^\/p\/(login|verify|logout|consent|documents|bills|prescriptions|export)/`) and bumped SW cache version to `sv-shell-v10` / `sv-pages-v10`.
4. **Trust Proxy & HTTPS Enforcement:**
   - `app.set('trust proxy', 1)` and `Strict-Transport-Security` are enabled only when `NODE_ENV=production`; must sit behind a TLS-terminating reverse proxy in production.
5. **External / Untested Production Integrations:**
   - Live BSP WhatsApp delivery (`WHATSAPP_PROVIDER=bsp`), live SMTP/HTTP mail delivery (`MAIL_PROVIDER=http`), and multi-instance concurrency were **NOT TESTED** in this local dev environment.
