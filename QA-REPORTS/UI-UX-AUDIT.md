# UI/UX, Responsive & Accessibility Audit — Svastha One

---

## 1. Design System & Visual Quality Overview
- **Clinic App (`:3000`):** Implements the DentRa Glassmorphic Bento redesign + doctor-first simplification pass cleanly: sticky frosted header (`.d-header`), centered pill nav (`.d-pill-nav`), slide-out live queue drawer (`.d-rail`), calm pastel queue cards, Bento KPI strip, interactive dot-grid calendar, SVG spline chart, and WebGL 3D odontogram.
- **Patient Portal (`:3001`):** Warm sand & pastel bento mobile-first design with sketch line-art SVGs, treatment plan sitting stepper, read-only 3D odontogram, interactive FAQs, and adaptive bottom-dock (phone/tablet) vs top-pill (desktop `>= 1100px`) navigation.
- **Light Mode Enforcement:** Confirmed via Chrome DevTools `colorScheme: "dark"` emulation on `/app` — `data-theme="light"` and `color-scheme: light` keep both portals strictly in light mode.

---

## 2. Responsive Viewport Matrix

| App / Route | `1600×900` (Wide) | `1440×900` (Desktop) | `1366×768` (Laptop) | `820×1180` / `768×1024` (Tablet) | `390×844` (Mobile) | `360×800` (Small Mobile) |
|---|---|---|---|---|---|---|
| Clinic `/` & `/login` | — | **PASS** | — | — | — | — |
| Clinic `/app` (Today) | **PASS** (full width, 0 dead space) | **PASS** | **PASS** | **PASS** | — | **PASS** (`₹18,200 open` wraps cleanly) |
| Clinic `/app/patients` | — | **PASS** | **PASS** | — | — | **PASS** (stacked cards, 0 overflow) |
| Clinic `/app/queue` | — | **PASS** | — | — | **PASS w/ Minor Issue** (BUG-06) | — |
| Patient `/` | — | **PASS** | — | — | — | — |
| Patient `/p` (Home) | — | **PASS** | — | **PASS** (bottom `.pa-nav`, 2-col Bento) | **PASS** (bottom `.pa-nav`, 2×2 Bento) | **PASS** (0 clipping/overflow) |
| Patient `/p/teeth` | — | **PASS** | — | — | — | — |
| Patient `/p/records` | — | **PASS** (BUG-03 filter logic) | — | — | — | — |

---

## 3. Lighthouse Audit Summary (Desktop)

| URL | Mode | Accessibility | Best Practices | SEO | Agentic Browsing | Key Findings |
|---|---|---:|---:|---:|---:|---|
| `http://localhost:3000/c/sunrise-dental` | Navigation | **100** | **100** | **100** | **100** | 51 audits passed, 0 failed. |
| `http://localhost:3000/app` (Auth) | Snapshot | **95** | **100** | **75** | **0** | **`select-name` failed (`0`)** on `select#cs-head` (`<label class="hide">` uses `display: none`). Missing `<meta name="description">`. |
| `http://localhost:3001/` | Navigation | **100** | **100** | **90** | **100** | CLS `0.04`. Missing `<meta name="description">`. |
| `http://localhost:3001/p` (Auth) | Snapshot | **100** | **100** | **75** | **100** | Missing `<meta name="description">`. |

---

## 4. UI/UX, Copy & Accessibility Findings (All Remediated)
1. **Accessibility (`BUG-04` — RESOLVED):** Replaced `.hide` (`display: none`) with `.sr-only` and `aria-label` on `select#cs-head`, `select#pc`, and `input#q`; added `id`/`name` on rail search (`BUG-09`).
2. **Article Typography (`BUG-02` — RESOLVED):** Fixed `## Heading\nBody` splitting in `src/routes/public.js`.
3. **Patient Portal Booking Dead-End (`BUG-01` — RESOLVED):** Updated all Patient Portal `"Book a visit"` CTAs to `${D.bookingLink(clinic)}`.
4. **Patient Portal Records Categorization (`BUG-03` — RESOLVED):** Free-text prescriptions (`documents.kind = 'prescription'`) now count under `Rx`, filter under `Prescriptions`, and correction rows link to `/p/documents/:parentId/pdf`.
5. **Blur Curtain Copy (`BUG-05` — RESOLVED):** Patient Portal entry curtain displays `"Your dental care portal"`.
6. **Mobile Queue Subnav Pill (`BUG-06` — RESOLVED):** `.tabs.subnav` scrolls cleanly in one row on mobile (`<= 767px`) and empty queue columns show descriptive empty states.
7. **Microcopy & Metadata (`BUG-08`, `BUG-10`, `BUG-11` — RESOLVED):** Fixed `"Due balance"` / `"₹0"`, `"1 Bill"` singularization, desktop background gradient banding, and fallback `<meta name="description">`.
8. **Keyboard & Focus:** Skip-to-content link (`.skip`), `Esc` dismissal for popovers (`.d-pop`, `.pa-pop`), blur curtain, and slide-out queue drawer (`.d-rail`) all function properly.
9. **3D Odontogram Usability:** Procedural WebGL tooth meshes, gum toggle (`Hide gums`), camera presets (`Front / Upper / Lower / Left / Right`), and 2D chart toggle work smoothly on both Clinic (`3000`) and Patient (`3001`) views with zero console errors.
