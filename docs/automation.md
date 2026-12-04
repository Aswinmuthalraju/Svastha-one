# Svastha One: Autopilot & Automation Blueprint

**Who this is for:** All three co-founders — especially the technical co-founder handling integrations.  
**Goal:** Turn Svastha One from a manual "co-pilot" software tool into a **24/7 Autopilot Front Office** while staying **well inside** the budget and prices in [`docs/svastha-one-price-sheet.md`](./svastha-one-price-sheet.md).

---

## 1. Where We Are Today vs. Where We Are Going

### What the codebase has right now
| Area | Current State in Code | What's Missing (Why It's Still Manual) |
| :--- | :--- | :--- |
| **WhatsApp Delivery** | [`src/lib/whatsapp/index.js`](../src/lib/whatsapp/index.js) + [`src/lib/whatsapp/bsp.js`](../src/lib/whatsapp/bsp.js) | Defaults to `console` (only logs). `bsp.js` expects a paid BSP (Interakt/WATI/Gupshup) and sends `{ to, text, template }` from one global `config.whatsapp` key — not per-clinic numbers. |
| **Retention Engine** | [`src/scheduler.js`](../src/scheduler.js) (`tick()`) | Sends reminders, but when a patient doesn't reply within 24h (`NO_REPLY_AFTER_H = 24`), it drops them into a **"Call today"** task list (`openTask(...)`) for clinic staff to call manually. |
| **WhatsApp Receptionist** | [`src/services/receptionist.js`](../src/services/receptionist.js) (`answerEnquiry()`) | **Rule-based regex only (`no LLM`)**. Breaks on natural sentences; sends fixed templates instead of conversational replies inside the 24h window. |
| **Voice Receptionist** | Listed as "later" in [`svastha-one-price-sheet.md`](./svastha-one-price-sheet.md) (Part 1.5) | Not built yet. |
| **Owner Summaries** | [`src/services/summaries.js`](../src/services/summaries.js) | Sends daily count (`N appointments, X open calls`) and monthly email. Does **not** push a weekly **Recovered Revenue (₹)** WhatsApp brief to the owner yet. |
| **Clinic Onboarding** | 5-step onboarding + CSV import | Manual data move estimated at **10–20 hours** and Discover website at **15–17 hours** per clinic (Part 5 of price sheet). |

### Why we must shift to Autopilot
* Small Indian dental clinics don't want another dashboard to babysit.
* If staff forget to call the **"Call today"** list, recovered revenue stays low and the clinic churns.
* **Autopilot = 3 connected pipes:**
  1. **Alarm Clock** (`scheduler.js`) wakes up when a sitting or 6-month recall is due.
  2. **Free WhatsApp Pipe** (**Meta WhatsApp Cloud API**, ₹0/month platform fee — **no Interakt needed**).
  3. **Smart Brain** (**Gemini Flash-Lite** for 24/7 text booking + **Sarvam AI + Exotel** for prepaid AI voice backup).

---

## 2. Part A: Direct Meta WhatsApp Cloud API (Skipping Interakt = ₹0/month)

### Why we are skipping Interakt
* Interakt's **Growth plan** (cheapest monthly plan with WhatsApp APIs/webhooks) is **₹2,799/month + 18% GST (~₹3,303/month)** **per WhatsApp number (WABA)**.
* Since each clinic wants messages to come from **their own clinic phone number**, Interakt would cost ₹2,799/month *for each clinic*, wiping out our ₹5,499/month Retain plan.
* **Solution:** Connect our backend **directly to Meta's official WhatsApp Cloud API**.
  * **Monthly platform fee:** **₹0**
  * **Utility/Reminder template (India):** **₹0.115** per delivered message (Meta bills in INR)
  * **Free Service Window:** When a patient messages/replies first, Meta opens a **24-hour free chat window** — our AI can reply naturally with **₹0 Meta fee and no templates needed**.

### Architecture: 1 Master Meta App, Many Clinic Mailboxes (WABAs)
* **One Master Meta App:** Owned by Svastha One (configured as a **Meta Tech Provider**). Never create a separate Meta App per clinic.
* **Per-Clinic Mailbox (`WABA`):** Each clinic owns its own WhatsApp Business Account (`waba_id`) and phone number (`phone_number_id`). Quality ratings and rate limits stay isolated per clinic.
* **Coexistence Support:** If a clinic already uses the WhatsApp Business mobile app on their desk phone, Meta's **Coexistence** lets them keep using the app on their phone while our Cloud API handles automation in the background.

### Step 1: The "Connect WhatsApp" Button (Embedded Signup)
Inside Svastha One (in `/onboarding` and `/app/settings`):
1. Add a **"Connect Your WhatsApp"** button using **Meta's JavaScript SDK (Embedded Signup)**.
2. Dentist clicks the button -> logs into Facebook/Meta Business -> selects/creates their Business Portfolio -> enters their clinic phone number -> verifies the **6-digit OTP**.
3. Meta returns an authorization `code` to our frontend -> frontend POSTs it to our backend (e.g. `POST /api/whatsapp/connect`).
4. Our backend exchanges the code for a permanent **System User / Access Token**, plus:
   * `waba_id`
   * `phone_number_id`
   * `display_phone_number`
5. **Save these per clinic** in SQLite (new table `whatsapp_accounts` or columns on `clinics`, encrypted at rest for `access_token`).

> **Shortcut for Pilot Clinics #1–#2:** While Meta Tech Provider / Business Verification is in review, you can manually create/link the clinic's number in Meta's free Developer/Business dashboard in ~10 minutes and paste `waba_id`, `phone_number_id`, and `access_token` into our DB. The rest of the code stays 100% identical.

### Step 2: Auto-Approving Templates Per Clinic
* **Important Meta Rule:** Message templates are scoped to each `waba_id` (each clinic's mailbox). A template approved for Clinic A does **not** apply to Clinic B.
* **How we automate it (zero manual typing):** The moment `POST /api/whatsapp/connect` succeeds, our backend automatically calls Meta's Graph API:
  `POST https://graph.facebook.com/v21.0/{waba_id}/message_templates`
  to submit our **5–6 standard Utility templates** (`sitting_reminder`, `appt_reminder`, `recall_nudge`, `postop_checkin`, `staff_daily` / `owner_weekly_roi`).
* Track status (`PENDING`, `APPROVED`, `REJECTED`) in a new SQLite table `clinic_templates (clinic_id, template_name, lang, meta_template_id, status)`.
* Meta's automated review usually approves simple utility templates in minutes to a few hours.

### Step 3: Sending Messages (`src/lib/whatsapp/cloud.js`)
Create a new provider `cloudProvider` alongside `bsp.js` and `console.js` in [`src/lib/whatsapp/`](../src/lib/whatsapp/):
* Look up the clinic's `phone_number_id` and `access_token` from SQLite.
* `POST https://graph.facebook.com/v21.0/{phone_number_id}/messages` with:
  * `messaging_product: "whatsapp"`
  * `to`: patient phone (E.164 without `+`, e.g. `9198XXXXXXXX`)
  * `type: "template"` (when initiating reminders/recalls) OR `type: "text"` (when replying inside an open 24h patient window).
* Keep all existing Svastha One guardrails in [`src/lib/whatsapp/index.js`](../src/lib/whatsapp/index.js) and [`src/scheduler.js`](../src/scheduler.js):
  * Explicit `patient.opt_in` check before sending.
  * `dedupeKey` idempotency.
  * **Quiet hours:** No scheduled reminders between **9 PM and 8 AM IST** (`QUIET_FROM = 21`, `QUIET_TO = 8`).

### Step 4: Receiving Replies (Single Multi-Tenant Webhook)
Add two routes in `src/routes/` (e.g. `src/routes/whatsapp-webhook.js`):
1. `GET /webhooks/whatsapp` — Meta verification challenge (`hub.verify_token` check).
2. `POST /webhooks/whatsapp` — Verify `X-Hub-Signature-256` header using our Meta App Secret.
   * Read `entry[0].changes[0].value.metadata.phone_number_id`.
   * Look up which `clinic_id` owns that `phone_number_id` in SQLite.
   * Match `from` phone number to `patient` in that clinic (or auto-create a lead/patient record if it's a new walk-in enquiry!).
   * Log inbound message via `logInbound({ clinicId, patientId, body })`.
   * Pass the message immediately to the **AI Text Receptionist** (`answerEnquiry(clinic, patient, text)`).
   * Return `200 OK` fast (process LLM reply asynchronously so Meta never times out).

---

## 3. Part B: AI Text Receptionist (`Google Gemini Flash-Lite`)

### Which LLM to use & why
* **Model:** **Google Gemini Flash-Lite** (e.g. `gemini-3.1-flash-lite` or `gemini-3.5-flash-lite` via Gemini API).
* **Why:**
  * Speaks **English, Tamil, Hindi, and Hinglish** naturally.
  * Sub-second latency.
  * **Cost:** ~$0.25–$0.30 per 1M input tokens, ~$1.50–$2.50 per 1M output tokens.
  * One full patient conversation (~6 turns) costs roughly **₹0.02 to ₹0.05 (2–5 paise)**.
  * **300 chats/month** (the `Retain` fair-use limit in `src/lib/pricing.js`) = **~₹15/month** (at most ~₹30–₹50/month) — **10x cheaper** than the ₹300/month budgeted in the price sheet!

### How to integrate it safely (`src/services/receptionist.js`)
Replace the rigid regex `INTENTS` flow with **bounded Gemini Function Calling (Tool Calling)**.

1. **Pre-filter (Free & Fast):**
   * Keep the existing plain-acknowledgement skip (`ok`, `thanks`, `👍`, `நன்றி`, `சரி`). Don't waste an API call on "ok".
   * Keep the monthly fair-use check (`FAIR_USE.receptionistChats = 300`, `DAILY_PER_PATIENT = 10`).

2. **System Prompt (Hard Guardrails):**
   * Role: *"You are the polite front-desk assistant for {{clinic.name}} in {{clinic.city}}. Reply in the same language the patient uses (English, Tamil, Hindi, or Hinglish). Keep replies short and WhatsApp-friendly."*
   * **Strict Medical Rule:** *"NEVER give medical advice, diagnoses, drug names, dosages, or reassure a patient about pain/swelling. If the patient mentions any symptom (pain, swelling, bleeding, fever, pus, broken tooth, emergency, medicine), IMMEDIATELY call `alert_dentist_urgent` and tell the patient Dr. {{owner/dentist}}'s team has been alerted and will call them shortly."*

3. **Only 4 Tools Exposed to Gemini:**
   * `get_clinic_info()` -> returns clinic hours (`D.clinicHours(clinic)`), address, Google Maps link, phone, and published fee ranges (`sites.services_json`).
   * `get_available_slots(date)` -> queries `appointments` & `clinicHours` in SQLite for open slots on that date.
   * `book_or_reschedule_appointment(starts_at, reason)` -> books/moves the appointment in `src/domain.js` and updates any pending sitting/recall status.
   * `alert_dentist_urgent(summary)` -> calls `D.openTask(clinic.id, patient.id, 'enquiry', 'patient', patient.id, summary)` to flag the clinic's Today screen immediately.

4. **Send Reply:**
   * Since the patient initiated/replied, send the AI's response as a **free-form WhatsApp text message** (no template needed inside the 24h window).

---

## 4. Part C: AI Voice Calling Backup (`Sarvam AI` + `Exotel`)

### Truth About the Clinic's Phone Number in India (TRAI Rules)
* **Can we spoof the clinic's existing Airtel/Jio mobile SIM for automated AI calls?** **No.** TRAI (TCCCPR) rules in India block programmatic Caller ID spoofing on personal SIMs to prevent fraud.
* **How we give the clinic their own official number:**
  * Provision a **Cloud Virtual Number (Exophone / DID)** per clinic via **Exotel** (or Plivo) and complete **TRAI DLT registration** for healthcare appointment reminders.
  * When the AI calls a patient, the patient sees the **clinic's official Exotel number**.
  * If the patient calls that number back, Exotel forwards it straight to the clinic's front-desk phone (or to an inbound AI voice agent).

### Voice Stack & How It Connects
* **Voice AI Engine:** **Sarvam AI (Samvaad)** — purpose-built for Indian languages & accents (Tamil, Hindi, Indian English) with bundled STT + LLM + Bulbul TTS.
  * *Alternative:* **Bolna AI** (~₹4.15–₹5.52/min + telephony).
* **Telephony Carrier:** **Exotel** (`AgentStream` WebSocket API) placing the actual Indian phone call and streaming audio to/from Sarvam AI.
* **Trigger in [`src/scheduler.js`](../src/scheduler.js):**
  * Currently step 2 (`NO_REPLY_AFTER_H = 24`) marks the sitting as `no_reply` and opens a manual task.
  * **New Autopilot Flow:**
    1. If `clinic.voice_enabled` is ON and `clinic.voice_wallet_paise >= 1000` (at least ₹10):
    2. Trigger an outbound AI voice call via Exotel + Sarvam AI (only during daytime hours, e.g., **9 AM – 8 PM IST**, max 1–2 attempts per sitting/recall).
    3. Give Sarvam AI the same 2 booking tools (`get_available_slots`, `book_or_reschedule_appointment`) via webhook so it locks the slot live during the call.
    4. Deduct actual minutes × `(our cost + 20%)` from `clinic.voice_wallet_paise`.
    5. Only if the call *also* fails/goes unanswered does it fall back to the clinic's "Call today" list.

### Prepaid Wallet Guardrail (From Price Sheet Part 1.5 & Part 8 #6)
* **Never pay for clinic voice calls out of our own pocket.**
* Minimum wallet top-up: **₹1,000** (prepaid).
* Launch this **after** the first 2–3 pilot clinics are live on WhatsApp text autopilot, or as soon as a clinic loads ₹1,000+.

---

## 5. Part D: Supporting Automations (Cutting Setup & Proving ROI)

1. **Monday 9 AM Owner WhatsApp ROI Brief (`src/services/summaries.js`):**
   * Add a weekly summary (every Monday at 9 AM IST) sent to the clinic owner on WhatsApp:
     * *"Last week on Svastha Autopilot: X sittings confirmed, Y no-shows rescued, Z recalls booked — est. ₹W recovered."*
   * Uses `D.report(clinic.id, ...)` which already calculates `sittingsRecovered`, `recallsConverted`, and `revenue`.
2. **One-Click Reschedule Link in 2nd Nudge:**
   * Before escalating to voice, include a direct link to the Patient Portal (`/p`) so silent patients can tap and pick a new slot in 10 seconds.
3. **Smart CSV / Excel Importer (Cutting 10–20h Setup to < 1h):**
   * Build an upload screen where we drop a clinic's exported Practo/MocDoc/Excel file, auto-map columns (or use Gemini Flash-Lite once to map messy headers), normalize phone numbers (`+91`), deduplicate, and bulk-insert patients + pending treatments.
4. **Auto-Generated Discover Website:**
   * Populate the Discover website directly from the clinic's `/onboarding` data (doctors, qualifications, services, fees, timings, address) — eliminating the 15–17 hours of manual website work in Part 5 of the price sheet.

---

## 6. Complete Cost Breakdown & Unit Economics (Cross-Checked With Price Sheet)

All figures below match [`docs/svastha-one-price-sheet.md`](./svastha-one-price-sheet.md) (before 18% GST).

### A. Retail Prices Charged to Clinics (Unchanged!)
| Plan | Regular (1st Branch) | Founding (First 10 Clinics) | 2nd Branch | 3rd+ Branch |
| :--- | :--- | :--- | :--- | :--- |
| **Core** | ₹4,999 / mo | ₹3,999 / mo | ₹3,299 / mo | ₹2,799 / mo |
| **Retain (Autopilot)** | **₹5,499 / mo** | **₹4,499 / mo** | ₹3,799 / mo | ₹3,299 / mo |
| **Yearly (10 for 12)** | ₹54,990 / yr (Retain) | ₹44,990 / yr (Retain) | ₹37,990 / yr | ₹32,990 / yr |

### B. Monthly Cost Breakdown per Branch (`Retain` Plan — 1st Branch)
| Cost Item | Old Estimate (With BSP Guess) | New Autopilot Cost (Meta Direct + Gemini) | Notes |
| :--- | :--- | :--- | :--- |
| **WhatsApp Platform Fee** | ₹0 *(Interakt would have been ₹2,799/mo!)* | **₹0** | Direct Meta WhatsApp Cloud API |
| **WhatsApp Messages (1,000/mo quota)** | ₹150 | **~₹115 – ₹150** | ₹0.115 per utility reminder; ₹0 for 24h AI replies |
| **AI Text Receptionist (300 chats/mo)** | ₹300 | **~₹15 – ₹50** | Gemini Flash-Lite (~₹0.02–₹0.05/chat) |
| **Hosting, DB & Storage** | ₹700 | **₹700** | Single server + SQLite + encrypted files |
| **Payment Gateway (~2%)** | ₹110 | **₹110** | Razorpay / UPI recurring |
| **Support Time (~1 hr/mo)** | ₹600 | **₹600** | Drops further as onboarding automates |
| **Total Monthly Cost** | **₹1,860** | **~₹1,540 – ₹1,610** | **Saves ~₹250–₹320/clinic vs. budget** |

* **Monthly Profit on Retain (Regular ₹5,499):** **~₹3,889 – ₹3,959/branch (~71% margin)**
* **Monthly Profit on Retain (Founding ₹4,499):** **~₹2,889 – ₹2,959/branch (~64–66% margin)**
* **Company Break-Even:** **2 to 3 paying clinics** (covers ₹3,000–₹5,000 fixed infra/tools).

### C. AI Voice Calling Add-on (Prepaid Wallet Only)
| Item | Cost to Us | Price Charged to Clinic (Cost + 20%) |
| :--- | :--- | :--- |
| **Sarvam AI (Samvaad)** | ₹3.50 / min (pay-as-you-go, 60s pulse) | — |
| **Exotel Outbound Call** | ~₹0.80 – ₹1.00 / min | — |
| **Total Voice Rate** | **~₹4.30 – ₹4.50 / min** | **~₹5.16 – ₹5.40 / min** |
| **Minimum Wallet Top-Up** | ₹0 upfront risk to us | **₹1,000 prepaid** (~185 mins of AI calls) |

*(Note: Exotel business accounts may carry a monthly plan minimum depending on tier — wait until 2–3 clinics request Voice and commit ₹1,000+ wallets before activating Exotel monthly plans.)*

---

## 7. Step-by-Step Implementation Plan (What To Do Next)

### Phase 1: Live WhatsApp + AI Text Autopilot (Priority 1 — ₹0 Fixed Cost)
1. **Meta Setup:** Create 1 master Meta App for Svastha One, configure Webhook URL + Verify Token, and apply for Meta Business / Tech Provider verification.
2. **DB Migration (`src/migrations.js` + `src/schema.sql`):**
   * Add `whatsapp_accounts` table (`clinic_id, waba_id, phone_number_id, display_phone, access_token_enc, connected_at`).
   * Add `clinic_templates` table (`clinic_id, template_name, lang, meta_id, status`).
3. **Cloud API Adapter (`src/lib/whatsapp/cloud.js`):**
   * Implement `sendTemplate()` and `sendFreeText()` using Meta Graph API `v21.0`.
   * Implement `syncTemplates(clinicId)` to auto-submit the 5–6 templates on connection.
4. **Embedded Signup + Webhook (`src/routes/whatsapp.js`):**
   * Add "Connect WhatsApp" button in Settings / Onboarding.
   * Add `GET/POST /webhooks/whatsapp` to route inbound messages by `phone_number_id`.
5. **Upgrade `src/services/receptionist.js`:**
   * Add `@google/genai` (or direct `fetch` to Gemini API) with `gemini-3.1-flash-lite` / `gemini-3.5-flash-lite`.
   * Wire the 4 tools (`get_clinic_info`, `get_available_slots`, `book_or_reschedule_appointment`, `alert_dentist_urgent`).
   * Enforce the strict "no medical advice" system prompt + symptom alert.

### Phase 2: Close the Loop & Cut Setup Time (Priority 2)
6. **Weekly Owner ROI WhatsApp Digest:** Update `src/services/summaries.js` to send Monday 9 AM recovered-revenue summaries.
7. **Smart CSV Importer:** Build a 1-click Practo/Excel CSV mapper so onboarding takes < 1 hour.
8. **Auto-Generate Discover Sites:** Render Discover pages straight from onboarding DB fields.

### Phase 3: Prepaid AI Voice Backup (Priority 3 — When Clinics Load ₹1,000 Wallet)
9. **Wallet Ledger:** Add `voice_wallet_paise` + `voice_transactions` table and prepaid top-up UI.
10. **Exotel + Sarvam Integration:** Provision clinic Exophone (with TRAI DLT), connect `AgentStream` WebSocket to Sarvam Samvaad, and trigger from `scheduler.js` step 2 when WhatsApp gets no reply after 24 hours.
