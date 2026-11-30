# Svastha One — Detailed Implementation Plan

> **Last updated:** 30 Nov 2026 — Added: Owner dual-mode (Normal / Administrator), role-specific settings pages, landing page isolation, Odontogram section placeholder, rich sample data plan.

> **Scope of this document:** No code is written here. This is a plan of *what* to change, *why*, and *how* to think about each decision before a single line is touched.

> [!IMPORTANT]
> **The landing page folder (`Svastha_One_Landing_Page/`) is reference only.** It will be added to `.gitignore` in the main repo. Do not touch it during main app development. All canonical pricing lives in its `docs/` folder.

> [!NOTE]
> **The main app will have no public marketing landing page.** The `/` route is replaced with a single-section **Greeting & Onboarding Entry** (showing a setup hero on fresh installs, or a clinic-branded welcome + sign-in hero when logged out). The marketing site is a fully separate deployment.

---

## 0-A. Project Boundary Changes (Before Anything Else)

### 0-A.1 Landing Page Folder — Gitignore and Freeze

**What:** Add `Svastha_One_Landing_Page/` to the main repo's `.gitignore`.

**Why:** The landing page is a completely separate product — separate repo, separate deployment, separate tech stack (Next.js vs Node/Express). It lives inside the main project folder only as a convenience reference on the developer's machine. It should not be tracked, committed, or accidentally modified when working on the main app.

**What this means in practice:**
- `.gitignore` gets one new line: `Svastha_One_Landing_Page/`
- The folder stays on disk for local reference (prices, spec docs)
- No routes, no imports, no code in the main app touches anything inside that folder
- If the landing page needs updating, that is done in its own git repo

---

### 0-A.2 Replace the Main App's Public Landing Page (`/` route) with a Single-Section Greeting & Onboarding Entry

**What:** The `GET /` route in `src/routes/public.js` currently renders a full multi-section marketing website with pricing tables and sales copy. We are **removing the marketing landing page** and replacing `/` with a **single-section Hero / Greeting screen** tailored for a per-clinic software product (running as an Electron desktop app, web app, or mobile/PWA).

**Why:**
- The marketing website lives in its own separate repo (`Svastha_One_Landing_Page/`) and is deployed online only so clinics can discover and contact us.
- Once a clinic signs up, **we** (the Svastha team) deliver and custom-configure this app specifically for that clinic. Nobody finds the clinic's software via Google search, so a marketing landing page inside the app is pointless and creates pricing drift.
- At the same time, dropping a user straight onto a bare `/login` form feels cold — especially on a desktop Electron app or when our team is sitting with a clinic owner for first-time setup. A single-section greeting page gives a warm, intentional entry point without any marketing clutter.

**How `/` behaves (two distinct states, one clean hero section):**

| State | When it triggers | What the Hero Greeting shows | Primary Action |
|---|---|---|---|
| **State 1: First-Time Onboarding** | Fresh install — no clinic/owner setup completed yet | Warm setup greeting: *"Welcome to Svastha One — Let's configure your clinic."* Clean step preview (Clinic → Owner → Staff & Permissions → Hours). | **"Start Clinic Setup"** (opens the Onboarding Wizard) + subtle *"Already set up? Sign in"* link |
| **State 2: Returning / Logged Out** | Clinic is already configured, user is logged out | Clinic-personalized greeting: clinic logo, clinic name, time-of-day greeting (*"Good morning — Sunrise Dental"*), calm status line (*"Clinic workspace ready"*), and role-aware sign-in prompt. | **"Sign in to Clinic"** (goes to `/login`) + quick language toggle (`EN \| தமிழ்`) |
| **State 3: Already Logged In** | Valid staff session exists | No hero needed — automatically goes to `/app` (or `/p` for patient session). | Direct to workspace |

**Cross-Platform Fit (Electron, Web, Phone):**
- Because it is **one centered hero section** (no scrolling marketing sections, no footer walls), it scales cleanly:
  - **Electron Desktop / 27"+ Monitor:** Centered card/hero with generous whitespace, crisp typography, keyboard-friendly focus on the primary CTA.
  - **Tablet (Front Desk):** Touch-friendly buttons, instant visual clarity of which clinic is loaded.
  - **Phone / Mobile PWA:** Fits inside a single viewport (`100dvh`) with zero horizontal scroll.

**Why keep the clinic public site (`/[clinic-slug]`):** Patients click WhatsApp links that go to `[domain]/[clinic-slug]/p/...`. These patient-facing routes are essential for clinic operations and remain separate from `/`.

---

### 0-A.3 First-Time Onboarding Wizard (For the Svastha Setup Team)

**What it is:** A guided, multi-step setup flow launched from `/` (State 1) so that when we visit or onboard a clinic, we can configure the entire software for them cleanly in one sitting without touching raw database scripts or hunting across five different pages.

**Why:** Since we custom-build and configure each clinic's instance ourselves, setup speed and accuracy matter. Right now, setting up a clinic requires creating an owner, then logging in, going to Settings, going to Team, adding dentists/front desk, adding qualifications, and configuring hours separately. An onboarding wizard turns that into a predictable, error-proof 5-step flow.

**The 5 Steps:**
1. **Clinic Identity & Branding:** Clinic name, city, phone, address, logo upload, brand accent colour, default clinic language. *(Why: immediately personalizes the app to the clinic before anyone logs in.)*
2. **Plan & Module Selection:** Choose `Core`, `Retain`, or `Multi-Location` (+ Discover/Studio flags if enabled). *(Why: sets the exact feature gates the clinic paid for.)*
3. **Owner Account Creation:** Owner's full name, email, and password. *(Why: establishes the primary `['*']` account that controls Normal Mode and Administrator Mode.)*
4. **Staff Accounts & Role Permissions:** Add Dentists (name, qualification, State Dental Council Reg No., temporary password) and Front Desk staff (name, temporary password). Each role shows a clear summary of **View vs Edit** permissions (e.g., *"Dentist: can write medical records, approve education, view odontogram; cannot change billing or team"*), plus optional per-member capability toggles where applicable. *(Why: makes permission assignment transparent and prevents accidental over-privileging during setup.)*
5. **Hours, Reminders & Finish:** Opening hours, appointment slot length, reminder timing, post-op check-in hours, recall fee, and an optional toggle to load starter/demo data for staff training. Clicking **"Finish & Launch"** marks onboarding complete and signs straight into **Owner Administrator Mode** (with the setup checklist ready for final review).

**Security note:** Once onboarding is marked complete, the `/onboarding` route locks itself permanently so nobody can re-run first-time setup on a live clinic. Future structural changes happen inside **Owner Administrator Mode** (see A.2.6).

---

## 0. First: What "not up to the mark" Actually Means — The Diagnosis

Before prescribing fixes, let me name the exact problems found:

| Problem | Where it shows |
|---|---|
| **Role confusion** | The sidebar nav is role-filtered but there is no visual signal *telling* you which role you are or what you can/can't do — it just silently disappears things. Front desk staff hitting a 403 on a form they can see is a UX bug masquerading as a permissions bug. |
| **Outdated pricing on the main app** | `public.js` still shows the old Starter / Growth / Multi-Location plans (₹3,499 / ₹6,999 / ₹12,999+) and the old plan names. The landing page already uses the correct Core / Retain / Discover / Studio model with the right prices (₹4,999 / ₹5,499). These two repos are out of sync. |
| **No responsive layout beyond phone/desktop** | The app CSS is a fixed narrow layout that breaks on a 27-inch monitor (content floats in the middle, wastes space) and on small phones (no fluid adaptation below 480px). |
| **Language switching is completely absent** | There is a `lang` column per patient and templates in English, Hindi, and Tamil — but no way for a staff member or patient to switch the *UI language* during a session. |
| **No per-role Settings page** | Every role lands in `/app/settings` but sees nothing if they aren't the owner. Front desk and dentist have no place to change their own password, name, or preferences. |

---

## Part A — SaaS App Role Clarity Plan

### A.1 Role Identity Signal (Why: eliminating confusion at a glance)

**What it is:** A permanent, visible role badge in the sidebar footer showing the logged-in user's name, their role, and the clinic name.

**Currently:** The sidebar already shows `user.name` and `roleLabel` in the footer — but it is small, secondary text below the Sign out button. It is easy to miss and there is no colour distinction between roles.

**What to change:**
- Make the role label a coloured chip with a distinct colour per role:
  - `Owner` → primary teal chip (matches the main CTA colour)
  - `Dentist` → blue chip (clinical, calm)
  - `Front desk` → amber chip (operational, warm)
- The chip should appear in the topbar on mobile as well, so a staff member picking up a shared device always knows whose account is active.

**Why these colours:** They match the semantic meaning without hierarchy judgement — no role is "better", just different. The chips are purely informational.

---

### A.2 Owner — Full Role-Specific Experience

**Who they are:** The clinic proprietor. They are accountable for everything: revenue, compliance, staff, billing, and clinical outcomes. They often have multiple branches and need a business view, not a clinical one.

#### A.2.1 Owner Dashboard (`/app`)
**Currently:** The Today page shows the same layout to all roles, with a small setup checklist and a data-health alert that are `role === 'owner'` only — but hidden inline with no explanation when you are not an owner.

**Plan:**
- **Owner gets an explicit "Overview" section at the top of Today** with:
  - Recovered revenue this month (the number that justifies the subscription)
  - Open "Call today" count across the clinic
  - Data health status (whether treatments have upcoming sittings)
  - Setup checklist (only visible until all items are checked)
- Move the appointment schedule *below* the overview, not above it. The owner does not run the queue; they check the numbers.

**Why:** An owner opening the app first thing in the morning wants the business pulse, not a list of appointments at 9:15 AM. The current design puts the schedule first, burying the metrics.

#### A.2.2 Recall Rules — Full Management (Owner-Only)
**What it is:** The ability to create, rename, and pause/resume recall rules (e.g., "6-month cleaning, every 6 months").

**Currently:** The `/app/recalls` page shows the recall list to everyone with `calls` permission, but add/pause buttons are `role === 'owner'` only *inside the HTML*. However, the `POST /app/recalls` route guard uses `guard('settings')`, which is correct. The issue: front desk and dentist see the "Recalls" page and do not understand why the add/pause buttons are absent.

**Plan:**
- When a non-owner views `/app/recalls`, show a small info callout: *"Recall rules are managed by the clinic owner. Contact them to add or change recall schedules."*
- For the owner, the add-recall form should be more prominent — not a collapsed `<details>` element. It is a core configuration action, not an afterthought.

**Why recall rules are owner-only:** Recall intervals are a clinical and business policy decision. Changing "6 months" to "3 months" doubles outbound messages and costs money. It is a clinic-level decision, not a day-to-day operational one.

#### A.2.3 Team Management (`/app/team`) — Owner-Only
**What it is:** Add/deactivate staff, set roles, record qualifications and State Dental Council numbers.

**Currently:** Correctly owner-gated via `guard('settings')`. The issue is the form for qualification/council_reg fields is hidden for `front_desk` memberships — but the visual design doesn't explain why.

**Plan:**
- Add a table column showing "Can approve content?" for dentists with qualifications. This makes the connection between credentials and the Education library obvious to the owner.
- When adding a new team member, show a brief one-line tooltip explaining what each role can do (derived from the ROLES matrix). This prevents the owner from accidentally assigning the wrong role.

**Why:** Owners are non-technical. They need to know the consequence of a role assignment, not look it up.

#### A.2.4 Settings (`/app/settings`) — Restructured for Owner
**What it is:** Clinic profile, opening hours, reminder timing, plan switcher, audit log.

**Currently:** One flat form with everything mixed together. The plan switcher sits inside settings (a business action mixed with operational config).

**Plan — restructure into sections with clear purposes:**
1. **Clinic profile** — Name, phone, city, address, language. (Operational)
2. **Opening hours & appointment settings** — Hours grid, slot length. (Operational)
3. **Reminder & follow-up settings** — Reminder days, post-op hours, recall fee for revenue estimates. (Clinical policy, owner decides)
4. **Plan & billing** — Plan switcher, message quota, upgrade prompt. (Business — keep this separate so it is not buried)
5. **Activity log** — Audit trail. (Compliance — owner only)

**Why:** Mixing "what city is the clinic in" with "which plan are we on" with "what happened last week" in one flat form is cognitively overloaded. Separating them reduces errors.

#### A.2.5 All Locations (`/app/locations`) — Multi-Branch View
**Currently:** Only shown if `memberships.filter(m => m.role === 'owner').length > 1 || clinic.plan === 'multi'`. Correctly owner-only.

**Plan:**
- When an owner has only 1 clinic, still show a teaser section at the bottom of Settings: *"Running more than one clinic? Upgrade to Multi-Location to compare all branches in one view."* This creates a natural upsell path.
- The comparison table on `/app/locations` is currently dense. Add a no-show rate colour indicator (green < 10%, amber 10–20%, red > 20%) so the owner spots problems without reading numbers.

**Why:** Owners with one clinic today will grow to two. They should see the path forward without needing support.

---

### A.2.6 Owner Dual-Mode Toggle: Normal Mode ↔ Administrator Mode

**What it is:** The owner account has a persistent mode toggle — a toggle/switch visible at the top of their sidebar or header — allowing them to flip between two distinct experiences:

| Mode | Label | Who Uses It | Colour Signal |
|---|---|---|---|
| Normal Mode | 🏥 Clinic Mode | Owner during daily operations | Teal (same as now) |
| Administrator Mode | ⚙️ Admin Mode | Svastha team during setup / us visiting the clinic | Deep violet / indigo |

**Why this exists:**
When we (the Svastha team) do the initial setup for a clinic, we are configuring the product for them — uploading their logo, setting brand colours, writing their initial education articles, configuring their public mini-site, setting up their staff accounts. We do this *logged in as the owner account* because the owner account has `['*']` permissions. But right now, all of that configuration work is mixed in with the owner's day-to-day UI. The two modes separate "I am running my clinic today" from "we are setting this clinic up / making a change to its structure."

**Why a toggle rather than a separate login:** We do not want a separate "super-admin" login that the owner can stumble upon. The owner already trusts us with their account during setup. A clearly labelled toggle inside the owner account is simpler, more transparent, and does not require additional authentication infrastructure.

---

#### Normal Mode — What the Owner Sees

This is the default mode. Everything described in A.2.1–A.2.5 above applies here. It is the operational, day-to-day owner experience.

**Default landing:** Today Overview (business pulse — revenue, health, calls).

Sections visible in Normal Mode:
- Today overview
- Appointments
- Queue
- Patients
- Reports
- Recalls
- Messages
- Education (if on Retain/Discover plan)
- Team management
- Settings (clinic profile, hours, reminders, plan & billing)
- My settings (personal — see A.5)
- All Locations (if multi-branch)

---

#### Administrator Mode — What the Svastha Team Does

**Visual distinction:** When Administrator Mode is active, the sidebar gets a colour change (deep indigo/violet border or header), and a banner reads: *"You are in Administrator Mode. Changes here affect how the clinic app is built and presented."* This prevents the owner from accidentally landing here and changing things they should not.

**Default landing in Admin Mode:** A "Clinic Setup" overview page showing completion status of all setup tasks.

Sections and features visible only in (or most relevant during) Administrator Mode:

| Section | What it Does | Why Admin-Only |
|---|---|---|
| **Clinic Branding** | Upload clinic logo, set brand accent colour (from a fixed palette), set clinic tagline. | Branding is a setup action, not a daily operation. Owner should not randomly change their logo mid-month. |
| **Public Mini-Site Editor** | Edit the clinic's patient-facing public page (description, services offered, photos, opening hours for public display). Different from app settings. | A setup + periodic-update task. Presenting it in Normal Mode would clutter the owner's daily view. |
| **Education content (full manage)** | Full CRUD on education articles, approval workflow, publishing. | In Normal Mode, the owner sees education under a simplified view. In Admin Mode, they see the full edit/approve/publish pipeline as we set it up for them. |
| **WhatsApp Template Manager** | View which message templates are active, see template text in English/Tamil/Hindi, toggle on/off. | Templates are configured during setup. Owners do not change these daily. |
| **Staff Credential Verification Panel** | Quickly see which dentists have council reg numbers recorded vs missing. Badge warning if any are missing. | A setup-completion checklist item. Not needed after setup. |
| **Data Import / Initial Load** | Paste or upload a CSV of existing patients to bulk-onboard. | One-time action at setup. Must never be accidentally triggered after go-live. |
| **Clinic Setup Checklist** | A progress tracker of all setup tasks (logo ✅, staff added ✅, templates configured ✅, etc.) with a "Setup complete" confirmation that hides the checklist in Normal Mode. | Guides the Svastha team during setup. Once complete, the owner should never see it again. |
| **Plan & Billing (full)** | Full plan management including editing plan code in the DB, manually applying founding-offer discount, setting trial end date. | These are admin-level controls we manage on behalf of the clinic. The owner sees a read-only plan summary in Normal Mode. |
| **Locations Manager (create/delete)** | Add a new location, delete a location (with data-protection warning), assign staff to locations. | Adding/removing locations is an infrastructure change, not a daily operation. |

> [!WARNING]
> **Data Import and Location deletion are destructive or irreversible actions.** They must only appear in Administrator Mode, and each must have a confirmation step with the clinic name typed in (similar to GitHub's repo-delete confirmation). Never show these in Normal Mode.

**How the toggle works:**
- A mode toggle switch in the sidebar header (above the nav items) with label "Clinic Mode / Admin Mode"
- State stored in the owner's session (not a cookie — it resets on logout so the owner always starts in Normal Mode)
- When Admin Mode is active: sidebar header turns indigo, a banner appears at the top of every page, and the extra admin nav items appear
- When Normal Mode is active: standard teal sidebar, no banner, admin-only nav items are hidden

**Why session storage (not cookie) for mode:** We want the owner to always start in Normal Mode when they log in fresh. If the mode were stored in a cookie, an owner could accidentally be in Admin Mode without realising it after a previous setup session.

---

### A.3 Dentist — Full Role-Specific Experience

**Who they are:** The clinical professional. Their primary concerns are: today's patients, treatment quality, clinical documentation, and educational content. They should not be distracted by billing, team management, or message operations.

#### A.3.1 Dentist's Today View (`/app`)
**Currently:** Same layout as everyone else — appointments, call-today, recovered revenue.

**Plan — Dentist's Today should be clinically framed:**
- **Chairside section at top:** Today's appointments with patient names, treatment context (which sitting, what procedure), and quick-access to the patient record.
- **Post-op flags prominently** — patients who replied "2" to the check-in are the dentist's priority. They are currently mixed into the "Call today" list that the front desk also sees.
- **Treatments needing a date** — the dentist is the one who sets next sitting dates. A small widget showing "X active treatments have no next sitting scheduled" with a direct link to those treatments.
- Remove the "Recovered revenue" stat from the dentist's Today view. Revenue is not the dentist's KPI in the daily view (they can still see it in Reports).

**Why:** A dentist opening the app between patients needs clinical information fast. Revenue dashboards are distracting and irrelevant to patient care decisions.

#### A.3.2 Medical Records (`records` permission)
**What it is:** Write prescriptions, notes, reports; upload X-rays and images; delete records.

**Currently:** The patient record page renders all record forms for everyone who can view the patient (including front desk), but the `POST` endpoints reject non-`records` users with a 403. This means a front desk staff member sees the form, fills it out, submits, and gets an error.

**Plan — fix the UI/permission mismatch:**
- The prescription/note form, upload form, and delete button must only be **rendered** for roles with `records` permission (`dentist` and `owner`).
- For `front_desk` viewing a patient record, those sections should be replaced with a read-only view: *"Records are added by the clinic's dentist."*
- The read-only list of existing documents remains visible to front desk (they need to know a prescription was written, to tell the patient).
- The "Open" link for existing documents stays accessible to front desk — they need it to verify documents exist and show patients. Only the **create** forms and **delete** button are removed.

**Why:** Showing forms that reject input is a broken UX. It confuses staff and creates support noise. The records list being visible to front desk is intentional — they handle patient questions like "where is my prescription?" — but writing records is a clinical act.

#### A.3.3 Education Content (`/app/content`) — Dentist as Clinical Gatekeeper
**What it is:** Draft, edit, and approve educational articles for the clinic's public website.

**Currently:** Both `owner` and `dentist` can access this (requires `content` permission + `growth` plan). Only those with a saved `qualification` in their membership can approve. The approval form shows "Only a dentist or the owner with a recorded qualification can approve" if the qualification is missing.

**Plan:**
- **Dentist's view is the primary view.** The dentist's `/app/content` should frame this as: *"These articles appear on your clinic's public website. Each one must be clinically accurate — your approval makes it live."*
- Add a notification badge on the "Education" nav item when there are draft articles waiting for dentist approval (currently there is a badge only on "Call today").
- When the dentist lacks a qualification, show a specific actionable message: *"Ask the clinic owner to add your qualification in Team settings. You need it to approve articles."*

**Why:** The compliance model depends on a qualified dentist approving clinical content. Making this responsibility visible and actionable to the dentist — rather than burying it in settings — is essential for the product to be legally defensible.

#### A.3.4 Reports (`/app/reports`) — Add Clinical Lens
**Currently:** Dentist has `reports` permission and can see all reports including recovered revenue, treatment completion, and no-show rates.

**Plan — no change to access, but add a clinical framing:**
- For the dentist, add a "Treatment quality" lens:
  - **Treatment completion rate** (already there, make it more prominent for the dentist)
  - **Post-op flag rate** (what % of procedures triggered a pain/swelling reply)
- These are quality indicators, not just business metrics.

**Why:** A dentist reviewing reports should see clinical quality signals, not just revenue. This aligns the product with how dentists think.

---

#### A.3.5 Odontogram — 3D Interactive Tooth Chart (Section Placeholder)

**What it is:** A visual, interactive chart of a patient's full set of teeth (the dental formula — 32 adult teeth, or 20 primary teeth) rendered in 3D, allowing the dentist to click on individual teeth to view or annotate their condition.

**Standard dental notation used:** FDI World Dental Federation notation (e.g., tooth 11 = upper-right central incisor). This is the international standard used in India.

**Where it lives:** Inside the individual patient record page (`/app/patients/:id`), as a dedicated **"Tooth Chart"** tab (alongside existing tabs like Records, Treatments, Documents).

**What the section will show (placeholder stage):**
- A 3D rendering area (placeholder box with the label: *"Interactive tooth chart — coming soon"*) showing the arch diagram
- A simple condition legend (Healthy / Filled / Crown / Missing / RCT Needed / Extracted) with colour-coded teeth
- A note: *"Click any tooth to view or add condition notes"* (non-functional in placeholder)
- Sample data pre-populated showing a few teeth marked with example conditions (Filled: 16, 26 | Missing: 48 | Crown: 36)

**Why in the Dentist view specifically:**
- The odontogram is a **clinical documentation tool** — it records the structural condition of each tooth
- The dentist is the only one who diagnoses, documents tooth conditions, and plans treatment per tooth
- Front desk sees the patient record but has no clinical training to interpret or annotate tooth conditions
- Owner can view it (they have all permissions) but it is clinically owned by the dentist

**Why a placeholder now:**
- 3D tooth rendering requires a dedicated 3D library (e.g., Three.js, Babylon.js, or a dental-specific library like `dental-chart`)
- The visual design and interaction model need to be specced separately before implementation
- Adding the section now means the tab, the route, the DB schema (a `tooth_conditions` table), and the layout slot are all in place — the 3D engine drops in later without restructuring the whole page

**Future implementation notes (for when this is built):**
- DB table: `tooth_conditions (id, treatment_id or patient_id, tooth_code TEXT, condition TEXT, notes TEXT, recorded_at, recorded_by)`
- Each condition annotation is linked to the dentist who recorded it and the date
- Conditions are **not editable by front desk** — same `records` permission gate as prescriptions
- The 3D model should support both adult and paediatric dental formula (toggle)
- Touch-friendly — dentists may use a tablet chairside

---

### A.4 Front Desk — Full Role-Specific Experience

**Who they are:** The receptionist. Their day is: booking patients, checking them in, moving them through the queue, calling non-responders, and managing patient onboarding and consent. They are operationally focused and have no clinical or administrative authority.

#### A.4.1 Front Desk Today View
**Currently:** Same page as everyone. The "Recovered revenue" stat appears.

**Plan — Front Desk Today should be operationally framed:**
- **Queue status** at the top: Who is booked today, who has arrived, who is in consult.
- **Call today count** prominently — this is their primary action item.
- Remove "Recovered revenue" from the front desk's Today stats. Replace with:
  - "Patients without WhatsApp consent" — number of patients who cannot receive reminders. This is actionable for front desk (they can record consent when patients arrive).
  - "New patients this week" — a simple operational metric.

**Why:** Recovered revenue is a business metric the owner tracks. For front desk, it has no actionable meaning — they cannot change it. Showing it creates noise. Showing "patients without WhatsApp consent" is actionable: when a patient arrives, the front desk can ask them to consent.

#### A.4.2 Patient Records — Read-Only Fix (UI/Permission Mismatch)
See A.3.2 above. The same fix applies here — do not render write forms to front desk.

#### A.4.3 Messages (`/app/messages`) — Front Desk Only
**Currently:** Front desk has `messages` permission; dentist does not. This is correct.

**Plan — clarify the purpose in UI:**
- Add an explanatory header: *"This log shows every WhatsApp message sent or received by this clinic. All outgoing messages are about the patient's own care — appointments, reminders, and follow-ups. No promotional messages are sent."*
- The WhatsApp quota meter should warn earlier at 70% (currently 85%).
- In development, the "Simulate a patient reply" section should be clearly labelled: *"[Development mode — not visible in production]"*.

**Why:** Front desk staff need to understand they are looking at a utility message log, not a marketing tool. This is important for compliance training.

#### A.4.4 Blocked Pages — Explicit Explanations
**Currently:** Items the role cannot access simply disappear from the sidebar. Navigating to a blocked URL shows a generic "Not available" error.

**Plan:**
- When front desk tries to access `/app/settings`: *"This page is for clinic owners. If you need to change clinic settings, ask [clinic name]'s owner."*
- When front desk or dentist accesses `/app/reports` (front desk blocked): *"Performance reports are available to the clinic owner and dentists."*

**Why:** A blank "Not available" error is confusing. A specific message tells staff who to ask and prevents repeated failed attempts.

---

### A.5 Personal Settings Page — Per-Role (New — All Roles)

**What it is:** A personal settings page at `/app/my-settings` for every logged-in staff member. This is entirely separate from `/app/settings` (which configures the *clinic*). This configures the *person*.

**Route:** `GET /app/my-settings` and `POST /app/my-settings` — accessible to all authenticated staff with no extra permission beyond `requireStaff`.

---

#### Owner's Settings Page

| Setting | Type | Why here |
|---|---|---|
| Change display name | Editable | Name appears in audit logs, sidebar |
| Change password | Editable (current + new + confirm) | Security — owner must be able to rotate their own password |
| Change email | Editable (requires current password) | Email is the login credential; most important for the owner |
| UI language preference | Toggle (EN / தமிழ்) | Personal preference, not clinic-wide |
| Current plan summary | Read-only view + link to full plan page | Quick reference — owner often checks "what plan am I on?" |
| Mode toggle default | Toggle (always start in Normal Mode / remember last mode) | Let the owner choose if they want Admin Mode to persist across logins (default: always Normal) |
| Notification preferences | Toggles for email summary, WhatsApp alerts | Owner may want daily summary emails |

**Why email change is owner-only in My Settings:** Email is the account login. Only the owner has an email login. Dentist and front desk log in via staff PIN or separate credential managed by the owner.

---

#### Dentist's Settings Page

| Setting | Type | Why here |
|---|---|---|
| Change display name | Editable | Name appears in patient records, prescription headers |
| Change password | Editable (current + new + confirm) | Security gap fix — currently no way for a dentist to change their own password |
| UI language preference | Toggle (EN / தமிழ்) | Personal preference |
| My qualification | Read-only | Dentist can see their own BDS/MDS credential on file. Editing requires the owner (prevents self-certification) |
| State Dental Council Reg No. | Read-only | Same rationale |
| Prescription signature line | Editable | The text that appears at the bottom of printed prescriptions: "Dr. [Name], [Qualification], Reg No. [X]". Dentist can personalise format. |
| Default procedure notes | Editable (pre-fill templates) | Dentist can set their own default post-op instruction text so they do not retype it for every RCT/extraction |

**Why dentists get prescription signature control:** The printed prescription header is a clinical document. The dentist is responsible for its accuracy. Letting them control their own signature line (within what the owner has recorded) is correct — it is their professional identity.

---

#### Front Desk's Settings Page

| Setting | Type | Why here |
|---|---|---|
| Change display name | Editable | Name appears in audit logs, message logs |
| Change password | Editable (current + new + confirm) | Security gap fix |
| UI language preference | Toggle (EN / தமிழ்) | Personal preference |
| WhatsApp message send confirmation | Toggle (ON/OFF) | Option to show a confirmation prompt before sending a manual WhatsApp message (prevents accidental sends) |
| Queue view default | Toggle (Kanban / List) | Front desk may prefer the list view of the queue over the kanban board on their specific workstation |
| Notification sound | Toggle (ON/OFF) | For clinics where the front desk computer makes sounds when a patient checks in via QR code |

**Why front desk gets fewer settings than dentist/owner:** Their role is operational — they do not have credentials to display, they do not generate clinical documents. Their personalisation needs are interface preferences, not professional identity settings.

---

**Why all roles need a personal settings page at all:**
Currently there is zero way for a dentist or front desk staff member to change their own password. The owner has to do it for them via the Team page's "temporary password" field. This is a **security gap** — a staff member who suspects their password is compromised cannot act without involving their employer. Every role must own their own credentials.

---

## Part B — Landing Page / Main App Sync Plan

### B.1 The Sync Problem

| Field | Main App (`public.js`) | Landing Page (correct) |
|---|---|---|
| Plan names | Starter, Growth, Multi-Location | Core, Retain, Discover, Studio |
| Prices shown | ₹3,499 / ₹6,999 / ₹12,999+ | ₹4,999 / ₹5,499 (Core/Retain) |
| Number of plans | 3 flat | 2 main + 2 add-ons |
| Multi-branch pricing | Not mentioned | Tiered (1st/2nd/3rd+ branch) |
| GST shown? | No | Yes (always before GST + with GST) |
| Founding offer | No | Yes (10 spots) |

### B.2 How the Main App Syncs with the Landing Page

Since the main app no longer hosts a public marketing landing page at `/` (see `0-A.2`), the sync happens in two places instead:

1. **Owner's Plan & Billing view (`/app/settings` + Admin Mode):**
   - Replace old plan names (`Starter`, `Growth`) and prices (`₹3,499`, `₹6,999`, `₹12,999+`) with the canonical plans: **Core (₹4,999/mo before GST | ₹5,899 with 18% GST)**, **Retain (₹5,499/mo before GST | ₹6,489 with 18% GST)**, plus **Discover** and **Studio** add-on indicators where applicable.
   - Always display prices **before GST and with 18% GST** ("No drip pricing" rule).
   - Show multi-branch pricing notes (2nd branch discounted) and founding-offer status where applicable.
2. **Onboarding Wizard (Step 2 — Plan & Module Selection):**
   - Uses the exact same canonical plan names (`Core`, `Retain`, `Multi-Location`) and descriptions as the landing page so what the clinic bought matches what we configure during setup.

**Why sync matters:** A clinic owner who read the external landing page and then looks at their Plan & Billing screen inside the app will distrust both if the names or prices differ. The landing page docs remain the single source of truth.

### B.3 Database Plan Name Migration

**The complication:** The database uses `plan IN ('starter', 'growth', 'multi')`. Marketing names are now "Core" and "Retain".

**Resolution:**
- Database internal codes become `core`, `retain`, `multi`.
- Migrate existing rows: `starter` → `core`, `growth` → `retain`.
- Update the `CHECK` constraint in schema.
- Update all JS string comparisons in route handlers and layout code.
- Update `planAllows()` in `layout.js`.

**Why do this now:** Every time staff sees "Starter plan" in the UI while the landing page says "Core plan", it erodes trust and creates support tickets.

---

## Part C — Global App Changes

### C.1 Responsive Design for All Screen Sizes

**Three breakpoint tiers:**

#### Phone (< 768px) — partially done, gaps to fix:
- **Tables** (`tablewrap`): add horizontal scroll, or convert to card lists on mobile.
- **Queue kanban**: replace 4-column layout with a tab bar (Expected / Waiting / In consult / Done) on mobile.
- **Form grids**: set `min-width: 0` on grid children to prevent overflow at 360px.

#### Tablet (768px–1200px):
- **Sidebar**: collapse to icon-only (icons + tooltips) at 768–1024px to give more content space.
- **Two-column layouts** (`two-col`): stay two-column; they currently collapse to one too early.

#### Large screens (> 1600px) — the main gap:
- **App shell max-width**: expand to use more screen. Currently looks like a mobile app on a big monitor.
- **Sidebar**: wider (240px instead of ~200px) on large screens.
- **Stats row**: show 5–6 cards on Today instead of 4.
- **Very large (> 2560px)**: add `max-width: 1800px` container centred on screen.

**Why these matter:** Owners have desks with big monitors. Dentists check on phones between patients. Front desk may use a mounted tablet. All three are real, frequent usage patterns.

---

### C.2 Tamil/English Language Cycling

**Two separate concerns (do not conflate):**
1. **UI language** — what text the staff dashboard and patient PWA show.
2. **WhatsApp message language** — per-patient, already works.

**Plan for UI language:**

#### For Staff (`/app`):
- Language toggle in sidebar footer (and in `/app/my-settings`): "EN | தமிழ்"
- Stored in a cookie (`sv_ui_lang`) or session.
- Server reads `req.cookies.sv_ui_lang`, passes it to `staffPage()`.
- All string literals extracted into `lib/i18n.js` keyed by string ID and language code.
- Initially: English and Tamil only.

#### For Patients (`/p`):
- Same `sv_ui_lang` cookie mechanism.
- UI language toggle in the patient's Privacy tab.

**What is NOT changing:** WhatsApp template language (stays per-patient in the `lang` column). The UI language and message language are independent.

**Where Tamil strings come from:** Tamil copy must be reviewed by native speakers before launch (the blueprint says this explicitly). So:
- Phase 1: Extract all strings into `lib/i18n.js`. No visible change to English users.
- Phase 2: Add Tamil translations after native speaker review.
- **Do not launch Tamil UI before review.**

**Why English + Tamil first:** The blueprint names Tamil as the first regional language for launch.

---

### C.3 Personal Settings Page
Fully covered in A.5. This is the same change requested in item (c) of your list.

---

## Part D — Rich Sample Data Plan (`npm run reset` / Seed Data)

**Why we need comprehensive sample data:**
Right now, the seed data is minimal (1 demo clinic, 1 owner, 1 dentist, 1 front desk). That is not enough to visually verify every role, plan tier, multi-branch layout, or edge case. Before deploying to real clinics, we need dense, realistic sample data covering **every** scenario so we can test and demo the entire app without manual data entry.

### D.1 Multi-Tenant & Multi-Clinic Ownership Scenarios

| Demo Account Set | Clinics Owned | Staff Linked | Plan Tier | What It Tests |
|---|---|---|---|---|
| **Set 1: Single-Clinic Owner** | 1 clinic (*e.g., Kaveri Dental Care, Trichy*) | 1 Owner, 1 Dentist (qualified), 1 Front Desk | `core` | Standard single-branch Core workflow; verifies Retain features stay gated; verifies multi-location upsell teaser in Settings. |
| **Set 2: Two-Clinic Owner** | 2 clinics (*e.g., Sunrise Dental Main + Sunrise Anna Nagar*) | 1 Owner, **2 Dentists** (one with qualification + council reg, one *without* qualification yet), 2 Front Desk | `retain` | Multi-branch switching; Dentist gatekeeper warning when qualification is missing; Retain features (recalls, Call-today, post-op flags, Education drafts). |
| **Set 3: Three-Clinic Owner** | 3 clinics (*e.g., Metro Smile T.Nagar, Metro Smile Adyar, Metro Smile Velachery*) | 1 Owner, 3–4 Dentists across branches, 3 Front Desk | `multi` | `/app/locations` 3-branch comparison table with varied no-show rates (<10% green, 10–20% amber, >20% red) and different branch revenue levels. |

### D.2 Dense Operational & Clinical Sample Content (Per Clinic)

Every seeded clinic should have enough realistic records to fill all tables, charts, and edge-case widgets:

- **Patients (15–25 per clinic):** Mix of ages, genders, preferred languages (`en`, `ta`, `hi`), and WhatsApp consent states (including 3–5 patients *without* consent so Front Desk's "Patients without WhatsApp consent" card is populated).
- **Queue & Appointments (across today + past/upcoming weeks):** Patients distributed across all states (`booked`, `arrived`, `in_consult`, `done`, `no_show`) so the Queue Kanban/Tabs and Today schedule look alive immediately.
- **Treatments & Sitting Gaps:** Multi-sitting procedures (RCT, Crown, Scaling, Extraction, Implant) — including **2–3 active treatments missing a next sitting date** so Dentist's *"Treatments needing a date"* widget and Owner's *"Data health"* alert trigger naturally.
- **Medical Records & Odontogram Sample Data:** Prescriptions, clinical notes, sample uploaded attachments, plus **pre-populated Odontogram tooth conditions** (e.g., Filled: `16, 26` | Crown: `36` | Missing: `48` | RCT Needed: `14`) for the 3D Tooth Chart section.
- **Post-Op Check-Ins & Call-Today List:** At least 2–3 patients who replied `"2"` (pain/swelling flag) so Dentist's post-op priority section and Front Desk's Call-today badge are active.
- **Recalls & Messages:** Active recall rules (6-month cleaning, crown check), scheduled upcoming recalls, and a full WhatsApp message log (~72% quota used on one clinic to test the 70% quota warning).
- **Education Articles:** Mix of `published` articles and `draft` articles awaiting dentist approval (to test the Education notification badge).
- **Audit Log Entries:** Realistic recent actions across Owner, Dentist, and Front Desk so the Activity Log in Settings/Admin Mode has real history.

---

## Part E — Execution Order (Recommended Sequence)

### Phase 1: Project Boundary, Plan Sync & Correctness
1. Add `Svastha_One_Landing_Page/` to `.gitignore` and freeze it as reference-only
2. Database plan name migration (`starter→core`, `growth→retain`) + sync canonical plan names/pricing in Owner Plan & Billing
3. Replace `/` marketing landing page with the single-section **Greeting & Onboarding Entry** + First-Time Onboarding Wizard
4. Fix UI/permission mismatch — stop rendering write forms to front desk on patient records
5. Add coloured role badge in sidebar + topbar

### Phase 2: Role Experience & Owner Dual-Mode
6. Owner Dual-Mode toggle (**Clinic Mode ↔ Administrator Mode**) + Admin Mode sections (branding, mini-site, templates, import, checklist, locations create/delete)
7. Role-specific Today views (different stat cards and layout order per role)
8. Role-specific Personal Settings page `/app/my-settings` (Owner / Dentist / Front Desk)
9. Odontogram (3D Interactive Tooth Chart) section placeholder in Dentist's patient record view
10. Explicit 403 messages per role ("ask the owner", etc.)

### Phase 3: Rich Sample Data
11. Expand seed script (`npm run reset`) with 1-clinic, 2-clinic, and 3-clinic owner sets, multiple linked dentists, and dense clinical/operational/odontogram sample data

### Phase 4: Language & Responsive (can partially parallel Phase 2/3)
12. String extraction into `lib/i18n.js`
13. Responsive fixes — table scrolling, queue mobile tabs, 27"+ large-screen max-width, Electron/Web/Phone hero scaling
14. Tamil translations + UI toggle (after native speaker review)

### Phase 5: Polish
15. Dentist Education notification badge (drafts awaiting approval)
16. Owner multi-location upsell teaser in Settings
17. Final cross-check: prices, features, and promises match landing page docs

---

## Summary Access Matrix

| Feature | Owner (Clinic Mode) | Owner (Admin Mode) | Dentist | Front Desk | Reason |
|---|---|---|---|---|---|
| Greeting Page (`/`) & Onboarding | ✅ | ✅ Setup Wizard | ✅ Sign-in Greeting | ✅ Sign-in Greeting | Clean Electron/Web/Phone entry; setup team configures once |
| Today: Business overview (revenue, health) | ✅ Full | ✅ Setup Checklist | ❌ | ❌ | Revenue is an owner KPI; setup checklist is for initial build |
| Today: Post-op flags | ✅ | — | ✅ Prominent | ✅ | Dentist needs clinical context; front desk needs to call |
| Today: WhatsApp consent gaps | ✅ | — | ❌ | ✅ Prominent | Front desk records consent at reception |
| Write/delete medical records | ✅ | — | ✅ | ❌ View list only | Clinical documentation is a dentist responsibility |
| Odontogram (3D Tooth Chart) | ✅ View | — | ✅ Primary (Tooth Chart tab) | ❌ | Clinical tooth-level diagnosis and documentation |
| Approve education articles | ✅ (with qualification) | ✅ Full pipeline | ✅ (with qualification) | ❌ | Requires a qualified dental professional |
| Clinic Branding, Mini-Site, Templates, Data Import | ❌ Hidden | ✅ Full | ❌ | ❌ | Setup/build tasks separated from daily clinic operations |
| WhatsApp message log | ✅ | — | ❌ | ✅ | Front desk manages patient communication ops |
| Reports (revenue, completion) | ✅ | — | ✅ + clinical lens | ❌ | Dentist needs quality metrics; front desk does not act on revenue |
| Recall rules: manage | ✅ | ✅ | ❌ | ❌ | Policy decision; affects costs |
| Recall schedule: view | ✅ | — | ✅ | ✅ | All staff need to know what recalls are running |
| Team management | ✅ | ✅ + Credential check | ❌ | ❌ | Hiring and credentialing is an owner responsibility |
| Clinic settings (hours, reminders) | ✅ | ✅ | ❌ | ❌ | Operational policy that affects all staff and patients |
| Personal settings (`/app/my-settings`) | ✅ + Email, Plan, Mode default | ✅ | ✅ + Signature, Default notes, Read-only qual | ✅ + Queue view, Send confirm, Sound | Role-tailored personal preferences and credential security |
| All Locations dashboard | ✅ (multi-branch) | ✅ Create/Delete branches | ❌ | ❌ | Business view and branch structure, owner only |
| Data erasure (DPDP) | ✅ | ✅ | ❌ | ❌ | Highest-risk action; must be owner-authorised |
| UI language toggle (EN / தமிழ்) | ✅ | ✅ | ✅ | ✅ | All staff may prefer Tamil |

---

*This plan has no code. The next step is to review this complete plan, confirm any open questions (e.g., Tamil native reviewer, DB migration timing), and say when you are ready to start Phase 1.*
