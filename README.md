# Svastha One

The digital front office for dental clinics in India. Flat monthly fee, zero commission.
Node.js only: Express, the built-in `node:sqlite` database, server-rendered pages, no build step.

## Run it

```bash
node -v          # needs 22.5 or newer
npm install
npm run reset    # creates demo data (fictional) and prints the logins
npm start        # http://localhost:3000
npm test         # 34 tests: engine, HTTP end to end, compliance
```

Copy `.env.example` to `.env` to change settings. `npm start` loads it automatically if present.

| Who | Where | Demo login |
|---|---|---|
| Clinic owner | `/login` | priya@sunrise-demo.test / svastha-demo-1 |
| Front desk | `/login` | desk@sunrise-demo.test / svastha-demo-1 |
| Patient | `/p/login` | phone 90002 00001 (the code is shown on screen in development) |
| Public site | `/c/sunrise-dental` | |
| Online booking | `/c/sunrise-dental/book` | |

## What is built

| Blueprint module | Where |
|---|---|
| Retention engine: sitting reminders, reply 1 or 2, no-reply to Call today, recalls, lapsed list, post-op check-in | `src/scheduler.js`, `src/domain.js` |
| Recovered-revenue tracking and reports | `domain.report`, `/app/reports` |
| WhatsApp layer: opt-in enforced, templates in English, Hindi, Tamil, idempotent sends, quota meter, inbound webhook | `src/lib/whatsapp/`, `src/lib/templates.js`, `/webhooks/whatsapp` |
| Online booking, double-booking protection | `/c/:slug/book` |
| Patient PWA: OTP login, visits, treatment plan, records, consent, data export, deletion request, installable, offline shell | `/p`, `public/sw.js` |
| Clinic dashboard: Today, Queue console ("you are next" message), Call today, appointments, treatment tracker | `/app` |
| Roles: owner, dentist, front desk | `src/lib/auth.js` |
| Compliant website with credential and fee-range checks, publish gate | `/app/website`, `src/lib/compliance.js` |
| Education library with dentist approval | `/app/content`, `src/lib/articles.js` |
| Multi-location owner view | `/app/locations` |
| CSV import, lapsed patients land on Call today | `/app/import` |
| DPDP basics: consent log, audit log, export, erasure, signed expiring file links | `domain.js`, `/app/settings` |

## Decisions worth knowing

- **Tenancy.** Every table carries `clinic_id` and every query filters on it. `test/http.test.js` proves one clinic cannot read or change another's data.
- **Database.** SQLite in WAL mode on a persistent disk is fine for a pilot (a few clinics). All SQL lives in `src/domain.js` and `src/routes/`; moving to managed Postgres means replacing `src/db.js` and porting those queries.
- **The engine is idempotent.** `tick()` runs every minute inside the server (or as `npm run worker` with `DISABLE_INLINE_WORKER=1`). Every outbound message has a dedupe key.
- **No overnight reminders.** Nothing goes out between 9 pm and 8 am IST.
- **What counts as recovered revenue.** A sitting that got no reply, was missed or was moved and was later completed; a recall that was nudged or lapsed and then attended. Plain confirmations are not counted.
- **No LLM touches patient data.** Education articles are static templates a dentist approves; there is no AI integration.
- **Security.** Scrypt passwords, HMAC-signed session cookies with server-side state, `SameSite=Lax` plus an origin check on every write, a strict CSP (no inline scripts, no third-party hosts, fonts self-hosted), login and OTP rate limits, upload content sniffing.

## What is not done yet (be honest with clinics)

1. **WhatsApp delivery.** The default `console` provider logs messages. For real sends, sign with a BSP, get utility templates approved, set `WHATSAPP_PROVIDER=bsp`, and adapt the payload in `src/lib/whatsapp/bsp.js` to your provider's API.
2. **Hindi and Tamil copy** is a first draft. Native speakers must review it.
3. **Billing.** Plans gate features, but there is no payment integration. Changing plan in Settings is manual during the pilot.
4. **Legal.** The advertising rules in `src/lib/compliance.js`, the privacy notice and the terms come from the blueprint and are unreviewed. Have a healthcare lawyer confirm them before launch.
5. **Connectors** for specific dental software are not built; CSV import is the universal path.
6. **Patient app language.** Messages are multilingual; the app screens are English only.
7. **Hosting.** Put it behind HTTPS in an Indian region, set `SESSION_SECRET`, back up `data/`, and set `SIGNUP=closed` if you onboard clinics yourselves.

## Layout

```
src/domain.js        business rules (booking, sittings, queue, recalls, replies, reports, erasure)
src/scheduler.js     reminders, no-reply, missed, recalls, lapse, post-op
src/routes/          public, auth, patient (PWA), app-daily, app-patients, app-admin
src/views/           layout shell and components (auto-escaping html``)
public/              css, js, self-hosted fonts, service worker, manifest, icons
scripts/seed.js      fictional demo clinic     scripts/make-icons.js  PWA icons
test/                node:test suites
design-system/       design decisions
```
