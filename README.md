# Svastha One

The digital front office for dental clinics in India. Flat monthly fee, zero commission.
Node.js: Express, the built-in `node:sqlite` database, server-rendered pages, no build step.
The marketing website is a separate project; `/` here is the clinic's sign-in greeting.

## Run it

```bash
node -v          # 22.5 or newer
npm install
npm run reset    # deletes local data, creates three demo clinic groups, prints every login
npm start        # Clinic App on http://localhost:3000
npm run patient  # Standalone Patient Portal on http://localhost:3001
npm test         # engine, permissions, end to end, migration, compliance
```

To see first-time setup instead, start with an empty database (`DATABASE_PATH=./data/new.db npm start`).

| Demo set | Shows | Sign in with (password `svastha-demo-1`) |
|---|---|---|
| Kaveri, Trichy | Core plan, one branch, non-dentist owner | `owner@`, `admin@`, `dentist@`, `desk@kaveri-demo.test` |
| Sunrise, Chennai | Retain, two branches, dentist-owner, in-house lab | `priya@` (owner), `admin@`, `arun@`, `desk@`, `lab@sunrise-demo.test` |
| Metro Smile, Chennai | Three branches with different no-show rates | `owner@`, `admin@`, `vivek@`, `desk.tnagar@`, `lab@metro-demo.test` |

Patients sign in on the standalone Patient Portal (`http://localhost:3001/p/login`); `npm run reset` prints a demo number and development shows the code on screen.

## What is built

| Area | Where |
|---|---|
| Greeting, five-step onboarding (locks after use), branding | `/`, `/onboarding` |
| Five roles: admin, owner (optionally dentist), dentist, receptionist, lab | `src/lib/roles.js` |
| Role-specific Today screens, queue, appointments, no-show trail | `/app` |
| Records with corrections, interactive 3D FDI tooth chart, structured prescriptions as PDF | patient record tabs |
| In-house lab: order, queue, result, PDF, WhatsApp or print | `/app/lab` |
| Consent forms: sign on tablet, on the patient's phone (QR), or on paper and scan | patient record, `/p/consent/:token` |
| Billing, payments, expenses, profit | `/app/billing`, `/app/finance` |
| Retention engine: sitting reminders, recalls, Call today, post-op check-ins, recovered revenue | `src/scheduler.js` |
| WhatsApp receptionist (rule-based, no medical advice, no LLM) | `src/services/receptionist.js` |
| Reports, branch comparison | `/app/reports`, `/app/locations` |
| Website with compliance gate, education library, compliance checklist | `/app/setup/website`, `/app/content`, `/app/setup/compliance` |
| Plans and prices with GST, fair-use meters | `src/lib/pricing.js`, Settings > Plan |
| Patient web app: visits, plan, records, bills, forms, consent, export, deletion request | `/p` |
| English and Tamil (draft) screens | `src/lib/i18n.js` |

## Rules the code enforces

- Only the **admin** deletes, always with a reason that is logged. Others add corrections, cancel, void or reject.
- Only a **dentist** (or dentist-owner) writes clinical records, creates consent forms or orders lab work.
- Education goes live only after a dentist with a recorded qualification approves it.
- A patient's deletion request needs the **owner's** approval before the admin erases.
- Every query is scoped to a clinic. Uploaded files are encrypted at rest and served by expiring links.
- No WhatsApp message without recorded consent, none between 9 pm and 8 am for scheduled reminders.

## Upgrading from the first release

The database upgrades itself on start (Starter becomes Core; Growth and Multi-Location become Retain with Discover).
Back it up first with `npm run backup`. An upgraded database has no admin account; add one:

```bash
ADMIN_PASSWORD='a-long-password' npm run create-admin -- "Your Name" you@example.com
```

## Not done yet (be honest with clinics)

1. **WhatsApp delivery.** The default provider only logs. Sign with a provider, register utility templates and adapt `src/lib/whatsapp/bsp.js` to its API. Lab PDFs are passed as `mediaUrl`.
2. **Tamil and Hindi** wording is a draft. Tamil screens translate navigation and the main patient and front-desk text only. Keep `UI_TAMIL=off` in production until reviewed.
3. **Legal.** Advertising rules, privacy notice, terms and consent templates are unreviewed drafts.
4. **Payments.** No online collection, either from patients or for subscriptions. Plans are set by the admin.
5. **Connectors** to specific dental software are not built; CSV import is the path.
6. **Native apps, voice receptionist and Studio tooling** are not built yet (web/PWA is live).
7. **Scale.** SQLite on one server suits a pilot. Rate limits are held in memory, so run a single instance.

See [docs/operations.md](docs/operations.md) for deployment, backups and the breach plan.

## Layout

```
src/domain.js        booking, sittings, queue, no-shows, recalls, replies, reports, erasure
src/scheduler.js     the retention engine
src/services/        lab, consent, billing, tooth chart, receptionist, deletion, summaries
src/routes/          one file per area (entry, today, daily, patients, clinical, lab, billing, ...)
src/lib/             roles, pricing, files, pdf, auth, templates, i18n
src/migrations.js    database upgrades
```
