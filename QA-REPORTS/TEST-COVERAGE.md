# Test Coverage Matrix — Svastha One QA Audit

**Status Legend:**
- **PASS:** Verified directly in live browser (`:3000` / `:3001`) and/or live HTTP probes + `npm test`.
- **FAIL:** Tested and defect observed (linked to Bug ID).
- **NOT TESTED:** Intentionally skipped to protect demo DB integrity (Section 2 non-destructive rules) or due to external/dev-mode dependencies; automated test coverage noted where present.

---

## 1. Account & Role Coverage Matrix

| Clinic Group | Plan | Role | Account | Login & Home | Nav & RBAC Matrix | Role Workflows Inspected | Password/Email Mutation | Overall Status |
|---|---|---|---|---|---|---|---|---|
| **Sunrise Dental** | Retain | Admin | `admin@sunrise-demo.test` | PASS | PASS (27/27 routes `200`) | PASS (Setup 8 tabs, Audit, Delete UI) | NOT TESTED (protected) | **PASS** |
| **Sunrise Dental** | Retain | Owner + Dentist | `priya@sunrise-demo.test` | PASS | PASS (20/27 `200`, 7 setup `403`) | PASS (Business/Chairside, 3D Chart, Billing, Reports, Team, Settings, Locations) | NOT TESTED (protected) | **PASS** |
| **Sunrise Dental** | Retain | Dentist (Qualified) | `arun@sunrise-demo.test` | PASS | PASS (`403` on Settings/Team/Billing/Messages) | PASS (Today flags, Education approve unlocked) | NOT TESTED (protected) | **PASS** |
| **Sunrise Dental** | Retain | Dentist (No Qual) | `neha@sunrise-demo.test` | PASS | PASS (same RBAC) | PASS (Content approval blocked, Credentials `Not recorded`) | NOT TESTED (protected) | **PASS** |
| **Sunrise Dental** | Retain | Receptionist | `desk@sunrise-demo.test` | PASS | PASS (`403` on Finance/Fees/Reports/Settings/Content) | PASS (Today, Queue, Messages 72%, Consent 3 channels, Lab handover, Read-only records) | NOT TESTED (protected) | **PASS** |
| **Sunrise Dental** | Retain | Lab Assistant | `lab@sunrise-demo.test` | PASS | PASS (`/app/lab` & `/done` `200`, rest `403`) | PASS (Lab card grid, Urgent sorting, Detail/Result/Reject UI) | NOT TESTED (protected) | **PASS** |
| **Kaveri Dental** | Core | Owner (Non-Dentist) | `owner@kaveri-demo.test` | PASS | PASS (`402` on Calls/Recalls/Content, `403` Setup) | PASS (Clinical write guard, Core pricing `₹4,999`/`₹5,899`) | NOT TESTED (protected) | **PASS** |
| **Metro Smile** | Retain | Owner (Non-Dentist) | `owner@metro-demo.test` | PASS | PASS | PASS (3-branch `/app/locations` Green/Amber/Red, clinic switcher) | NOT TESTED (protected) | **PASS** |
| **Patient Portal** | — | Patient (OTP) | `9000100022` (Karthik Kumar) | PASS | PASS (Portal isolation verified) | FAIL (BUG-01 booking links `404`, BUG-03 `/p/records` Rx filter) | NOT TESTED (erasure/cancel avoided) | **FAIL (Partial)** |

---

## 2. Route & Page Coverage Matrix

### A. Clinic App (`http://localhost:3000`)
| Route | Method | Auth / Role | Status | Notes |
|---|---|---|---|---|
| `/` | GET | Public | **PASS** | Blur curtain, no role/clinic leak, remembered user resume (`Continue (Name) →`) |
| `/login` | GET / POST | Public | **PASS** | Wrong password flash (`401` -> `302`), open redirect blocked, CSRF blocked |
| `/logout`, `/forget-user` | POST | Staff / Public | **PASS** | Clears session & `sv_last_user` cookie cleanly |
| `/lang` | POST | Public / Staff | **PASS** | EN ↔ தமிழ் toggle + draft banner + open-redirect guard |
| `/onboarding` | GET | Public | **PASS** | Locked (`403`) on seeded DB; full wizard covered in `npm test` |
| `/c/:slug` | GET | Public | **PASS** | Dentists, reg nos, fees, timings, preview vs published |
| `/c/:slug/learn/:article` | GET | Public | **FAIL** | **BUG-02:** `## Heading` + body merged inside single `<h2>` |
| `/c/:slug/book` | GET / POST | Public | **PASS** (GET/Validation) | Slots load, Sundays omitted, HTML5 validation works; live POST not submitted |
| `/privacy`, `/terms`, `/healthz` | GET | Public | **PASS** | `200 OK`, Staff sign-in nav only |
| `/p/login` (on `:3000`) | GET | Public | **PASS** | Returns `404` (strict portal isolation) |
| `/files/:id` | GET | Signed URL | **PASS** | Unsigned returns `404`; signed PDF/consent files open `200` |
| `/webhooks/whatsapp` | GET / POST | Secret | **PASS** | `403`/`401` on invalid secret, `200` on valid verify token |
| `/app` | GET | Staff | **PASS** | Role-specific Today views + Accessibility `BUG-04` (`select#cs-head`) |
| `/app/appointments` | GET / POST | Staff | **PASS** (GET) | Schedule, calendar widget, slot picker; live POST avoided |
| `/app/api/slots` | GET | Staff | **PASS** | `200` JSON slots on valid date, `400` on invalid date |
| `/app/queue` | GET | Staff | **PASS w/ Issue** | Board/List views, 4 columns; `BUG-06` mobile subnav wrap & empty box |
| `/app/calls`, `/app/recalls` | GET | Retain (`402` Core) | **PASS** | Call Today list & recall rules; Core returns `402` |
| `/app/patients`, `/app/patients/:id` | GET | Staff (`403` Lab) | **PASS** | Search, XSS escaping, 8 tabs, 3D Odontogram, no-delete rule, `BUG-09` search rail id |
| `/app/patients/:id/export.json` | GET | Staff | **PASS** | `200` JSON export; `302` unauthenticated |
| `/app/treatments` | GET | Staff | **PASS** | Active/Needs date/Completed/Abandoned filters |
| `/app/lab`, `/app/lab/done`, `/app/lab/:id` | GET | Staff / Lab | **PASS** | Multi-column `.lab-grid`, urgent sorting, 2-col detail view |
| `/app/consent/:id`, `/print.pdf` | GET | Staff (`consent_view`) | **PASS** | 3 signing options, Tamil template, printable PDF `200` |
| `/app/billing`, `/app/billing/fees`, `/app/billing/:id`, `/pdf` | GET | Desk / Owner / Admin | **PASS** | KPIs, open/paid bills, fee schedule, invoice PDF `200` |
| `/app/finance`, `/app/finance.csv` | GET | Owner / Admin | **PASS** | KPIs, 6-month trend bars, CSV export `200`, bad month handled gracefully |
| `/app/reports`, `/app/reports.csv` | GET | Dentist / Owner / Admin | **PASS** | Spline chart, no-show breakdown, repeaters, CSV export `200` |
| `/app/locations` | GET | Multi-branch Owner / Admin | **PASS** | 3-branch Metro comparison (Green/Amber/Red badges) |
| `/app/settings`, `/app/team`, `/app/messages`, `/app/content` | GET | Per-role caps | **PASS** | All tabs, credential checks, quota meter `72%`, education linter |
| `/app/setup`, `/branding`, `/website`, `/templates`, `/import`, `/compliance`, `/plan`, `/deletions` | GET | Admin (`403` others) | **PASS** | All 8 setup sub-pages verified `200 OK`, CSV template `200 OK` |
| `/app/my-settings` | GET | All Staff | **PASS** | Role-specific preferences, credentials read-only, change password/email UI |
| `/app/delete/*`, `/app/patients/:id/erase`, `/app/erasure/:id/approve` | POST | Admin / Owner | **NOT TESTED (live)** | `403` unauthorized guards verified; destructive live mutations skipped (covered in `npm test`) |

### B. Standalone Patient Portal (`http://localhost:3001`)
| Route | Method | Auth | Status | Notes |
|---|---|---|---|---|
| `/` | GET | Public | **PASS w/ Issue** | Greeting + quick resume; `BUG-05` `"Clinic workspace ready"` copy |
| `/p/login`, `/p/verify` | GET / POST | Public | **PASS** | Phone validation, dev OTP flash, wrong OTP rejected, valid OTP redirects to `/p` |
| `/p/logout`, `/p/forget` | POST | Patient / Public | **PASS** | Invalidates server session; `/p/logout` preserves `sv_last_patient` |
| `/p` | GET | Patient | **FAIL (Partial)** | Bento UI, Quick Search (`app.js?v=7` fixed), `BUG-01` `"Book a visit"` `404`, `BUG-03` `0 Rx`, `BUG-08` copy |
| `/p/teeth` | GET | Patient | **PASS** | Read-only 3D WebGL chart, missing tooth `48` hidden, Adult/Primary toggle, Dentist notes |
| `/p/appointments` | GET | Patient | **FAIL (Partial)** | Filter pills & `Dr.` formatting pass; `BUG-01` `"Book a visit"` `404`; cancel not mutated |
| `/p/records` | GET | Patient | **FAIL (Partial)** | PDF/Consent/Lab downloads `200`; `BUG-03` free-text Rx under `Reports`, correction lacks download |
| `/p/prescriptions/:id/pdf`, `/documents/:id/pdf`, `/bills/:id/pdf` | GET | Patient | **PASS** | Documents & Bill PDFs `200 application/pdf`; structured Rx PDF covered in `npm test` |
| `/p/privacy`, `/p/export.json` | GET | Patient | **PASS w/ Issue** | 4 interactive FAQs, EN/Tamil toggle, JSON export `200`; `BUG-01` `"Book a visit"` `404` |
| `/p/consent/:token` | GET / POST | One-time token | **PASS (404 invalid)** | Invalid token returns `404`; live signing covered in `npm test` |
| `/p/erasure`, `/p/consent` (mutate) | POST | Patient | **NOT TESTED (live)** | Avoided mutating demo patient `9000100022`; covered in `npm test` |
| `/app`, `/login`, `/c/:slug` (on `:3001`) | GET | Public | **PASS** | All return `404` (strict isolation) |
| `/sw.js`, `/manifest.webmanifest` | GET | Public | **PASS w/ Issue** | Served `200`; `BUG-07` `sw.js` references removed `/models/teeth.bin?v=1` |

---

## 3. Automated Test Suite Coverage
- **`npm test` (`test/*.test.js`):** **54/54 tests PASS** (covering compliance linter, retention scheduler, WhatsApp inbound/receptionist, lab workflow, consent phone/tablet/paper signing, billing/void/profit, 3D odontogram & tooth-to-billing linkage, structured prescriptions, RBAC, tenant isolation, erasure, DB migrations, and QA audit regression checks for `BUG-01`–`BUG-11`).
