# Test Evidence Index — Svastha One QA Audit

## 1. Lighthouse Reports (Copied into `QA-REPORTS/TEST-EVIDENCE/lighthouse/`)
- [clinic-public-report.json](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/QA-REPORTS/TEST-EVIDENCE/lighthouse/clinic-public-report.json) / [clinic-public-report.html](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/QA-REPORTS/TEST-EVIDENCE/lighthouse/clinic-public-report.html) — `http://localhost:3000/c/sunrise-dental` (Accessibility 100, Best Practices 100, SEO 100, Agentic Browsing 100)
- [clinic-app-report.json](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/QA-REPORTS/TEST-EVIDENCE/lighthouse/clinic-app-report.json) / [clinic-app-report.html](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/QA-REPORTS/TEST-EVIDENCE/lighthouse/clinic-app-report.html) — `http://localhost:3000/app` authenticated snapshot (Accessibility 95 [`select-name` failure on `select#cs-head`], Best Practices 100, SEO 75, Agentic Browsing 0)
- [patient-entry-report.json](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/QA-REPORTS/TEST-EVIDENCE/lighthouse/patient-entry-report.json) / [patient-entry-report.html](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/QA-REPORTS/TEST-EVIDENCE/lighthouse/patient-entry-report.html) — `http://localhost:3001/` (Accessibility 100, Best Practices 100, SEO 90, Agentic Browsing 100)
- [patient-home-report.json](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/QA-REPORTS/TEST-EVIDENCE/lighthouse/patient-home-report.json) / [patient-home-report.html](file:///c:/Users/LAKSHMI%20NARAYANAN/OneDrive/Desktop/Svastha-one/QA-REPORTS/TEST-EVIDENCE/lighthouse/patient-home-report.html) — `http://localhost:3001/p` authenticated snapshot (Accessibility 100, Best Practices 100, SEO 75, Agentic Browsing 100)

## 2. Browser Subagent Screenshots & Recordings
*(Captured by Chrome DevTools browser subagent [`b0520d46-2d7d-4be1-b2c9-c3d670b6e082`](conversation://b0520d46-2d7d-4be1-b2c9-c3d670b6e082); stored in the subagent's brain artifacts directory)*

### Defect Evidence
- **BUG-01 (`404` on Patient Portal "Book a visit"):** `.../b0520d46-2d7d-4be1-b2c9-c3d670b6e082/.system_generated/steps/924/media_0.png` (inspected & verified)
- **BUG-02 (Public Education Article `<h2>` merging heading + body):** `.../b0520d46-2d7d-4be1-b2c9-c3d670b6e082/.system_generated/steps/110/media_0.png` (inspected & verified)
- **BUG-03 (Patient `/p/records` misclassifying free-text Rx under Reports + missing download on addendum):** `.../b0520d46-2d7d-4be1-b2c9-c3d670b6e082/.system_generated/steps/929/media_0.png` & `steps/865/media_0.png` (inspected & verified)
- **BUG-05 (Patient Portal blur curtain `"Clinic workspace ready"`):** `.../b0520d46-2d7d-4be1-b2c9-c3d670b6e082/.system_generated/steps/159/media_0.png` (inspected & verified)
- **BUG-06 (`390x844` mobile Queue subnav pill wrap & blank column box):** `.../b0520d46-2d7d-4be1-b2c9-c3d670b6e082/.system_generated/steps/772/media_0.png` (inspected & verified)

### Feature & Responsive Verification Screenshots
- Clinic `/` Blur Curtain & EN/Tamil Greeting: `steps/30/media_0.png`, `steps/38/media_0.png`, `steps/48/media_0.png`
- Login Invalid Flash & Public Site & Booking: `steps/92/media_0.png`, `steps/101/media_0.png`, `steps/119/media_0.png`, `steps/128/media_0.png`, `steps/139/media_0.png`
- Admin `/app` & Slide-Out Queue Drawer: `steps/299/media_0.png`, `steps/306/media_0.png`
- Owner+Dentist Business / Chairside / 3D Odontogram / Tooth 14 Editor: `steps/359/media_0.png`, `steps/365/media_0.png`, `steps/377/media_0.png`, `steps/391/media_0.png`
- Receptionist, Lab Grid, Metro Multi-Branch Locations: `steps/614/media_0.png`, `steps/668/media_0.png`, `steps/730/media_0.png`
- Clinic Responsive (`1600x900` dark-emulated, `1366x768`, `820x1180`, `360x800`): `steps/752/media_0.png`, `steps/759/media_0.png`, `steps/1061/media_0.png`, `steps/1066/media_0.png`, `steps/1071/media_0.png`, `steps/1077/media_0.png`
- Patient Portal Entry, OTP, Home (`1440`, `768`, `390`, `360`), 3D Teeth (Adult/Primary), Visits, Consent PDF, Privacy/FAQs/Tamil: `steps/168`, `183`, `834`, `842`, `850`, `865`, `888`, `901`, `909`, `975`, `985`, `1002`, `1014`, `1019`, `1024` (`media_0.png`)
- Video Recordings: `recording.mp4` through `recording_71.mp4` in `C:/Users/LAKSHMI NARAYANAN/.gemini/antigravity/brain/b0520d46-2d7d-4be1-b2c9-c3d670b6e082/`
