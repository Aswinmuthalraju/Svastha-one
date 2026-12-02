# Svastha One — Complete Manual & Automated Testing Guide

> **Scope:** Covers all features in `docs/svastha-one-implementation-plan.md` and `docs/changes.md` across both the **Clinic App** and the **Standalone Patient Portal**.  
> **Intended for:** Manual QA verification (and automated sanity checks).

---

## 1. Environment Setup & Running Both Apps

### 1.1 Automated Test Suite (Run First)
```bash
npm test
```
Expected: **51/51 tests pass** (`0` failures).

### 1.2 Reset & Seed Demo Data
```bash
npm run reset
```
This seeds 3 clinic groups (**Sunrise Dental**, **Kaveri Dental**, **Metro Smile**), all 5 roles, sample no-shows, lab orders, consent forms, prescriptions, 3D odontogram conditions, and patient portal data.

### 1.3 Run Clinic App & Patient Portal Separately
Open **two terminals**:

- **Terminal 1 — Clinic App (Port `3000`):**
  ```bash
  npm run dev
  ```
  URL: `http://localhost:3000/`

- **Terminal 2 — Patient Portal (Port `3001`):**
  ```bash
  npm run patient:dev
  ```
  *(Or `cd patient-portal && npm run dev`)*  
  URL: `http://localhost:3001/`

---

## 2. Demo Credentials

**Password for all staff accounts:** `svastha-demo-1`

| Clinic Group | Plan & Setup | Role | Email |
|---|---|---|---|
| **Sunrise Dental** (2 branches, Dentist-Owner, In-house Lab) | `Retain` | Admin | `admin@sunrise-demo.test` |
| | | Owner + Dentist | `priya@sunrise-demo.test` |
| | | Dentist (Qualified) | `arun@sunrise-demo.test` |
| | | Dentist, Anna Nagar (No qualification) | `neha@sunrise-demo.test` |
| | | Receptionist | `desk@sunrise-demo.test` |
| | | Receptionist, Anna Nagar | `desk.annanagar@sunrise-demo.test` |
| | | Lab Assistant | `lab@sunrise-demo.test` |
| **Kaveri Dental** (1 branch, Non-Dentist Owner) | `Core` | Admin | `admin@kaveri-demo.test` |
| | | Owner (Non-Dentist) | `owner@kaveri-demo.test` |
| | | Dentist | `dentist@kaveri-demo.test` |
| | | Receptionist | `desk@kaveri-demo.test` |
| **Metro Smile** (3 branches, In-house Lab) | `Retain` | Admin | `admin@metro-demo.test` |
| | | Owner (Non-Dentist) | `owner@metro-demo.test` |
| | | Dentists | `vivek@`, `rekha@`, `faisal@`, `mary@metro-demo.test` |
| | | Receptionists | `desk.tnagar@`, `desk.adyar@`, `desk.velachery@metro-demo.test` |
| | | Lab Assistant | `lab@metro-demo.test` |
| **Patient Portal** | — | Patient (OTP) | `9000100022` (no password; 6-digit OTP shown on screen in dev) |

---

## 3. Global, Entry & Responsive Checks

1. **Clinic / Patient Separation:**
   - On `http://localhost:3000/`, verify there is **no** "Patient sign in" link anywhere on `/`, `/login`, or clinic nav.
   - Visit `http://localhost:3000/p/login` → must return **404 Not Found**.
   - On `http://localhost:3001/`, verify there is **no** staff login link on `/` or `/p/login`, and visiting `http://localhost:3001/app` returns **404 Not Found**.
2. **Clinic Greeting Page (`http://localhost:3000/`):**
   - Verify **no role list** and **no list of other clinics** appear.
   - First visit (clear `localStorage` / Incognito): full-screen frosted glass blur curtain reveals word-by-word with a **Continue** button.
   - Returning visit: curtain auto-fades and scales down smoothly after ~2.2s.
   - Sign in as `priya@sunrise-demo.test`, then click **Sign out** → lands back on `/` greeting **"Dr. Priya Raman"** with **"Continue as Dr. Priya Raman →"** (pre-fills email on `/login`), **"Sign in as someone else"**, and **"Not you?"**.
3. **First-Time Onboarding Lock:**
   - Visit `http://localhost:3000/onboarding` on the seeded DB → must return **403** (*Setup is already complete*).
4. **Light Mode Enforcement:**
   - Switch OS/browser preference to **Dark Mode** and reload both `3000` and `3001` → both apps must remain strictly in **Light Mode**.
5. **Tamil / English Toggle (`EN | தமிழ்`):**
   - Click **தமிழ்** in the sidebar footer, greeting page, or `/app/my-settings` → UI labels switch to Tamil (with the dev draft banner). Patient WhatsApp language settings remain independent.
6. **Responsive & Accessibility Checks (Both Portals):**
   - **27"+ / Wide Desktop (`>= 1600px`):** Clinic app fills 100% of width (zero empty strip on the right). Patient Portal (`>= 1100px`) hides the bottom bar and shows top header pill tabs + 2-column Home grid.
   - **iPad / Tablet (`720px–1099px`):** Clinic app collapses sidebar to icon-only rail with tooltips and 2-column `.lab-grid`. Patient Portal keeps the floating **bottom tab bar** + 2-column `.pa-home-grid`.
   - **Phone (`360px–430px`):** Zero horizontal overflow; Queue switches to mobile tabs; Patient Portal shows compact bottom tab bar.

---

## 4. Role-by-Role Manual Test Cases

### 4.1 Admin (`admin@sunrise-demo.test`)
- [ ] **Badge:** Indigo `Admin` badge in sidebar footer.
- [ ] **Today (`/app`):** Shows 4 KPIs (**Setup remaining**, **Credential gaps**, **Ready to erase**, **Records deleted**), setup box, and quick links.
- [ ] **Setup Workspace (`/app/setup`):** Open Checklist, Branding (upload logo / change accent colour), Website (Discover), Templates, CSV Import (`/app/setup/import`), Compliance Check, Plan & Branches (`/app/setup/plan`), and Deletion Log (`/app/setup/deletions`).
- [ ] **Delete Authority:** Open any patient record → verify **Delete** button appears on records/prescriptions/consents/lab orders. Try deleting a test note with a reason → verify it deletes and appears in `/app/setup/deletions`.
- [ ] **My Settings (`/app/my-settings`):** Change display name, password, email, and language.

### 4.2 Owner + Dentist (`priya@sunrise-demo.test`)
- [ ] **Badge:** Teal `Owner + Dentist` badge.
- [ ] **Dual Workspace Switcher:** On `/app`, toggle between **Business view** (Recovered revenue, Received this month, Call today, No-shows today, To collect, Data health) and **Chairside view** (Post-op flags, Chairside schedule, Lab results, Undated treatments).
- [ ] **Clinical Actions Unlocked (`is_dentist = true`):** Open a patient → can write structured **Prescriptions**, edit **3D Odontogram**, click **Send to Lab**, create **Treatment Consent**, and approve **Education** articles (`/app/content`).
- [ ] **No-Delete Rule:** Verify **no Delete button** appears on patient records, prescriptions, lab orders, or consents.
- [ ] **Owner Management:** Open **Recalls** (create/pause rules), **Team** (cannot edit own `is_dentist` flag or take over Admin), **Settings** (5 tabs including canonical Core/Retain + 18% GST plan summary), **Billing**, **Finance**, **Reports** (check **No-show breakdown** & **Repeat no-show patients**), and **All locations** (2 branches).
- [ ] **My Settings (`/app/my-settings`):** Verify prescription signature line, default post-op notes, email change, notification preferences, and read-only credentials.

### 4.3 Non-Dentist Owner on Core Plan (`owner@kaveri-demo.test`)
- [ ] **Badge:** Teal `Owner` badge (no `+ Dentist`).
- [ ] **Clinical Guard:** Open a patient record → clinical write forms (Prescriptions, Odontogram edit, Send to Lab, Create Consent) are **hidden/blocked**.
- [ ] **Core Plan Gating:** Retain features (Recalls, Call today) are gated; **Settings → Plan** shows Core pricing (`₹4,999` before GST / `₹5,899` with GST) and the **single-branch Multi-Location upsell teaser**.

### 4.4 Dentist — Qualified (`arun@sunrise-demo.test`)
- [ ] **Badge:** Blue `Dentist` badge.
- [ ] **Today (`/app`):** Urgent post-op flags at top, Education draft approval banner, Chairside schedule (`Record` & `3D Teeth` buttons), Lab results & re-collections, Treatments needing a date. No Recovered revenue stat on Today.
- [ ] **3D Odontogram:** Open a patient → **Tooth chart** tab → click a tooth, set a condition (e.g. *Crown* / *RCT*), add note, save, and verify tooth history + billing linkage.
- [ ] **Structured Prescription + Addendum:** Issue a prescription → then click **Issue amendment** (original stays intact; no Delete button).
- [ ] **Send to Lab:** Inside a patient record → **Lab** tab → create an `Urgent` lab order → note the generated `LAB-...` Order ID.
- [ ] **Digital & Hybrid Consent:** Inside a patient record → **Consent** tab → create consent (EN or TA) → test **Download Printable PDF** AND **Generate Phone Signing Link / QR** (verify QR URL points to `http://localhost:3001/p/consent/...`).
- [ ] **Education (`/app/content`):** Approve a draft article (works because qualification is recorded).
- [ ] **Blocked Pages:** Manually visit `/app/settings`, `/app/team`, `/app/billing`, `/app/messages` → verify clear role-specific `403` message.

### 4.5 Dentist Without Qualification (`neha@sunrise-demo.test`)
- [ ] Open `/app/content` → verify actionable warning (*"Ask the clinic owner or admin to add your qualification in Team"*) and approval button is blocked.
- [ ] Open `/app/my-settings` → Qualification & Council Reg show as `Not recorded` (read-only).

### 4.6 Receptionist (`desk@sunrise-demo.test`)
- [ ] **Badge:** Amber `Receptionist` badge.
- [ ] **Today (`/app`):** Queue KPIs (Expected, Waiting now, In consult, Call today, No WhatsApp consent, New patients this week), Schedule, Lab reports ready to print/hand over, Consents awaiting signature.
- [ ] **Queue Drag & Drop + No-Show Tracking (`/app/queue`):** Drag a `Booked` patient card to `Arrived` / `In consult`, or drop onto **No-show** (enter reason) → verify permanent No-Show badge increments on the patient's timeline and appears in Owner's Reports.
- [ ] **Read-Only Clinical Records:** Open a patient → verify prescription/note write forms, Odontogram editing, and Delete buttons are **absent** (*"Records are added by the clinic's dentist"*), while existing document **Open** links work.
- [ ] **Hybrid Consent Upload:** On a pending consent, download printable PDF, then upload a sample PDF/image under **Upload signed scan** → status becomes `signed_paper_uploaded`.
- [ ] **Lab Handover:** Open a `Ready to print / hand over` lab order → click **Mark handed to patient**.
- [ ] **Messages (`/app/messages`):** Verify utility message compliance header and `>= 70%` quota meter warning on Sunrise Mylapore (`72%` seeded).
- [ ] **My Settings (`/app/my-settings`):** Test Queue view default (`Board` / `List`), send confirmation toggle, notification sound toggle, and password change.

### 4.7 Lab Assistant (`lab@sunrise-demo.test`)
- [ ] **Badge:** Green `Lab` badge.
- [ ] **Scope Isolation:** Lands on `/app/lab` (multi-column order card grid, `Urgent` orders first). Verify sidebar only has **Lab queue**, **Completed**, and **My settings** — cannot open `/app/patients`, `/app/billing`, `/app/reports`, or `/app/settings`.
- [ ] **Order → Result → PDF Flow:** Open an order → click **Start work** → optionally attach a scan → enter findings → click **Complete and publish result**.
  - Verify status moves to `completed` and appears under **Completed**.
  - Verify **Lab Report PDF** is generated and visible on the patient record (`3000`) and Patient Portal (`3001`), with delivery status `Sent to patient` (if opted-in) or `Ready to print / hand over` (if not opted-in).
- [ ] **Re-collection Flow:** On an open order, click **Sample needs to be collected again** with a reason → verify `Re-collect needed` alert appears on the requesting Dentist's Today page.

### 4.8 Multi-Branch Comparison (`owner@metro-demo.test`)
- [ ] Open `/app/locations` → verify all 3 Metro Smile branches (T.Nagar, Adyar, Velachery) appear with colour-coded no-show rates (**Green** `< 10%`, **Amber** `10–20%`, **Red** `> 20%`).
- [ ] Use the sidebar clinic switcher to switch branches and verify data updates per branch.

---

## 5. Standalone Patient Portal Manual Test Cases (`http://localhost:3001`)

1. **Greeting & OTP Sign-In:**
   - Open `http://localhost:3001/` → verify glassmorphic blur curtain → click **Patient sign in** → enter `9000100022` → copy the 6-digit dev OTP displayed on screen → sign in.
2. **Home (`/p`):**
   - Switch between family members if linked, view **Forms to sign**, **Next visit**, **Treatment plan** sitting progress, and **Routine care**.
3. **My Teeth (`/p/teeth`):**
   - Toggle **Adult** / **Primary** dentition; verify 3D tooth chart is **read-only** (no edit controls) and shows dentist notes.
4. **Visits (`/p/appointments`):**
   - View upcoming and earlier visits; test cancelling/rescheduling an upcoming visit.
5. **Records (`/p/records`):**
   - Download **Prescription PDF**, **Lab Report PDF**, and **Signed Consent PDF**.
6. **Digital Consent on Phone (`/p/consent/:token`):**
   - Open the signing link generated by Sunrise Dentist (`http://localhost:3001/p/consent/...`) → check understanding box, draw signature on pad, submit → verify consent locks (`signed_digital`), generates PDF, and revisiting the link returns `404`.
7. **Privacy (`/p/privacy`):**
   - Toggle WhatsApp consent, switch UI language (`EN | தமிழ்`), download JSON data export (`/p/export.json`), and submit a data deletion request (verify it routes to Owner approval → Admin erasure on `3000`).
8. **Sign Out & Quick Resume:**
   - Sign out → lands on `http://localhost:3001/` greeting the patient by first name with **"Continue as [Name] →"** and **"Not you?"**.

## Automated browser audit (headless)

Beyond `npm test`, a Playwright script (kept outside the repo) signs in as owner-dentist, dentist, receptionist, admin and lab, opens every navigation page at 1440, 1024 and 390 px, and fails on JS errors, HTTP errors, missing headings and horizontal overflow. It also checks EN → தமிழ் → EN leaves no Tamil UI text behind (patient-entered data such as a patient's language is expected to stay) and runs the doctor flow: Today → Start consult → note → prescription → Finish visit.
