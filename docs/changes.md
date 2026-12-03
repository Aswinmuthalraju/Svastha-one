# Changes Summary (`main` → `Changes`)

> **Audience:** Developer reviewing and merging `Changes` into `main`.  
> **Verification status:** All **51/51** automated tests in `npm test` pass on `Changes`.

---

## High-Level Summary of What Changed & Why

1. **Detached the Patient Portal into a Standalone App (`patient-portal/`)**
   - **Why:** The clinic software is meant strictly for clinic staff (web now, Electron later), while patients access their portal separately and will be deployed independently. Keeping `/p/*` and "Patient sign in" links inside the clinic app exposed patient flows inside the staff product.
   - **How:**
     - Removed `/p` router, `mw.loadPatient`, and `sw.js` `/p` headers from `src/app.js`.
     - Removed all "Patient sign in" links/buttons from `/`, `/login`, and `public.js` clinic navigation.
     - Created `patient-portal/` (`package.json`, `app.js`, `server.js`, `public/css/patient.css`) as a standalone Express app running on `PATIENT_PORTAL_PORT` (default `3001`) that **shares the same SQLite database (`data/svastha.db`) and encrypted file store (`data/files/`)**.
     - Added `patientPort` and `patientPortalUrl` (`PATIENT_PORTAL_URL`, default `http://localhost:3001`) to `src/config.js`, and updated `src/domain.js` (`patientAppLink`) and `src/routes/app-clinical.js` so WhatsApp links and digital consent QR codes point to the standalone Patient Portal.

2. **Redesigned the Clinic Greeting Page (`/`) & Remembered Last User**
   - **Why:** The previous `/` view looked empty on wide screens, listed all 5 internal roles before login, and did not support quick resume after logout. Also, other clinics must never be listed or leaked on `/`.
   - **How:**
     - Added `greetingPage()` in `src/views/layout.js` and rebuilt `GET /` in `src/routes/entry.js` as a `100dvh` light-mode split hero (zero role list, zero clinic list).
     - `greetingClinic(req)` only shows a clinic if `sv_clinic` cookie is set or there is 1 clinic in the DB; otherwise `/` shows a neutral **"Welcome to Svastha One"** greeting.
     - `src/routes/auth.js` saves a non-sensitive `sv_last_user` cookie (`{ name, email, clinicId }`) on login, redirects `POST /logout` to `/`, pre-fills email on `/login`, and provides `POST /forget-user` ("Not you?").
     - Added a full-screen glassmorphic word-by-word blur reveal curtain (`showGreetingOverlay` in `public/js/app.js` + `.greet-overlay` in `public/css/app.css`) with big-to-small scale-down exit (`600ms`) and `prefers-reduced-motion` support.

3. **Enforced Light Mode Everywhere**
   - **Why:** Product requirement specifies light mode only (no automatic dark mode).
   - **How:** Removed all `@media (prefers-color-scheme: dark)` and `:root[data-theme="dark"]` blocks from `public/css/app.css`, and set `data-theme="light"` on `<html>` in `src/views/layout.js`.

4. **Fixed Large-Screen Dead Space & Added Role-Distinct Inside Layouts + Calm Animations**
   - **Why:** `.main` had `max-width: 1240px` / `1600px` caps leaving dead space on 27"+ monitors, and all roles shared the same vertical stack inside `/app`.
   - **How:**
     - Removed `max-width` caps on `.main` and `.app` in `public/css/app.css` so the clinic dashboard fills 100% of wide screens.
     - Updated `src/routes/app-today.js` with `.role-split` 2-column layouts tailored per role (`ownerView`, `dentistView` with `3D Teeth` quick-jump and Education draft alert, `deskView`, and `admin` 4-card setup/audit KPIs).
     - Updated `src/routes/app-lab.js` to use a multi-column `.lab-grid` card board on `/app/lab` and a 2-column `.lab-detail-grid` on `/app/lab/:id`.
     - Added subtle `cardReveal` staggered entrances, `meterGrow` progress bar animations, softer `10px` panels, and pill-style active sidebar nav (`public/css/app.css`).

5. **Added Patient Portal Greeting Page + Phone/iPad vs Website/Desktop Adaptive Layouts**
   - **Why:** The standalone Patient Portal needed its own greeting/resume flow, and needed to keep the bottom tab bar on **Phone + iPad/Tablet** (reorganized to fit tablet width) while hiding the bottom bar on **Laptop/Desktop (`1100px+`)** in favour of top header navigation.
   - **How:**
     - Replaced the bare `/` redirect in `patient-portal/app.js` with a `100dvh` Patient Greeting Page + blur curtain, reading `sv_last_patient` (set on `/p/verify`, cleared by `POST /p/forget`, kept across `POST /p/logout`).
     - Added `.pa-top-nav` inside `.pa-head` in `src/views/layout.js` and responsive rules in `patient-portal/public/css/patient.css`:
       - **Phone (`< 720px`):** Bottom `.pa-nav` tab bar, 1-column cards.
       - **iPad / Tablet (`720px–1099px`):** Same bottom `.pa-nav` tab bar (reorganized as a centered floating pill bar) + 2-column `.pa-home-grid`.
       - **Website / Desktop (`1100px+`):** Bottom bar hidden (`display: none`), `.pa-top-nav` horizontal pills in header, `1160px` centered 2-column layout.
     - Also aligned Clinic App tablet (`768px–1099px`) `.lab-grid` (2 columns) and `42px+` touch targets in `public/css/app.css`.

6. **Documentation & Tests**
   - Updated `test/features.test.js`, `test/http.test.js`, and `test/odontogram-billing-rx.test.js` to test `/p/*` against `createPatientApp()` and assert clinic/patient separation (`404` for `/p/login` on clinic app, `404` for `/app` on patient portal).
   - Added `docs/svastha-one-blueprint.md`, `docs/svastha-one-implementation-plan.md`, `docs/changes.md`, and `docs/testing.md`.

---

## File-by-File Inventory (`git diff --stat main`)

| File | Change Type | Purpose |
|---|---|---|
| `package.json` | Modified | Added `patient` and `patient:dev` scripts |
| `patient-portal/package.json` | Added | Standalone Patient Portal package manifest |
| `patient-portal/app.js` | Added | Standalone Express app (`/`, `/p/*`, shared DB/files) |
| `patient-portal/server.js` | Added | Standalone server entrypoint (port `3001`) |
| `patient-portal/public/css/patient.css` | Added | Light-mode Patient Portal UI, phone/iPad bottom bar vs desktop top nav |
| `src/app.js` | Modified | Detached `/p` router and `loadPatient` from clinic app |
| `src/config.js` | Modified | Added `patientPort` and `patientPortalUrl` |
| `src/domain.js` | Modified | Pointed `patientAppLink()` to `config.patientPortalUrl` |
| `src/routes/entry.js` | Modified | `100dvh` clinic greeting, no role/clinic leak, `sv_last_user` quick resume |
| `src/routes/auth.js` | Modified | Saved `sv_last_user` cookie, email prefill, `/logout` → `/`, `/forget-user` |
| `src/routes/public.js` | Modified | Removed Patient sign-in link from clinic public nav |
| `src/routes/app-today.js` | Modified | Role-split 2-column layouts, Admin KPIs, Dentist Education draft alert |
| `src/routes/app-lab.js` | Modified | `.lab-grid` card board and `.lab-detail-grid` 2-column detail view |
| `src/routes/app-clinical.js` | Modified | Used `patientPortalUrl` for Rx and digital consent links |
| `src/routes/patient.js` | Modified | `sv_last_patient` resume, `/p/forget`, `pa-home-grid`, `patient-auth` styling |
| `src/views/layout.js` | Modified | Forced `data-theme="light"`, `greetingPage()`, `.pa-top-nav`, CSS/JS cache-bust |
| `public/css/app.css` | Modified | Light mode only, full-width 27"+ screens, animations, tablet & greeting styles |
| `public/js/app.js` | Modified | `showGreetingOverlay()` glassmorphic word-by-word blur reveal |
| `test/features.test.js` | Modified | Verified consent phone signing against `createPatientApp()` |
| `test/http.test.js` | Modified | Verified clinic/patient separation + patient OTP flows |
| `test/odontogram-billing-rx.test.js` | Modified | Verified patient 3D teeth + Rx PDF against `createPatientApp()` |
| `docs/*` | Added | `svastha-one-blueprint.md`, `svastha-one-implementation-plan.md`, `changes.md`, `testing.md` |
| `README.md` | Modified | Updated for standalone Patient Portal (`3001`) and 3D Odontogram |
| `src/routes/public.js`, `scripts/seed.js`, `src/lib/i18n.js` | Modified | Cross-portal link fixes, Patient Portal legal nav isolation, Tamil `My Teeth` key |

---

## UI/UX simplification pass (doctor-first workflow)

- **Navigation:** Today · Appointments · Patients · Lab · Billing · Reports · Settings (Messages/Education live under Settings for roles that have it). Page title now comes first, section tabs second, on every page. The duplicate gear icon is gone (My settings is in the user menu).
- **Queue:** the Patient/Lab queue is a slide-out drawer (header button, Esc closes) on every page. It no longer takes a permanent column that squeezes the schedule.
- **Today:** schedule first. Dentist and reception get a one-line "at a glance" strip instead of KPI cards; the owner keeps the four money/no-show cards. Calendar and performance charts are tucked into an expandable section. "Start consult" opens the patient record.
- **Patient record:** tabs are Overview · Visits & notes · Dental chart · Treatment plan · Prescriptions · Lab · Consent & forms · Billing. A "Visit in progress" banner offers Add note / Dental chart / Prescription / Finish visit. WhatsApp thread, post-op check-in, history and privacy are collapsed on Overview. `?tab=timeline` still works (opens Overview).
- **Fixes found while testing:** `$ is not defined` in `public/js/app.js` aborted the script on every staff page (menus never closed on outside click); mobile header overflow; mobile pages stretching wider than the screen; language switch unreachable on phones (now in the menu).
- No routes, permissions, APIs or business logic were changed. New Tamil strings are drafts like the rest.
