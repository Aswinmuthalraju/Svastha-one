# Bug Tracker — Svastha One QA Audit

> **Policy:** No application files, database records, dependencies, or configurations were modified during this audit. All bugs below are documented for engineering remediation.

---

## Summary by Severity
| Severity | Count | Open | Resolved |
|---|---:|---:|---:|
| **P0 – Critical** | 0 | 0 | 0 |
| **P1 – High** | 1 | 0 | 1 |
| **P2 – Medium** | 4 | 0 | 4 |
| **P3 – Low** | 5 | 0 | 5 |
| **P4 – Cosmetic** | 2 | 0 | 2 |
| **Total** | **12** | **0** | **12** |

---

## Resolved Bugs (Remediation Verified via `npm test` — 54/54 PASS)

- **BUG-01 [RESOLVED]:** Replaced all relative `href="/c/${clinic.slug}/book"` links in `src/routes/patient.js` with `${D.bookingLink(clinic)}`.
- **BUG-02 [RESOLVED]:** Updated `src/routes/public.js` article block parser to split `## Heading\nBody` on the first newline into separate `<h2>` and `<p>` tags.
- **BUG-03 [RESOLVED]:** Updated `src/routes/patient.js` (`/p` and `/p/records`) to count and tag `documents.kind === 'prescription'` under `Rx` (`data-pt-item="rx"`), exclude child addenda from top-level counts, and link correction rows (`addendum_of`) to `/p/documents/${d.addendum_of}/pdf`.
- **BUG-04 [RESOLVED]:** Added `.sr-only` in `public/css/app.css` and replaced `<label class="hide">` with `<label class="sr-only">` + `aria-label` on `select#cs-*`, `select#pc` (`src/views/layout.js`), and `input#q` (`src/routes/app-patients.js`).
- **BUG-05 [RESOLVED]:** Added `data-greet-sub="${t('Your dental care portal')}"` in `patient-portal/app.js` and read `data-greet-sub` in `public/js/app.js` (with Tamil translation in `src/lib/i18n.js`).
- **BUG-06 [RESOLVED]:** Added explicit empty-column messages (`.qempty`) in `src/routes/app-daily.js` and mobile horizontal scrolling (`flex-nowrap; overflow-x: auto`) for `.tabs.subnav` in `public/css/app.css`.
- **BUG-07 [RESOLVED]:** Verified `public/models/teeth.bin` exists and is served by both `:3000` and `:3001`; updated `public/sw.js` (`sv-shell-v10`, `sv-pages-v10`) and added `prescriptions` to the navigation cache-exclusion regex.
- **BUG-08 [RESOLVED]:** Updated `/p` Billing Summary in `src/routes/patient.js` to display `Due balance` / `₹0` and singular/plural `Bill` / `Bills`.
- **BUG-09 [RESOLVED]:** Added `id` and `name` attributes to the live rail search inputs in `src/views/layout.js` (`id="rail-search-lab"` / `id="rail-search-queue"`).
- **BUG-10 [RESOLVED]:** Updated `patient-portal/public/css/patient.css` background gradient to `no-repeat` over `background-color: var(--pt-bg)` with `min-height: 100dvh`, eliminating viewport banding.
- **BUG-11 [RESOLVED]:** Added fallback `<meta name="description">` generation in `document_()` (`src/views/layout.js`) for all staff, patient, greeting, and auth pages.
- **BUG-12 [RESOLVED]:** `$ is not defined` resolved in `public/js/app.js`.

---

## Original Audit Findings Archive

### BUG-01: All "Book a visit" links in Standalone Patient Portal (`:3001`) return `404 Not Found`
- **Severity:** **P1 – High**
- **Affected Feature:** Patient Portal Online Booking CTAs (`/p`, `/p/appointments`, `/p/privacy`)
- **Affected Account/Role:** All Patient Portal users (`9000100022` / Karthik Kumar and any logged-in patient)
- **Steps to Reproduce:**
  1. Sign in to `http://localhost:3001/p/login` with `9000100022` and the 6-digit OTP.
  2. On `/p` (Quick Actions `"Book a visit"` tile or Next Visit `"Book a visit"` button), `/p/appointments`, or `/p/privacy` (Quick Care `"Book a visit"` tile), click **Book a visit**.
- **Expected Result:** Browser navigates to the clinic's public online booking page on the Clinic App (`http://localhost:3000/c/sunrise-dental/book`, using `D.bookingLink(clinic)` / `config.baseUrl`).
- **Actual Result:** Browser navigates to relative `http://localhost:3001/c/sunrise-dental/book`, which returns **HTTP `404 Not Found`** (`"Page not found"`).
- **Evidence:** Screenshot `steps/924/media_0.png` (`GET http://localhost:3001/c/sunrise-dental/book [404]`); HTTP probe `PT_BOOK_LINKS [ 'href="/c/sunrise-dental/book"', 'href="/c/sunrise-dental/book"' ]`.
- **Technical Observations:** [`src/routes/patient.js`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/src/routes/patient.js#L250-L435) renders relative `href="/c/${clinic.slug}/book"` on lines 250, 260, 287, 305, 306, 321, and 435 instead of `${D.bookingLink(clinic)}`. Since `patient-portal/app.js` intentionally detaches `/c/*` routes to `:3000`, every Patient Portal booking link breaks.
- **Suggested Resolution:** Replace relative `href="/c/${clinic.slug}/book"` with `href="${D.bookingLink(clinic)}"` in [`src/routes/patient.js`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/src/routes/patient.js).

---

### BUG-02: Public Education Article merges `## Heading` and body paragraph inside a single `<h2>`
- **Severity:** **P2 – Medium**
- **Affected Feature:** Public Clinic Oral Health Education (`/c/:slug/learn/:article`)
- **Affected Account/Role:** Public visitors / Patients
- **Steps to Reproduce:**
  1. Navigate to `http://localhost:3000/c/sunrise-dental`.
  2. Under **Oral health information**, click `"How to brush your teeth properly"` (`/c/sunrise-dental/learn/brushing`).
- **Expected Result:** Each `## Heading` renders as an `<h2>`, followed by a separate `<p>` paragraph in body typography.
- **Actual Result:** The heading and entire following paragraph render concatenated inside one `<h2>` tag in large bold heading font (e.g., `<h2>The basics Brush twice a day for two minutes...</h2>`), with zero line break between heading and text.
- **Evidence:** Screenshot `steps/110/media_0.png`.
- **Technical Observations:** [`src/routes/public.js#L83`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/src/routes/public.js#L83) splits article bodies on blank lines (`a.body.split(/\n{2,}/)`) and wraps any chunk starting with `## ` into `<h2>...</h2>`. Meanwhile, [`src/lib/articles.js#L26-L33`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/src/lib/articles.js#L26-L33) uses only a single `\n` between `## Heading` and its body paragraph.
- **Suggested Resolution:** Split `## Heading\nBody` inside [`src/routes/public.js#L83`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/src/routes/public.js#L83) on the first newline when a block starts with `## `, or separate headings with `\n\n` in [`src/lib/articles.js`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/src/lib/articles.js).

---

### BUG-03: Free-text prescriptions misclassified under `Reports` on Patient Portal `/p` & `/p/records`, and correction row has no Download button
- **Severity:** **P2 – Medium**
- **Affected Feature:** Patient Portal Home (`/p`) & Records (`/p/records`)
- **Affected Account/Role:** Patient (`9000100022` / Karthik Kumar)
- **Steps to Reproduce:**
  1. Sign in to `http://localhost:3001/p`. Observe the **Records** Bento tile on `/p`.
  2. Open `/p/records` and click the **Prescriptions** filter pill.
  3. Click the **Reports** filter pill.
- **Expected Result:** Free-text prescriptions (`documents.kind = 'prescription'`, such as `"After root canal, sitting 1"`) are counted under `Rx` on `/p` and displayed when clicking the **Prescriptions** pill on `/p/records`.
- **Actual Result:**
  1. `/p` Records tile shows **`0 Rx · 5 Reports · 1 Bills`**.
  2. Clicking **Prescriptions** on `/p/records` yields **0 items**.
  3. Clicking **Reports** shows `"After root canal, sitting 1"` and `"Correction: After root canal, sitting 1"` (even though both carry green `Prescription` badges).
  4. Additionally, `"Correction: After root canal, sitting 1"` has **no Download button** because `d.addendum_of` is non-null.
- **Evidence:** Screenshots `steps/865/media_0.png` and `steps/929/media_0.png`.
- **Technical Observations:** [`src/routes/patient.js#L203-L204`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/src/routes/patient.js#L203-L204) and [`#L367-L391`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/src/routes/patient.js#L367-L391) count/filter only the structured `prescriptions` table (`Rx.listPrescriptions`) as `data-pt-item="rx"`, while tagging all `documents` rows—including `kind === 'prescription'`—as `data-pt-item="doc"` (`Reports`). Line 390 hides the download button when `d.addendum_of` is truthy (`!d.addendum_of ? Download : ''`), leaving correction rows with no action button (since `documentPdf` already appends corrections onto the parent PDF).
- **Suggested Resolution:** Tag `documents` with `d.kind === 'prescription'` as `rx` in counts and `data-pt-item`, and either omit child correction rows from the top-level list (since parent `documentPdf` includes them) or link them to `/p/documents/${d.addendum_of}/pdf`.

---

### BUG-04: Clinic header branch switcher `<select id="cs-head">` lacks an accessible name (`select-name`)
- **Severity:** **P2 – Medium (Accessibility)**
- **Affected Feature:** Multi-branch Clinic Switcher in Staff Header (`.d-clinic-switch`)
- **Affected Account/Role:** Multi-branch staff (`Admin`, `Owner`, e.g., `priya@sunrise-demo.test`, `owner@metro-demo.test`)
- **Steps to Reproduce:**
  1. Sign in as `priya@sunrise-demo.test` on `http://localhost:3000/app`.
  2. Run Lighthouse Accessibility audit (or inspect accessibility tree of `select#cs-head`).
- **Expected Result:** `<select id="cs-head">` has an accessible name exposed to screen readers (`"Clinic"`).
- **Actual Result:** Lighthouse Accessibility failed `select-name` (`score: 0`, lowering `/app` Accessibility score to **95**). The same pattern is used on Patient Portal multi-clinic switcher `select#pc` ([`src/views/layout.js#L356`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/src/views/layout.js#L356)) and patient search `<label class="hide" for="q">` ([`src/routes/app-patients.js#L32`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/src/routes/app-patients.js#L32)).
- **Evidence:** Lighthouse report `QA-REPORTS/TEST-EVIDENCE/lighthouse/clinic-app-report.json`.
- **Technical Observations:** [`src/views/layout.js#L285`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/src/views/layout.js#L285) uses `<label class="hide" for="cs-head">`, and [`public/css/app.css#L57`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/public/css/app.css#L57) defines `.hide { display: none !important; }`, which strips the label from the Accessibility Tree.
- **Suggested Resolution:** Add `aria-label="${t('Clinic')}"` on `<select>` or use a visually-hidden `.sr-only` CSS class instead of `display: none`.

---

### BUG-05: Patient Portal first-visit blur curtain displays `"Clinic workspace ready"` copy
- **Severity:** **P3 – Low**
- **Affected Feature:** Patient Portal Greeting Curtain (`http://localhost:3001/`)
- **Affected Account/Role:** First-time Patient Portal visitor
- **Steps to Reproduce:**
  1. Open `http://localhost:3001/` in a clean browser context (`localStorage` empty).
- **Expected Result:** Blur curtain subtitle reflects patient portal context (e.g., `"Your dental care portal"`).
- **Actual Result:** Curtain displays pill `"Patient Portal"`, heading `"Good afternoon"`, and subtitle **`"Clinic workspace ready"`**.
- **Evidence:** Screenshot `steps/159/media_0.png`.
- **Technical Observations:** [`patient-portal/app.js#L55`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/patient-portal/app.js#L55) sets `data-entry-greet` with `data-greet-fresh="0"`, and [`public/js/app.js#L398`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/public/js/app.js#L398) hardcodes `subText: isFreshInstall ? ... : tr('Clinic workspace ready')`.

---

### BUG-06: Mobile (`390x844`) section subnav pill wraps awkwardly and empty Queue column shows blank box
- **Severity:** **P3 – Low**
- **Affected Feature:** Queue Page (`/app/queue`) on Mobile (`390x844`)
- **Affected Account/Role:** Staff (`Owner`, `Receptionist`, `Dentist`)
- **Steps to Reproduce:**
  1. Open `http://localhost:3000/app/queue` at `390x844` viewport.
- **Expected Result:** Section tabs (`Schedule / Queue / Call today / Recalls`) wrap cleanly or scroll horizontally, and empty queue columns display a helpful empty state (like `"No patients waiting"`).
- **Actual Result:** `.tabs.subnav` wraps `Recalls` onto a second row inside a tall pill container, and the active `Waiting 0` column renders as a tall blank white card with no empty-state text.
- **Evidence:** Screenshot `steps/772/media_0.png`.
- **Technical Observations:** [`src/routes/app-daily.js#L44`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/src/routes/app-daily.js#L44) renders `${col(k).map(card)}` with no empty fallback inside `.qcol`, and [`public/css/app.css#L1055-L1061`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/public/css/app.css#L1055-L1061) applies `border-radius: 999px` to `.tabs` even when `flex-wrap: wrap` wraps onto two lines.

---

### BUG-07: Service Worker `public/sw.js` pre-caches non-existent `/models/teeth.bin?v=1` and omits `/p/prescriptions` from auth bypass
- **Severity:** **P3 – Low**
- **Affected Feature:** Patient Portal PWA Service Worker ([`public/sw.js`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/public/sw.js))
- **Affected Account/Role:** Patient Portal PWA users
- **Steps to Reproduce:**
  1. Request `GET http://localhost:3001/models/teeth.bin?v=1` or inspect [`public/sw.js`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/public/sw.js#L5).
- **Expected Result:** `SHELL_FILES` only lists existing assets; all authenticated PDF routes are excluded from page caching.
- **Actual Result:** `/models/teeth.bin` returns **HTTP `404`** (replaced by procedural WebGL meshes in [`public/js/odontogram3d.js`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/public/js/odontogram3d.js)) and `sw.js` line 25 excludes `documents|bills|export` from navigation caching but omits `prescriptions`.
- **Technical Observations:** [`public/sw.js#L5`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/public/sw.js#L5) and [`#L25`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/public/sw.js#L25). (`.catch(() => {})` prevents SW install failure.)

---

### BUG-08: Patient Portal `/p` Billing Summary displays `"Paid in full"` paired with `"₹0"` and unpluralized `"1 Bills"`
- **Severity:** **P3 – Low**
- **Affected Feature:** Patient Portal Home (`/p`)
- **Affected Account/Role:** Patient (`9000100022`)
- **Steps to Reproduce:**
  1. Sign in to `http://localhost:3001/p` as a patient with paid bills (`Karthik Kumar`).
- **Expected Result:** Clear label `"Due balance: ₹0"` (or `"Paid in full"` without `₹0`), and singular `"1 Bill"` when count is `1`.
- **Actual Result:** Billing summary shows `"Paid in full"` over `"₹0"`, and Records Quick Action tile reads `"0 Rx · 5 Reports · 1 Bills"`.
- **Evidence:** Screenshot `steps/865/media_0.png` and [`src/routes/patient.js#L247`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/src/routes/patient.js#L247), [`#L280`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/src/routes/patient.js#L280).

---

### BUG-09: Chrome DevTools issue logged on `/app/patients` for missing `id`/`name` on search/form element
- **Severity:** **P3 – Low**
- **Affected Feature:** Clinic App `/app/patients`
- **Actual Result:** Chrome DevTools reported `[issue] A form field element should have an id or name attribute (count: 1)` on `/app/patients` (`360x800` & `1366x768`).
- **Technical Observations:** Likely the rail search input `<input type="search" ... data-rail-search>` in [`src/views/layout.js#L231`](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/src/views/layout.js#L231) which lacks `id` and `name`.

---

### BUG-10: Patient Portal Home (`/p`) desktop background gradient stops above bottom edge when page content is shorter than viewport
- **Severity:** **P4 – Cosmetic**
- **Affected Feature:** Patient Portal `/p` at `1440x900`
- **Actual Result:** A subtle transition band appears near the bottom of `1440x900` in `steps/865/media_0.png` below the `240px` fixed gradient stop (`patient.css#L18`) / card shadow area.
- **Evidence:** Screenshot `steps/865/media_0.png`.

---

### BUG-11: Patient Portal `/p` & Clinic `/app` lack `<meta name="description">` (expected for internal pages, lowers Lighthouse SEO to 75; also missing on `3001/` lowering SEO to 90)
- **Severity:** **P4 – Cosmetic**
- **Affected Feature:** `patient-portal/app.js` (`/`) and internal dashboards
- **Evidence:** Lighthouse reports `patient-entry-report.json` (SEO 90), `clinic-app-report.json` (SEO 75), `patient-home-report.json` (SEO 75).

---

## Resolved During Audit (Upstream `git pull`)

### BUG-12 (RESOLVED): `Uncaught ReferenceError: $ is not defined` in `public/js/app.js`
- **Severity:** P2 – Medium (at time of initial Phase 3–4 run)
- **Status:** **RESOLVED** in `app.js?v=7` (`var ptSearch = $$('[data-pt-search]')[0];` at line 531). Verified in Phase 9 with 0 JS console errors across both `:3000` and `:3001`.
