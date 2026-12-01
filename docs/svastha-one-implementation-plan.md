# Svastha One — Detailed Implementation Plan

> **Last updated:** 30 Nov 2026 — Updated with: Separate `admin` account (breaking Admin out of Owner into 4 core clinic roles: `admin` / `owner` / `dentist` / `receptionist`), Owner clinical vs non-clinical (`is_dentist`) capability, Admin-only record deletion, No-show patient record tracking, In-house `lab` role + automated Lab Request → Result → Patient PDF workflow, Role-specific settings pages, Greeting & Onboarding Wizard, Odontogram placeholder, and rich sample data plan.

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
3. **Admin & Owner Account Creation:**
   - **Clinic Administrator (`admin`) account:** Dedicated Svastha setup/support account (separate from the clinic owner) used for structural setup, branding, data imports, and record deletion.
   - **Clinic Owner (`owner`) account:** Owner's full name, email, password, plus **"Is the Owner also a practising Dentist?" (`is_dentist`)** toggle. If checked, prompts for their BDS/MDS qualification and State Dental Council Reg No. *(Why: establishes separate `admin` and `owner` accounts from day one, and immediately handles dentist-owners vs non-clinical owners.)*
4. **Staff Accounts & Role Permissions:** Add **Dentists** (name, qualification, State Dental Council Reg No., temporary password), **Receptionists / Front Desk** (`front_desk`, temporary password), and optional **In-House Lab Assistants** (`lab`, temporary password — if the clinic has an internal lab). Each role shows a clear summary of **View vs Edit vs Delete** permissions (explicitly noting that **only `admin` can delete records**). *(Why: makes permission assignment transparent and prevents accidental over-privileging during setup.)*
5. **Hours, Reminders & Finish:** Opening hours, appointment slot length, reminder timing, post-op check-in hours, recall fee, and an optional toggle to load starter/demo data for staff training. Clicking **"Finish & Launch"** marks onboarding complete and signs straight into the **Admin Setup Checklist** for final review.

**Security note:** Once onboarding is marked complete, the `/onboarding` route locks itself permanently so nobody can re-run first-time setup on a live clinic. Future structural changes or record deletions happen via the separate **`admin` account** (see `A.0-Admin`).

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
- Make the role label a coloured chip with a distinct colour per role across all **5 clinic roles** (4 core roles: `admin`, `owner`, `dentist`, `receptionist`/`front_desk`, plus optional `lab` when the clinic has an in-house lab):
  - `Admin` → deep indigo/violet chip (system setup, branding, record deletion)
  - `Owner` → primary teal chip (clinic business & operations; shows `+ Dentist` sub-badge if `is_dentist = true`)
  - `Dentist` → blue chip (clinical, calm)
  - `Receptionist` (`front_desk`) → amber chip (operational, warm)
  - `Lab` (`lab`) → emerald/slate-green chip (diagnostic & lab workflow)
- The chip should appear in the topbar on mobile as well, so a staff member picking up a shared device always knows whose account is active.

**Why these colours:** They match the semantic meaning without hierarchy judgement — no role is "better", just different. The chips are purely informational and immediately distinguish `Admin` from `Owner` and clinical/lab staff.

---

### A.0-Admin — Separate Administrator (`admin`) Account (Broken Out From Owner)

**What it is:** A dedicated **`admin` role** with its own login credentials, completely separated from the `owner` account. Each clinic now has **4 core roles** (`admin`, `owner`, `dentist`, `receptionist` / `front_desk`), plus the optional `lab` role.

**Why break `admin` out from `owner`:**
- Previously, we considered a toggle inside the `owner` login. However, mixing Svastha's system/setup controls with the clinic owner's daily account creates real risk: an owner could accidentally toggle into Admin controls, alter branding/templates, overwrite imported data, or delete patient records.
- Separating `admin` into its own account means:
  - **Svastha team / Clinic Admin (`admin`)** handles custom clinic setup, branding, mini-site configuration, WhatsApp templates, initial data import, plan overrides, branch creation/deletion, and **all record deletions** (the *only* role allowed to delete records — see `A.6`).
  - **Clinic Owner (`owner`)** gets a clean, safe, business-focused account without destructive system controls.
  - **Audit trail clarity:** Every setup change or record deletion in the Activity Log is explicitly attributed to `admin`, never blurred with `owner` daily actions.

**What the `admin` Account Sees & Controls:**

| Section | What it Does | Why `admin`-Only |
|---|---|---|
| **Clinic Setup Checklist** | Progress tracker of all onboarding tasks (logo ✅, staff added ✅, templates configured ✅, etc.). | Guides the Svastha setup team during build/onboarding. |
| **Clinic Branding & Mini-Site Editor** | Upload clinic logo, set accent colour, edit clinic public mini-site description, services, photos. | Setup/build configuration — owners should not accidentally break their site mid-month. |
| **WhatsApp Template Manager** | Inspect and toggle active templates in English/Tamil/Hindi. | Configured during setup; prevents accidental template edits. |
| **Staff Credential Verification** | Audit which dentists have Council Reg No. recorded vs missing. | Compliance verification during setup. |
| **Data Import / Initial Load** | Bulk CSV patient import during onboarding. | One-time action; must never be triggered casually by clinic staff. |
| **Plan & Billing (Full Override)** | Set plan code (`core`, `retain`, `multi`), apply founding-offer discount, adjust trial dates. | Svastha-managed commercial controls. |
| **Locations Manager (Create/Delete)** | Add or delete clinic branches (requires typing clinic name to confirm). | Structural/destructive change. |
| **Record Deletion Authority** | The **only** role that sees Delete buttons on patient records, prescriptions, documents, lab results, and appointments (with mandatory reason + audit log). | Enforces `A.6` (zero accidental or unauthorized clinical deletions). |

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

### A.2.6 Owner as a Dentist vs Non-Clinical Owner (`is_dentist` Capability)

**The problem:** In many clinics, the clinic **owner is also a practising dentist** (e.g., Dr. Priya owns the clinic and treats patients daily). In other clinics (multi-branch or investor-owned), the **owner is not a dentist** at all. Treating every owner identically either blocks a dentist-owner from writing prescriptions/odontograms, or illegally/dangerously lets a non-dentist owner write clinical records and approve medical education content.

**Plan — add an `is_dentist` capability flag on the Owner's membership:**
- Each `owner` membership has `is_dentist` (`true` / `false`), set during onboarding or by `admin` in Team/Credential settings.
- **When `owner` has `is_dentist = true` (Practising Dentist-Owner):**
  - They see a clean workspace switcher (**Business View / Chairside View**) or combined nav so they can run the business *and* treat patients under one login.
  - Clinical permissions unlocked: Write/edit prescriptions & clinical notes, use the **Odontogram (3D Tooth Chart)**, send **Lab Requests**, and approve Education articles (provided their `qualification` + `council_reg` are recorded).
  - Sidebar badge shows `Owner + Dentist`.
- **When `owner` has `is_dentist = false` (Non-Clinical Owner):**
  - They see **business, operations, reports, team, recalls, messages, and settings** — plus read-only visibility into patient visit timelines, no-show counts, and lab status.
  - Clinical write actions (writing prescriptions, annotating Odontogram teeth, ordering lab tests, approving clinical education articles) are **hidden/disabled** with a clear message: *"Clinical actions require a Dentist profile."*

**Why this is the cleanest solution:** One `owner` role with a verified `is_dentist` flag avoids creating duplicate accounts for a solo practitioner, while strictly protecting clinical compliance when the owner is a business-only proprietor.

---

### A.2.7 No-Show Patient Record Tracking (Clinic-Wide → Owner Visibility)

**What it is:** Full lifecycle tracking whenever a booked patient does **not show up** for their appointment (`no_show`).

**Why:** Previously, a missed appointment just sat as `no_show` in the appointment table without updating the patient's permanent record or surfacing clearly to the owner. For a clinic owner, repeat no-shows waste chair time and hide lost revenue.

**How it works across roles:**
1. **Receptionist (`front_desk`) marks `No-Show`:** On Today/Queue/Appointments, marking a patient as `no_show` (with an optional reason like *"Unreachable"* or *"Reschedule requested"*) automatically:
   - Appends a permanent **`No-Show` event** to that patient's medical/visit timeline (cannot be deleted except by `admin`).
   - Increments the patient's visible **`No-Show Count`** badge (e.g., `2 no-shows`).
   - Adds the patient to **Call Today** (if Retain plan) so Receptionist follows up to rebook.
2. **Dentist sees context:** On the patient record, the dentist sees the patient's no-show history so they know if a multi-sitting treatment (like an RCT) is slipping.
3. **Owner sees the business impact:**
   - **Owner's Today Overview** shows today's **No-Shows** count alongside Recovered Revenue.
   - **Reports (`/app/reports`)** includes a dedicated **No-Show Breakdown**: overall no-show rate, no-shows by branch, no-shows by dentist, and a **"Repeat No-Show Patients (2+)"** list so the owner can spot patterns and enforce booking policies (e.g., confirmation calls).
   - **All Locations (`/app/locations`)** highlights branch no-show rates with colour thresholds (green < 10%, amber 10–20%, red > 20%).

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

#### A.3.2 Medical Records (`records` permission — No Delete)
**What it is:** Write prescriptions, notes, reports; upload X-rays and images.

**Currently:** The patient record page renders all record forms for everyone who can view the patient (including front desk), but the `POST` endpoints reject non-`records` users with a 403. Also, dentists/owners currently see a delete button on records.

**Plan — fix the UI/permission mismatch & enforce Admin-only deletion:**
- The prescription/note form and upload form must only be **rendered** for roles with clinical record-writing permission (`dentist`, or `owner` with `is_dentist = true`).
- **Remove the Delete button for Dentists, Owners, Receptionists, and Lab.** If a dentist makes a mistake on a note or prescription, they can **add an Addendum / Correction note** (preserving the original record) or flag it for `admin` deletion. Only **`admin`** can permanently delete records (see `A.6`).
- For `front_desk` (Receptionist) viewing a patient record, write sections should be replaced with a read-only view: *"Records are added by the clinic's dentist."*
- The read-only list of existing documents and lab reports remains visible to Receptionist (they need to know a prescription or lab report is ready to hand over/print for the patient).

**Why:** Showing forms that reject input is a broken UX, and allowing non-admin staff to delete clinical records creates medical-legal and DPDP compliance risk.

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

#### A.3.6 Sending Lab Requests (Dentist → In-House Lab)

**What it is:** A structured **"Request Lab Test"** action directly inside the patient's record (`/app/patients/:id`), available to `dentist` (and `owner` with `is_dentist = true`).

**How it prevents mismatches:**
- The dentist clicks **"Send to Lab"** *from inside the patient's record*, so `patient_id`, patient name, age/phone, and `dentist_id` are **automatically bound** — the dentist never types a patient name manually.
- The dentist selects the **Test / Work Type** (e.g., *IOPA X-Ray, OPG, CBCT, Blood Sugar / HbA1c, Crown Shade & Impression, Biopsy*, or custom), optional **FDI Tooth Code** (e.g., `36`), urgency (`Routine` / `Urgent`), and clinical instructions.
- The system generates a unique **Lab Order ID** (e.g., `LAB-2026-0042`) and routes it immediately to the clinic's `lab` queue (see `A.5`).

**Why:** Eliminates handwritten paper slips, wrong-patient mix-ups, and lost test results.

---

#### A.3.7 Digital & Hybrid Treatment Consent Forms (Digital Sign + Print/Upload Scan)

**What it is:** A **Digital Consent Form** is an electronic document through which a patient gives permission to a dentist to perform a particular treatment after understanding its **risks, benefits, and alternatives**. Instead of relying only on paper, the patient can sign digitally on a mobile phone or tablet — **or** sign a downloaded/printed copy that staff scan and upload back into the app.

**Why support both paths (Hybrid Workflow):**
- Many patients and chairside workflows prefer fast digital signing on a tablet or the patient's own phone.
- At the same time, some older patients, complex surgical cases, or clinics without a spare tablet still prefer a physical paper signature. Supporting **both** digital signing and printable download + scanned upload ensures zero friction in any real clinic.

**Where it lives:** Inside the individual patient record (`/app/patients/:id`) as a **"Consent Forms"** section/tab (linked to the specific treatment/procedure), and in the Patient Portal (`/p`) when sent to the patient's phone.

**How Both Signing Paths Work:**

1. **Creation (`dentist`, or `owner` with `is_dentist = true`):**
   - Dentist clicks **"New Treatment Consent"** on the patient's record and selects a procedure template (e.g., *Root Canal Treatment, Tooth Extraction, Dental Implant, Crown & Bridge, Orthodontic Treatment*, or custom) in English or Tamil.
   - The form pre-fills Clinic Name, Patient Name/ID, Dentist Name + Qualification, Procedure Name, and clear plain-language **Risks, Benefits, and Alternatives**.

2. **Path A — Digital Signature (Phone or Tablet):**
   - **Chairside Tablet / Kiosk:** Dentist (or Receptionist) opens **"Sign on This Device"**, hands the tablet/screen to the patient, patient checks *"I have understood the risks, benefits, and alternatives"*, draws their signature on the touch signature pad, and taps **Confirm & Sign**.
   - **Patient's Own Mobile Phone:** System generates a secure one-time link / QR code (or sends via WhatsApp if consented) to `/p/consent/:token`. The patient reviews the risks/benefits/alternatives on their phone and signs digitally.
   - **Result:** System captures the signature image + timestamp + signing method (`digital_tablet` / `digital_phone`), locks the consent form, and generates a **Signed Consent PDF** stored permanently in the patient's record.

3. **Path B — Download Ready Document, Sign on Paper & Upload Scan:**
   - Dentist or Receptionist clicks **"Download Printable Consent PDF"** to get a clean, clinic-branded, ready-to-sign document pre-filled with the patient's details, procedure, risks/benefits/alternatives, and signature/date lines.
   - Patient signs the printed paper copy physically.
   - **Receptionist or Dentist** clicks **"Upload Signed Scan"** on that exact consent record and uploads the scanned PDF or photo.
   - **Result:** System attaches the scanned file to that consent record, marks status as `signed_paper_uploaded`, logs who uploaded it and when, and locks it in the patient's record.

**Role & Compliance Rules:**
- **Who creates/selects treatment consent:** `dentist` (or `owner` with `is_dentist = true`) — explaining clinical risks, benefits, and alternatives is a clinical duty.
- **Who can hand over / print / send phone link / upload scanned paper copy:** `dentist` and `receptionist` (`front_desk`).
- **Who can view signed consent PDFs:** `dentist`, `owner`, `receptionist`, and **Patient** (in `/p` Patient Portal).
- **Who can delete a signed consent form:** **Only `admin`** (per `A.6`). If a form was drafted for the wrong procedure *before* signing, it can be marked `voided`; once signed, it is immutable to clinic staff.

**Data model notes (for implementation):**
- New table: `consent_forms (id, clinic_id, patient_id, treatment_id, dentist_id, template_key, title, risks_text, benefits_text, alternatives_text, lang, status ['pending'|'signed_digital'|'signed_paper_uploaded'|'voided'], sign_method, signature_data_path, pdf_doc_id, signed_at, uploaded_by, created_at)`

---

### A.4 Receptionist / Front Desk (`front_desk`) — Full Role-Specific Experience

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

### A.5 In-House Lab Assistant (`lab`) — Full Role-Specific Experience & Lab Flow

**Who they are:** The clinic's internal lab technician / diagnostic assistant (when the clinic has an in-house lab). Their job is to receive test/lab work requests from dentists, process them without mixing up patients, log the results in the database, and deliver the final report PDF.

**Why a dedicated `lab` role:**
- A lab assistant does **not** need access to clinic revenue, billing, team management, WhatsApp marketing/recall rules, or unrelated patient histories (least-privilege / DPDP compliance).
- Separating `lab` from `dentist` and `front_desk` gives them a clean, distraction-free **Lab Queue** focused strictly on active test orders.

#### End-to-End Lab Workflow (Zero Mismatch Design)

| Stage | Who Acts | What Happens |
|---|---|---|
| **1. Order Created** | `dentist` (or `owner` with `is_dentist = true`) | Dentist clicks **"Send to Lab"** inside `/app/patients/:id`. Patient ID, Name, Phone, Dentist ID, Test Type, optional Tooth Code, and Urgency are bound automatically into a unique **Lab Order ID** (e.g., `LAB-2026-0042`). |
| **2. Lab Queue** | `lab` | The Lab Dashboard (`/app/lab`) shows incoming orders sorted by Urgency (`Urgent` first) and time, displaying **Order ID + Patient Name + Patient ID + Requesting Dentist + Test Type** prominently to prevent mix-ups. Status moves `requested` → `in_progress`. |
| **3. Result Logged & PDF Generated** | `lab` | Lab assistant enters structured findings/measurements and/or uploads scan/report files. Clicking **"Complete & Publish Result"** generates a clinic-branded **Lab Report PDF** (with Clinic Header, Order ID, Patient Name/ID, Test Type, Findings, Lab Assistant & Requesting Dentist names). |
| **4. Database + Multi-Role Visibility** | System | The result + PDF are saved permanently to the database (`lab_orders` + `documents` linked to `patient_id`) and become immediately visible to: **Dentist** (highlighted on Today & Patient Record), **Lab** (in Completed Orders), **Owner** (in Reports/Audit), **Receptionist** (to print/hand over if needed), and **Patient** (in `/p` Patient Portal). |
| **5. Automatic Patient Delivery** | System / Receptionist | If the patient has **WhatsApp consent**, the Lab Report PDF is sent automatically to the patient via WhatsApp (logged in `/app/messages`). If the patient does **not** have WhatsApp consent, Receptionist gets a **"Ready to Print / Hand Over"** indicator. |

**Data model notes (for implementation):**
- New table: `lab_orders (id, clinic_id, order_code, patient_id, dentist_id, test_type, tooth_code, urgency, instructions, status, result_summary, result_pdf_doc_id, completed_by, created_at, completed_at)`
- `lab` role permissions: `['lab', 'my-settings']` — can view/update `lab_orders` for their clinic and view minimal patient identifiers (`name`, `age`, `phone`, `order_code`), **cannot** view revenue, reports, team, settings, or delete anything.

---

### A.6 Global Record Deletion Policy (`admin`-Only)

**Hard Rule:** **No role except `admin`** (`owner`, `dentist`, `receptionist`/`front_desk`, `lab`) may delete patient profiles, medical records, prescriptions, uploaded X-rays/documents, lab orders/results, or appointments.

**Why:**
- Clinical & legal integrity: deleting a prescription, X-ray, lab result, or no-show trail breaks medical history and violates auditability.
- Prevents accidental data loss by busy clinic staff during daily operations.

**What other roles do instead of deleting:**
- **Dentist (or Dentist-Owner):** If a clinical note or prescription has an error, they add a timestamped **Correction / Addendum** note. The original stays intact.
- **Receptionist (`front_desk`):** Can mark an appointment as `cancelled` or `no_show`, never delete it.
- **Lab:** Can mark a bad sample as `rejected / re-collect needed` with a reason, never delete the order.
- **Owner:** Can deactivate staff or pause recall rules, never delete patient/clinical records.
- **Admin (`admin`):** Sees the Delete action (for duplicate test entries, DPDP erasure requests approved by the owner, or genuine data cleanup), protected by a confirmation prompt + mandatory reason logged in the Audit Log.

---

### A.7 Personal Settings Page — Per-Role (New — All 5 Roles)

**What it is:** A personal settings page at `/app/my-settings` for every logged-in staff member. This is entirely separate from `/app/settings` (which configures the *clinic*). This configures the *person*.

**Route:** `GET /app/my-settings` and `POST /app/my-settings` — accessible to all authenticated staff with no extra permission beyond `requireStaff`.

---

#### Admin's Settings Page

| Setting | Type | Why here |
|---|---|---|
| Change display name | Editable | Name appears in audit logs for setup & deletion actions |
| Change password | Editable (current + new + confirm) | Security — Svastha/clinic admin credential rotation |
| Change email | Editable (requires current password) | Admin login credential |
| UI language preference | Toggle (EN / தமிழ்) | Personal preference |
| Audit trail shortcut | Link to Deletion & Setup Audit Log | Quick access to verify admin-only actions |

---

#### Owner's Settings Page

| Setting | Type | Why here |
|---|---|---|
| Change display name | Editable | Name appears in audit logs, sidebar |
| Change password | Editable (current + new + confirm) | Security — owner must be able to rotate their own password |
| Change email | Editable (requires current password) | Email is the login credential |
| UI language preference | Toggle (EN / தமிழ்) | Personal preference, not clinic-wide |
| Current plan summary | Read-only view + link to full plan page | Quick reference — owner often checks "what plan am I on?" |
| Dentist profile status (`is_dentist`) | Read-only (shows qualification if `is_dentist = true`, plus signature/default notes if enabled) | Owner-dentists can customize their prescription signature just like a Dentist; editing qualification requires `admin` verification |
| Notification preferences | Toggles for email summary, WhatsApp alerts | Owner may want daily summary emails |

---

#### Dentist's Settings Page

| Setting | Type | Why here |
|---|---|---|
| Change display name | Editable | Name appears in patient records, prescription headers |
| Change password | Editable (current + new + confirm) | Security gap fix — currently no way for a dentist to change their own password |
| UI language preference | Toggle (EN / தமிழ்) | Personal preference |
| My qualification | Read-only | Dentist can see their own BDS/MDS credential on file. Editing requires `owner`/`admin` (prevents self-certification) |
| State Dental Council Reg No. | Read-only | Same rationale |
| Prescription signature line | Editable | The text that appears at the bottom of printed prescriptions: "Dr. [Name], [Qualification], Reg No. [X]". Dentist can personalise format. |
| Default procedure notes | Editable (pre-fill templates) | Dentist can set their own default post-op instruction text so they do not retype it for every RCT/extraction |

**Why dentists get prescription signature control:** The printed prescription header is a clinical document. The dentist is responsible for its accuracy. Letting them control their own signature line (within what is recorded) is correct — it is their professional identity.

---

#### Receptionist / Front Desk's Settings Page

| Setting | Type | Why here |
|---|---|---|
| Change display name | Editable | Name appears in audit logs, message logs |
| Change password | Editable (current + new + confirm) | Security gap fix |
| UI language preference | Toggle (EN / தமிழ்) | Personal preference |
| WhatsApp message send confirmation | Toggle (ON/OFF) | Option to show a confirmation prompt before sending a manual WhatsApp message (prevents accidental sends) |
| Queue view default | Toggle (Kanban / List) | Receptionist may prefer the list view of the queue over the kanban board on their specific workstation |
| Notification sound | Toggle (ON/OFF) | For clinics where the reception computer makes sounds when a patient checks in via QR code |

---

#### Lab Assistant's Settings Page

| Setting | Type | Why here |
|---|---|---|
| Change display name | Editable | Appears as "Completed by" on Lab Report PDFs and audit logs |
| Change password | Editable (current + new + confirm) | Security — every staff member owns their own password |
| UI language preference | Toggle (EN / தமிழ்) | Personal preference |
| Default lab report footer / signature | Editable | Displays technician name / lab bench label on generated Lab Report PDFs |
| New urgent order alert sound | Toggle (ON/OFF) | Alerts the lab workstation immediately when a dentist sends an `Urgent` lab request |

---

**Why all roles need a personal settings page at all:**
Currently there is zero way for a dentist, receptionist, or lab assistant to change their own password without involving the owner/admin. This is a **security gap** — every role must own their own credentials and interface preferences.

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
Fully covered in `A.7`. This is the same change requested in item (c) of your list.

---

## Part D — Rich Sample Data Plan (`npm run reset` / Seed Data)

**Why we need comprehensive sample data:**
Right now, the seed data is minimal (1 demo clinic, 1 owner, 1 dentist, 1 front desk). That is not enough to visually verify every role (`admin`, `owner` with `is_dentist` true/false, `dentist`, `receptionist`, `lab`), plan tier, multi-branch layout, no-show tracking, or lab PDF flow. Before deploying to real clinics, we need dense, realistic sample data covering **every** scenario.

### D.1 Multi-Tenant & Multi-Clinic Ownership Scenarios

| Demo Account Set | Clinics Owned | Staff Linked | Plan Tier | What It Tests |
|---|---|---|---|---|
| **Set 1: Single-Clinic Non-Dentist Owner** | 1 clinic (*e.g., Kaveri Dental Care, Trichy*) | 1 `admin`, 1 `owner` (`is_dentist = false`), 1 `dentist` (qualified), 1 `receptionist` (`front_desk`) | `core` | Single-branch Core workflow; verifies non-clinical owner cannot write prescriptions/odontograms; verifies multi-location upsell teaser in Settings. |
| **Set 2: Two-Clinic Dentist-Owner + In-House Lab** | 2 clinics (*e.g., Sunrise Dental Main + Sunrise Anna Nagar*) | 1 `admin`, 1 `owner` (`is_dentist = true`, BDS/MDS recorded), **2 `dentist`s** (one qualified, one missing qualification), 2 `receptionist`s, **1 `lab` assistant** | `retain` | Owner-as-dentist dual capability; multi-branch switching; Dentist gatekeeper warning when qualification is missing; Retain features (recalls, Call-today, post-op flags, Education drafts) + end-to-end Lab Request → Result PDF flow. |
| **Set 3: Three-Clinic Multi-Branch Owner** | 3 clinics (*e.g., Metro Smile T.Nagar, Metro Smile Adyar, Metro Smile Velachery*) | 1 `admin`, 1 `owner` (`is_dentist = false`), 3–4 `dentist`s across branches, 3 `receptionist`s, 1 `lab` assistant | `multi` | `/app/locations` 3-branch comparison table with varied no-show rates (<10% green, 10–20% amber, >20% red) and repeat no-show patient tracking. |

### D.2 Dense Operational, Clinical & Lab Sample Content (Per Clinic)

Every seeded clinic should have enough realistic records to fill all tables, charts, and edge-case widgets:

- **Patients (15–25 per clinic):** Mix of ages, genders, preferred languages (`en`, `ta`, `hi`), and WhatsApp consent states (including 3–5 patients *without* consent so Receptionist's "Patients without WhatsApp consent" card is populated, and lab PDFs trigger "Ready to Print" instead of WhatsApp send).
- **Queue, Appointments & No-Show Tracking:** Patients distributed across all states (`booked`, `arrived`, `in_consult`, `done`, `no_show`), including **2–3 repeat `no_show` patients** with permanent No-Show timeline entries so Owner's Today Overview, Reports No-Show Breakdown, and Locations colour thresholds are populated.
- **Treatments & Sitting Gaps:** Multi-sitting procedures (RCT, Crown, Scaling, Extraction, Implant) — including **2–3 active treatments missing a next sitting date** so Dentist's *"Treatments needing a date"* widget and Owner's *"Data health"* alert trigger naturally.
- **Medical Records, Odontogram & Consent Forms Sample Data:** Prescriptions, clinical notes (including an Addendum/Correction example), sample uploaded attachments, **pre-populated Odontogram tooth conditions** (e.g., Filled: `16, 26` | Crown: `36` | Missing: `48` | RCT Needed: `14`), and **sample Consent Forms** across all states (`pending` awaiting signature, `signed_digital` with generated PDF, and `signed_paper_uploaded` with attached scan).
- **In-House Lab Orders & Result PDFs (Sets 2 & 3):** Sample `lab_orders` across all statuses (`requested`, `in_progress`, `completed` with generated sample Lab Report PDFs attached to patient records, and 1 `Urgent` order) so Dentist, Lab, Receptionist, Owner, and Patient Portal views can all be tested immediately.
- **Post-Op Check-Ins & Call-Today List:** At least 2–3 patients who replied `"2"` (pain/swelling flag) so Dentist's post-op priority section and Receptionist's Call-today badge are active.
- **Recalls & Messages:** Active recall rules (6-month cleaning, crown check), scheduled upcoming recalls, and a full WhatsApp message log (~72% quota used on one clinic to test the 70% quota warning).
- **Education Articles:** Mix of `published` articles and `draft` articles awaiting dentist approval (to test the Education notification badge).
- **Audit Log Entries:** Realistic recent actions across `admin` (setup, record deletion), `owner`, `dentist`, `receptionist`, and `lab` so the Activity Log has real history.

---

## Part E — Execution Order (Recommended Sequence)

### Phase 1: Project Boundary, Plan Sync & Core Auth Model
1. Add `Svastha_One_Landing_Page/` to `.gitignore` and freeze it as reference-only
2. Database migrations:
   - Plan name migration (`starter→core`, `growth→retain`) + sync canonical plan names/pricing
   - Add `admin` and `lab` roles; add `is_dentist` flag on `owner` memberships
   - Add `lab_orders` table, `consent_forms` table, and `tooth_conditions` table (schema slot for Odontogram)
3. Enforce **Admin-only deletion** (`A.6`) across all backend routes & UI (replace non-admin delete with Addendum / Cancel / Status actions)
4. Replace `/` marketing landing page with the single-section **Greeting & Onboarding Entry** + First-Time Onboarding Wizard (creating `admin`, `owner` + `is_dentist`, `dentist`, `receptionist`, `lab`)
5. Fix UI/permission mismatch — stop rendering clinical write forms to Receptionist/Lab on patient records
6. Add coloured role badges (`Admin`, `Owner`, `Dentist`, `Receptionist`, `Lab`) in sidebar + topbar

### Phase 2: Role Experience, No-Show Tracking & Lab Flow
7. Build **Admin Workspace** (Setup checklist, branding, mini-site editor, templates, CSV import, full plan override, branch create/delete, record deletion)
8. Implement **Owner `is_dentist` dual-capability** view + **No-Show Patient Record Tracking** (`A.2.7`) in Today, Patient Timeline, Reports, and Locations
9. Build **In-House Lab Flow** (`A.3.6` + `A.5`): Dentist "Send to Lab" → Lab Queue (`/app/lab`) → Result entry + Lab Report PDF generation → Patient Record + Patient Portal + WhatsApp/Print delivery
10. Build **Digital & Hybrid Treatment Consent Forms** (`A.3.7`): Procedure templates (EN/TA), digital signature pad (tablet/phone link), printable PDF download, scanned paper upload, and locked Signed Consent PDF storage
11. Role-specific Today views & Role-specific Personal Settings (`/app/my-settings` for all 5 roles)
12. Odontogram (3D Interactive Tooth Chart) section placeholder in Dentist's patient record view
13. Explicit 403 messages per role ("ask the owner" / "requires Admin access")

### Phase 3: Rich Sample Data
14. Expand seed script (`npm run reset`) with 1-clinic, 2-clinic, and 3-clinic owner sets, `admin` & `lab` logins, `is_dentist` true/false owners, `no_show` history, `lab_orders` + PDFs, `consent_forms` (digital + paper scan), and Odontogram sample data

### Phase 4: Language & Responsive (can partially parallel Phase 2/3)
15. String extraction into `lib/i18n.js`
16. Responsive fixes — table scrolling, queue mobile tabs, 27"+ large-screen max-width, Electron/Web/Phone hero scaling
17. Tamil translations + UI toggle (after native speaker review)

### Phase 5: Polish
18. Dentist Education notification badge (drafts awaiting approval)
19. Owner multi-location upsell teaser in Settings
20. Final cross-check: prices, features, and promises match landing page docs

---

## Summary Access Matrix

| Feature | Admin | Owner | Dentist | Receptionist (`front_desk`) | Lab (`lab`) | Reason |
|---|---|---|---|---|---|---|
| Greeting Page (`/`) & Onboarding | ✅ Setup Wizard | ✅ | ✅ Sign-in | ✅ Sign-in | ✅ Sign-in | Clean Electron/Web/Phone entry; setup team configures once |
| Clinic Setup, Branding, Mini-Site, Templates, Data Import | ✅ Full | ❌ | ❌ | ❌ | ❌ | Setup/build tasks isolated to `admin` so owners don't break config |
| **Delete any record** (patient, Rx, doc, lab, appt) | ✅ Only role (audited) | ❌ | ❌ | ❌ | ❌ | Prevents accidental/unauthorized loss of clinical or legal records |
| Today: Business overview (revenue, no-show stats) | ✅ Setup Checklist | ✅ Full | ❌ | ❌ | ❌ | Revenue & no-show KPIs belong to Owner |
| No-Show tracking (mark + patient timeline + owner reports) | ✅ + Delete | ✅ Reports & Locations | ✅ View timeline | ✅ Mark & Call Today | ❌ | Tracks chair loss and surfaces repeat no-shows to Owner |
| Write medical records / Rx / Odontogram (3D Tooth Chart) | ❌ (setup only) | ✅ Only if `is_dentist = true` | ✅ Full (+ Addendum) | ❌ View list only | ❌ | Clinical documentation requires a Dentist profile |
| Treatment Consent Forms (Digital sign + Print/Upload scan) | ✅ + Delete | ✅ Create if `is_dentist = true` / View PDF | ✅ Create, Sign, Print & Upload | ✅ Print, Phone Link, Upload Scan & View | ❌ | Supports both chairside/phone digital sign and physical paper scan |
| Lab Requests (Send to Lab) | ❌ | ✅ Only if `is_dentist = true` | ✅ Create from patient | ❌ | ❌ | Only clinicians order diagnostic/lab work |
| Lab Queue, Result Entry & Lab Report PDF | ❌ | ✅ View results | ✅ View results | ✅ View/Print PDF | ✅ Process & Publish PDF | Zero-mismatch order routing + automatic patient PDF delivery |
| Approve education articles | ✅ Full pipeline | ✅ Only if `is_dentist = true` + qual | ✅ With qualification | ❌ | ❌ | Requires a qualified dental professional |
| WhatsApp message log | ✅ | ✅ | ❌ | ✅ | ❌ | Receptionist manages patient communication ops |
| Reports (revenue, completion, no-shows) | ✅ | ✅ Full | ✅ Clinical lens | ❌ | ❌ | Dentist needs quality metrics; Receptionist does not act on revenue |
| Recall rules: manage | ✅ | ✅ | ❌ | ❌ | ❌ | Policy decision; affects costs |
| Team management | ✅ + Credential audit | ✅ | ❌ | ❌ | ❌ | Hiring and credentialing is an owner/admin responsibility |
| Clinic settings (hours, reminders) | ✅ | ✅ | ❌ | ❌ | ❌ | Operational policy affecting all staff & patients |
| Personal settings (`/app/my-settings`) | ✅ | ✅ | ✅ | ✅ | ✅ | Every role owns their own password, language, and workflow prefs |
| All Locations dashboard | ✅ Create/Delete | ✅ Compare branches | ❌ | ❌ | ❌ | Business view and branch structure |
| UI language toggle (EN / தமிழ்) | ✅ | ✅ | ✅ | ✅ | ✅ | All staff may prefer Tamil |

---

*This plan has no code. The next step is to review this updated plan, confirm any open questions (e.g., Tamil native reviewer, DB migration timing), and say when you are ready to start Phase 1.*
