# Svastha One — Architecture, WhatsApp, Cloud & Scaling Plan

*Prepared for the founding team (3 co-founders, self-funded) — covering how we build, host, protect, and scale Svastha One from our first pilot clinics to thousands of clinics and hospitals.*

---

## 1. The Big Picture: How We Deliver Svastha One

### Why Cloud SaaS + PWA (and NOT Downloadable Software) for 0–100 Clinics

Instead of asking clinics to download and install our server code onto their local PCs, we will run Svastha One as a **Cloud SaaS** (`app.svastha1.in`) with **PWA (Progressive Web App)** support.

**Why we are doing this:**
1. **100% Code Protection**: If we give clinics a downloadable Node.js app, anyone can copy or inspect our source code. Running on our own cloud servers means **nobody ever sees our code**.
2. **WhatsApp & Patient Portal Require a Live Server**:
   - Meta (WhatsApp) needs a public, 24/7 HTTPS URL (`https://app.svastha1.in/webhooks/whatsapp`) to deliver patient replies (`1`, `2`, `STOP`). A clinic PC behind office Wi-Fi cannot receive those reliably.
   - Patients need to open `patient.svastha1.in` from their phones at any time, and clinic websites (`/c/<clinic-slug>`) must stay online 24/7.
3. **Instant Updates**: When we fix a bug or ship a new feature, we deploy once and every clinic gets it immediately—no clinic visits or manual re-installs.
4. **"Installed App" Feel on Clinic PCs & Tablets**: On any clinic computer or reception tablet, opening `app.svastha1.in` in Chrome/Edge and clicking **"Install App"** puts a Svastha One icon on the desktop and opens it in its own clean window—just like native desktop software.
5. **Fastest Path to Revenue**: Building true multi-user offline-write sync (where 3 receptionists + 2 dentists edit queues, bookings, and invoice numbers *offline* and merge without conflicts) takes 4–6+ months of complex distributed-systems work. By starting with **Cloud App + PWA read-only cache** (caching today's schedule and patient phone numbers locally so reception can still view them if Wi-Fi blips), we can launch and sign paying clinics immediately.

### Phase 2 (100+ Clinics & Hospitals in Tier-2/3 Towns): True Offline Sync
Once we have recurring revenue and expand into larger clinics/hospitals where internet reliability is a dealbreaker, we can add a dedicated **Electron/Tauri desktop wrapper with local SQLite + a sync engine** (e.g., PowerSync or ElectricSQL on top of PostgreSQL) that queues offline writes and syncs safely when connectivity returns.

---

## 2. Patient App Roadmap: PWA First → React Native / Expo Later

Our patient-facing experience (`patient-portal`) follows a two-stage rollout:

1. **Stage 1 (Launch — 0 to 100 Clinics): Progressive Web App (PWA)**
   - Host the existing `patient-portal` at `patient.svastha1.in`.
   - Add a `manifest.json` and Service Worker so patients can install it directly to their Android/iOS home screen with zero App Store approval delays.
   - *(Optional)* If we want an early Google Play Store listing without rewriting the UI, we can wrap the PWA in a lightweight **Trusted Web Activity (TWA)** or **Capacitor** shell.
2. **Stage 2 (Once Revenue Grows): Dedicated React Native / Expo App**
   - Expose clean JSON REST APIs (`/api/v1/patient/...`) from our existing Node.js + Express backend. Because our business logic (`src/domain.js`, `src/services/*`) is already separate from HTML views, adding JSON endpoints is straightforward.
   - Build a dedicated **React Native / Expo** app on top of those APIs and publish it to both the **Apple App Store** and **Google Play Store**.

---

## 3. System Overview: What Goes Where

| Component | URL | Purpose | Where We Host It |
| :--- | :--- | :--- | :--- |
| **Landing Page** *(separate repo)* | `svastha1.in` | Marketing site + "Book a Demo" / lead capture | **Cloudflare Pages** (Free, global CDN, automatic SSL) |
| **Staff App & Clinic Sites** | `app.svastha1.in` | Staff dashboard, queues, 3D teeth, billing, `/c/...` clinic sites, WhatsApp webhooks | **AWS** (ECS / EC2 in Mumbai `ap-south-1`) |
| **Patient Portal** | `patient.svastha1.in` | Patient OTP login, 3D teeth, Rx PDFs, bills, consent signing | **AWS** (same cluster / scalable service) |
| **Background Worker** | *(internal)* | Runs `src/worker.js` every minute for reminders, recalls, post-op check-ins | **AWS** (separate worker process/container) |
| **Database** | *(private)* | All clinic, hospital, and patient data | **PostgreSQL** (AWS RDS in Mumbai, or Neon during early MVP) |
| **File Storage** | *(private)* | Encrypted lab PDFs, consent signatures, uploaded reports | **Cloudflare R2** (S3-compatible, zero egress fees) |

---

## 4. Database & Tech Stack: Scaling to Thousands of Clinics & Hospitals

### Why One Shared PostgreSQL Database (NOT Separate DBs per Clinic & NOT NoSQL)

1. **Why PostgreSQL (and not MongoDB/NoSQL)**:
   - Healthcare data is deeply relational: clinics, branches, patients, appointments, multi-sitting treatments, prescriptions, lab orders, invoices, payments, and audit logs all link together with strict foreign keys and atomic transactions.
   - When we expand from **dental clinics to hospitals**, we will add departments, OPD/IPD admissions, wards, pharmacy, and multi-role permissions—all of which fit naturally into relational PostgreSQL tables.
2. **Why ONE Shared Multi-Tenant Database (and not 1 DB per clinic)**:
   - Svastha One is **already architected** for multi-tenancy: `orgs` (the clinic or hospital group) → `clinics` (branches) → `clinic_id` on every table.
   - Managing 500 or 5,000 separate databases means running schema migrations 5,000 times, managing 5,000 connection pools, and paying 5,000× database overhead.
   - With **one shared PostgreSQL cluster**, onboarding a new clinic from `svastha1.in` takes seconds: we simply create a new `org` and `clinic` row in the database and issue their admin/owner login.
   - To scale to thousands of clinics and hospitals, we add composite indexes on `(clinic_id, created_at)` / `(clinic_id, patient_id)`, connection pooling (**PgBouncer / AWS RDS Proxy**), and **read replicas** for heavy hospital analytics.

### What Needs to Change in the Current Codebase to Go Cloud-Native
Currently, Svastha One uses local **SQLite** (`node:sqlite`) and local disk storage (`./data/files`):
1. **Migrate `src/db.js` from SQLite → PostgreSQL**:
   - Switch from synchronous `DatabaseSync` calls to async `pg` / `postgres.js` (`await db.get(...)`, `await db.all(...)`, `await db.run(...)`, `await db.tx(...)`).
   - Update SQLite-specific SQL syntax (`?` placeholders → `$1, $2`, `rowid`, `substr()`, `PRAGMA`).
2. **Move File Storage (`src/lib/files.js`) from Local Disk → Cloudflare R2 / S3**:
   - Keep our existing AES encryption-at-rest layer, but store the encrypted blobs in **Cloudflare R2** so multiple app servers can read/write files seamlessly.
3. **Stateless App Servers**:
   - Store sessions in Postgres (already table-backed) or Redis so we can run multiple load-balanced Node.js servers with zero downtime deployments.
   - Run `src/worker.js` as its own process (`DISABLE_INLINE_WORKER=1` on web servers) so background jobs don't slow down user requests; later upgrade the worker loop to **Redis + BullMQ** when sending tens of thousands of reminders/hour.

---

## 5. WhatsApp Automation & Templates (Plain-English Guide)

### What Is Already Built in Svastha One
Most of the WhatsApp engine is already coded in the repo:
- **Provider adapter** (`src/lib/whatsapp/index.js` & `bsp.js`): Supports `console` mode (dev logging) and `bsp` mode (live HTTP API).
- **Automatic scheduler** (`src/scheduler.js` + `src/worker.js`): Wakes up every 60 seconds, respects IST quiet hours (`21:00–08:00`), checks patient `opt_in` consent, prevents duplicate sends with `dedupe_key`, and sends sitting reminders, day-before reminders, recall nudges, post-op check-ins, and owner summaries.
- **Inbound webhook** (`src/routes/public.js` → `/webhooks/whatsapp`): Already handles Meta's verification handshake and processes patient replies (`1` to confirm, `2` to reschedule, `STOP` to opt out).
- **14 Pre-written Templates** (`src/lib/templates.js`): Written in English, Hindi, and Tamil as strict **Utility** / **Authentication** messages.

### How WhatsApp Works in Practice (4 Simple Steps)
1. **Get a WhatsApp Business API Number**:
   - **Option A — Direct Meta Cloud API** *(Best margins)*: You pay Meta directly per delivered message with zero middleman fee.
   - **Option B — Indian BSP (Interakt / AiSensy / MSG91 / Wati)**: Adds a monthly platform fee, useful if bigger clinics later want to connect their own separate WhatsApp number easily.
   - *To start*: Use **1 official Svastha One WhatsApp number** that sends reminders on behalf of all clinics (e.g., *"Hello Rahul, your appointment at Sunrise Dental is tomorrow at 10:30 AM"*).
2. **Meta India Pricing & Template Rules**:
   - Meta charges per delivered message (+ 18% GST):
     - **Utility** (appointment reminders, sitting alerts, lab report ready): **~₹0.1150 / msg**
     - **Authentication** (patient login OTPs): **~₹0.1150 / msg**
     - **Marketing** (offers, promos): **~₹0.8631 / msg** (~7.5× more expensive)
     - **Service replies** (when patient messages first): First **1,000/month free**, then ~₹0.1150 / msg.
   - **Important Rule**: Meta blocks free-form automated messages outside a 24-hour user-reply window. You must submit our templates in `src/lib/templates.js` to Meta **once** for approval. Never include promotional wording or URL shorteners (`bit.ly`) in Utility templates, or Meta will reclassify them as Marketing.
   - Have native Hindi and Tamil speakers review the `hi` and `ta` drafts in `src/lib/templates.js` before submitting.
3. **Update `src/lib/whatsapp/bsp.js`**:
   - Adapt `bsp.js` to send Meta Cloud API's template payload (`messaging_product: "whatsapp"`, `type: "template"`, `template.name`, `language.code`, and `components` parameters) instead of plain `text`.
4. **Test End-to-End Before Launch**:
   - Use Meta's **free Test Phone Number** in the Meta App Dashboard + a tunnel (`ngrok` / `cloudflared`) pointing to `/webhooks/whatsapp` to verify OTPs, reminders, and `1` / `2` / `STOP` replies.

---

## 6. Startup Credits & Hosting Strategy (Self-Funded, 3 Founders)

Because we are registering as a company and self-funded (no VC yet), we qualify for **bootstrapped startup credit tiers** immediately once our company registration, domain (`svastha1.in`), and landing page are live:

| Provider | Program & Credits (No VC Needed) | What We Use It For |
| :--- | :--- | :--- |
| **Cloudflare for Startups** | **Tier 3 — $10,000 credits** (<$1M raised) | **Cloudflare Pages** (landing page `svastha1.in`), DNS/SSL/WAF/DDoS protection, and **Cloudflare R2** (encrypted patient files & PDFs with $0 egress fees). |
| **AWS Activate** | **Founders Tier — $1,000 to $5,000 credits** | Hosting Staff App, Patient Portal, Worker (`ECS` / `EC2`), and **AWS RDS PostgreSQL** in **Mumbai (`ap-south-1`)**—keeping Indian patient data inside India (DPDP Act & hospital compliance). |
| **Neon** *(optional MVP)* | **Self-Funded — up to $1,000 credits** | Serverless PostgreSQL with instant branching if we want rapid staging/testing before locking into AWS RDS. |

**Unlocking $100,000+ Credits Later**:
Once registered, we should also apply for **DPIIT / Startup India** recognition and an Indian incubator/accelerator network (e.g., T-Hub, NSRCEL, Nasscom 10,000 Startups). An official partner Org ID unlocks **AWS Activate Portfolio ($100K+)** and **Google for Startups ($200K)** as we scale to hospitals.

---

## 7. Step-by-Step Execution Roadmap

1. **Company & Brand Foundation**
   - Complete company registration (3 co-founders) and domain setup (`svastha1.in`).
   - Deploy the separate landing page repo to **Cloudflare Pages** at `svastha1.in` with a working "Request Demo" form.
2. **Apply for Startup Credits**
   - Apply for **Cloudflare Tier 3 ($10,000)** and **AWS Activate Founders ($1,000–$5,000)**.
3. **Go Live with WhatsApp**
   - Complete Meta Business Verification using company docs.
   - Update `src/lib/whatsapp/bsp.js` for Meta Cloud API, review Hindi/Tamil templates, submit all 14 templates for approval, and test with Meta's sandbox number.
4. **Upgrade Svastha One for Cloud Scale**
   - Migrate `src/db.js` from SQLite → **PostgreSQL** (keeping the single-DB multi-tenant `clinic_id` architecture).
   - Migrate `src/lib/files.js` from local disk → **Cloudflare R2**.
   - Add **PWA manifest + service worker** to `patient-portal` (`patient.svastha1.in`) and `app.svastha1.in` (installable desktop/mobile icon + read-only schedule cache).
5. **Deploy & Onboard First 0–100 Clinics**
   - Deploy `web`, `patient-portal`, and `worker` to **AWS Mumbai (`ap-south-1`)** + **AWS RDS PostgreSQL**.
   - Onboard pilot clinics via `app.svastha1.in`, monitor WhatsApp delivery rates, and iterate from real clinic feedback.
6. **Scale Phase (100+ Clinics & Hospitals)**
   - Add JSON REST APIs (`/api/v1/...`) and launch dedicated **React Native / Expo** apps on the **App Store & Google Play Store**.
   - Add hospital modules (departments, OPD/IPD, pharmacy) on the same PostgreSQL core.
   - Add Electron/Tauri offline-write sync for large hospitals or low-connectivity regions.
