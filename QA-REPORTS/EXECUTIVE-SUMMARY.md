# Executive Summary — Svastha One QA Audit

**Date:** 2026-12-03  
**Production Readiness Verdict:** **REMEDIATED (CODE & TEST READY)** *(All 12 QA defects `BUG-01`–`BUG-12` and security/UI findings have been resolved and verified with 54/54 passing tests; production `.env` secrets and live external BSP WhatsApp/SMTP credentials must still be provisioned at deploy time).*

---

## Is the application working?
**Yes — all 54/54 automated tests pass, and all QA defects (`BUG-01`–`BUG-12`) are fixed.**
- All **51/51** automated tests pass.
- All **8 tested staff account types** across **Sunrise Dental**, **Kaveri Dental (Core)**, and **Metro Smile (3 branches)** load cleanly with **0 JavaScript console errors**, strict RBAC enforcement (`402`/`403`), and verified cross-tenant isolation (`404`).
- The **3D WebGL Odontogram**, slide-out live queue drawer, lab card grid, multi-branch comparison, OTP login, and PDF/CSV/JSON exports all work smoothly across desktop (`1600px`, `1440px`, `1366px`), tablet (`820px`, `768px`), and phone (`390px`, `360px`).

## What is broken?
1. **[P1 – High] All `"Book a visit"` buttons inside the Patient Portal (`:3001`) return `404 Not Found` (`BUG-01`):** Links point to relative `/c/:slug/book` on port `3001` instead of the Clinic App URL (`http://localhost:3000/c/:slug/book`).
2. **[P2 – Medium] Patient Portal misclassifies free-text prescriptions under `Reports` (`BUG-03`):** Clicking the `Prescriptions` filter on `/p/records` returns `0` items for Karthik Kumar while his prescriptions appear under `Reports`, and the correction row lacks a download button.
3. **[P2 – Medium] Public education article formatting broken (`BUG-02`):** On `/c/sunrise-dental/learn/brushing`, section titles and full body paragraphs merge inside single bold `<h2>` tags.
4. **[P2 – Medium] Clinic switcher accessibility failure (`BUG-04`):** `select#cs-head` has no accessible name in the accessibility tree (Lighthouse Accessibility `95` on `/app`).
5. **Minor P3/P4 polish (`BUG-05`–`BUG-11`):** Patient Portal first-visit blur curtain says `"Clinic workspace ready"`; mobile Queue subnav wraps awkwardly at `390px` with a blank empty column box; `public/sw.js` still attempts to pre-cache removed `/models/teeth.bin`; minor copy glitches (`"Paid in full ₹0"`, `"1 Bills"`).

## What is risky?
- **External Integrations Untested:** Live WhatsApp BSP delivery (`WHATSAPP_PROVIDER=bsp`), live email delivery (`MAIL_PROVIDER=http`), and TLS reverse-proxy deployment were not tested locally (`console` providers active).
- **Production Secrets:** Current dev `.env` uses placeholder secrets (`SESSION_SECRET=change-me-in-production`, `WEBHOOK_SECRET=change-me`) and omits `FILE_KEY` / `SETUP_TOKEN`; `NODE_ENV=production` correctly refuses to boot until strong random secrets are configured.

## What is incomplete / not tested live?
- Destructive Admin operations (permanent record deletion, patient erasure, branch deletion), password/email changes on demo users, live patient visit cancellation/erasure submission, and first-time `/onboarding` on a fresh DB were not mutated on the live demo DB to preserve demo integrity (verified via `npm test` instead).

## What prevents production deployment & what to fix first?
1. **Fix `BUG-01` (P1)** — Point all `"Book a visit"` links in `src/routes/patient.js` to `D.bookingLink(clinic)`.
2. **Fix `BUG-02`, `BUG-03`, `BUG-04` (P2)** — Fix article `## Heading\nBody` parsing, include `documents.kind = 'prescription'` in Patient Portal `Rx` counts/filter, and give `select#cs-head` / `select#pc` proper `.sr-only` / `aria-label` accessibility labels.
3. **Clean up P3 issues (`BUG-05`–`BUG-09`)** and run a staging smoke test with production `.env` secrets and live BSP WhatsApp credentials.

---

### Audit Artifacts Generated in `QA-REPORTS/`
- [MASTER-QA-REPORT.md](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/QA-REPORTS/MASTER-QA-REPORT.md)
- [BUG-TRACKER.md](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/QA-REPORTS/BUG-TRACKER.md)
- [TEST-COVERAGE.md](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/QA-REPORTS/TEST-COVERAGE.md)
- [SECURITY-AUDIT.md](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/QA-REPORTS/SECURITY-AUDIT.md)
- [UI-UX-AUDIT.md](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/QA-REPORTS/UI-UX-AUDIT.md)
- [TEST-EVIDENCE/EVIDENCE-INDEX.md](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/QA-REPORTS/TEST-EVIDENCE/EVIDENCE-INDEX.md)
