# Svastha One: Product and Business Blueprint

*The complete digital front office for dental clinics in India. Flat fee. Zero commission. Built to keep patients coming back and help new ones find the clinic, within the rules.*

> **Status of this document:** Working blueprint for the two founders. Prices, numbers and legal points are **hypotheses to validate**, not facts. Anything marked ⚖️ must be confirmed by a lawyer or the clinic's dentist before we build on it.

---

## 1. What We Are Building

Svastha One is a multi-tenant SaaS platform that gives a dental clinic everything it needs to run its patient-facing side:

1. **Retention Engine**: makes sure patients finish treatments and return for recalls.
2. **WhatsApp Communication**: reminders, follow-ups, post-op check-ins.
3. **Online Booking**: patients book free slots from Google, WhatsApp or the clinic website.
4. **Patient PWA**: the patient's own records, prescriptions and appointments.
5. **Clinic Dashboard**: daily operations, roles, reports, recovered revenue.
6. **Compliant Website and Google Business Profile**: factual, rule-safe, built to be found.
7. **Education Content Library**: dentist-approved articles for search visibility.
8. **Multi-Location View**: for owners with several clinics.
9. **Integration Layer**: connects with the dental software the clinic already uses.

**One-line pitch:** *"We stop your clinic from losing patients you already have, make it easy for new patients to find and book you, and keep your digital presence within the rules. One flat monthly fee."*

### What we are not
- Not a marketplace (we do not sell visibility or take commission).
- Not a marketing agency (no manual campaign work per clinic).
- Not a custom software shop (one product, many clinics).

---

## 2. The Problem

### Patients
- Do not know when their turn is, so they wait without information.
- Start multi-sitting treatments (root canals, implants, aligners) and miss later sittings.
- Forget routine recalls such as 6-month cleanings.
- Keep prescriptions and X-rays as scattered WhatsApp photos.

### Clinics
- Lose revenue from incomplete treatment plans.
- Have no system for recalls. The receptionist chases patients manually, or not at all.
- Cannot rely on old marketing methods (see Section 11).
- Have no reliable digital presence, or one that carries legal risk.
- Cannot see which patients are slipping away.

---

## 3. Principles We Never Break

1. **Flat monthly fee.** No commission per patient, booking or lead. ⚖️
2. **Factual only.** No testimonials, before/after photos, procedure videos, superlatives ("best", "No. 1", "guaranteed painless"). ⚖️
3. **Dentist in the loop.** Clinical content goes live only after the clinic's dentist approves it.
4. **Patient data belongs to the clinic and the patient.** We are the processor.
5. **One codebase.** No per-clinic forks.
6. **Utility, not advertising.** Patient messages are about their care, not promotions.

---

## 4. Product Modules in Detail

### 4.1 Retention Engine (the core)

**Treatment-stage follow-ups**
- The dentist or front desk marks a treatment stage and sets the next sitting date.
- The system sends a WhatsApp reminder before the date (for example 2 days before).
- Patient replies: **1** confirm, **2** reschedule.
- No reply by the next day: the patient appears on the clinic's **"Call today"** list.
- Repeats for every sitting until the treatment is marked complete.

**Recall nudges**
- Automatic reminders for 6-month cleaning, 12-month check-up and X-ray, and other recall intervals the clinic defines.
- Sent in the patient's preferred language.
- Patients who do not respond move to a **lapsed patients** list for the clinic to call.

**Post-op check-in**
- 24 to 48 hours after a procedure: "How are you feeling? Reply 1 if fine, 2 if you have pain or swelling."
- A "2" flags the patient on the dashboard the same day.
- Terms make clear this is an **operational alert, not clinical monitoring**. The clinic owns the response.

**Recovered revenue tracking**
- The dashboard shows treatments completed after a reminder, recalls converted, and an estimated revenue figure using the clinic's own fee ranges.
- This is the number that justifies the subscription every month.

### 4.2 WhatsApp Communication Layer
- Delivered through a Business Solution Provider (Interakt, WATI, Gupshup or similar) rather than raw API.
- All templates written as **utility messages** (confirmations, reminders, follow-ups).
- Explicit opt-in collected at patient registration. ⚖️ (confirm how Meta classifies recall messages)
- Message costs are tracked per clinic and either bundled in a quota or passed through.
- Languages: English plus the regional language of each city we launch in, reviewed by native speakers.

### 4.3 Online Booking
- Patients see available slots and book from the clinic's Google profile, website, or a WhatsApp link.
- Booking is free for the patient and has **no urgency tricks or drip pricing**.
- Confirmation and 24-hour reminder go out automatically.
- Reduces phone calls to the front desk and no-shows.

### 4.4 Patient PWA (Progressive Web App)

A web app patients install from the browser. No app store, no download fees, one codebase for Android and iOS.

**What patients can do**
- See upcoming and past appointments.
- Book and reschedule.
- View prescriptions and treatment history (shared by the clinic).
- View uploaded X-rays and reports.
- See their treatment plan: which sitting they are on and what is next.
- Receive reminders through notifications and WhatsApp.
- Download their records.
- Manage consent and delete their data on request.

**How it works**
- Login with phone number and OTP (no passwords to forget).
- Installable to the home screen with an offline-friendly shell for records already loaded.
- The PWA is the patient's **own data space**. It is never an advertising surface: no offers, no promotions, no testimonials.

**Why a PWA first**
- Zero app-store cost and no store approval delays.
- Updates ship instantly.
- A native app can come later if usage justifies it.

**Honest caution:** many patients will never install anything. WhatsApp is the main channel and the PWA is the "home" behind it. A WhatsApp message can deep-link straight into the relevant PWA page, so patients do not need to install it to use it.

### 4.5 Clinic Dashboard and Front Desk Console
- **Today view:** appointments, who is waiting, who is next.
- **Queue console:** call next patient, mark in-consult, mark procedure. This also powers a "you're next" WhatsApp message.
- **Treatment tracker:** every active multi-sitting treatment and its stage.
- **Call lists:** non-responders, lapsed recalls, flagged post-op patients.
- **Roles:** owner, dentist, front desk, each with different permissions.
- **Reports:** monthly summary of appointments, no-shows, recalls sent and converted, treatment completion rate, recovered revenue.

### 4.6 Compliant Website and Google Business Profile

**Website (hosted by us)**
- Doctor names, recognised qualifications (BDS/MDS), State Dental Council registration numbers.
- Services list with fee ranges, address, timings, map.
- Booking button.
- No testimonials, no before/after photos, no superlatives. ⚖️

**Google Business Profile**
- Accurate name, address, hours, services, real clinic photos.
- Booking link enabled.
- Responses to organic reviews only. **No review solicitation and no incentives.** ⚖️

### 4.7 Education Content Library
- Templated articles and infographics on oral health, drafted with AI help and **approved by the clinic's dentist with one click** before going live.
- Pages are informational. **No "Book Now" button on educational pages.** ⚖️
- Content also supports local search visibility (Section 7).

### 4.8 Multi-Location (Owner View)
- One login to see all clinics.
- Compare no-show rate, recall rate and treatment completion across locations.
- Owner sees everything. Each clinic manager sees only their own.

### 4.9 Integration Layer (connectors)
See Section 8.

### 4.10 Compliance Audit (one-time service)
- Review of the clinic's existing website, Instagram and Google profile against the current advisory and code, as a **checklist with a written remediation list**.
- Positioned as a guidance checklist, not legal advice, until a lawyer scopes it. ⚖️

---

## 5. What We Will Not Build

| Feature | Reason |
|---|---|
| Patient testimonials or reviews on site or app | Advertising rules ⚖️ |
| Before/after photos | Advertising rules ⚖️ |
| Procedure recording or broadcasting | Advertising rules ⚖️ |
| Commission per patient, booking or lead | Code of ethics ⚖️ |
| Symptom checker that diagnoses or suggests drugs | Clinical and legal risk |
| "Best dentist" or "guaranteed" copy | Advertising rules ⚖️ |
| Non-dentist influencer promotion | Advertising rules ⚖️ |
| Drip pricing, fake urgency in booking | Consumer protection |
| Camp or drive acquisition features | Needs a lawyer's review first ⚖️ |
| Drug or product endorsements | Legal risk |
| Per-clinic custom code forks | Kills scalability |

---

## 6. Customer Retention (Clinic-Side and Patient-Side)

### Keeping patients with the clinic
1. Reminders before every sitting, and recalls on schedule.
2. Call lists so staff only act on exceptions.
3. Easy rescheduling by WhatsApp reply, so a missed slot becomes a moved slot, not a lost patient.
4. Post-op check-ins that show the clinic cares, without asking for reviews.
5. A treatment-plan view in the PWA so patients understand what is left.

### Keeping clinics with Svastha One
1. **Recovered revenue on the dashboard.** Every month the clinic sees what the product earned them.
2. **Switching cost:** their patient history, schedules and recall rules live in the system.
3. **Annual plans** with a discount, paid upfront.
4. **Monthly report** automatically sent to the owner.
5. **Fast support** on WhatsApp for clinic staff.
6. **Success check-in** at day 30, 60 and 90 of onboarding: are staff actually logging data?

### The biggest retention risk for us
If front-desk staff stop entering stages and dates, the engine has nothing to run on. Mitigations:
- One-tap stage buttons and WhatsApp-bot commands.
- The dentist sets the next sitting date at the chair.
- A weekly "data health" alert to the owner if entries drop.
- Imports from existing software through connectors.

---

## 7. Bringing New Patients (Within the Rules)

We cannot promise "X new patients". We can promise "easier to be found, easier to book."

1. **Google Business Profile plus booking button.** Searches like "dentist near me" lead straight to a booking.
2. **Local service pages.** Factual pages such as "Root canal treatment in [area]" with doctor details and fee ranges.
3. **Dentist-approved education content.** Helpful and non-promotional, supports organic search.
4. **Patient-to-patient sharing.** A booking link patients can send on WhatsApp. **No money, discounts or rewards for referrals** unless a lawyer clears it. ⚖️
5. **Family and household linking.** One patient's account can include family members, so recalls cover the whole household.
6. **Reactivation of lapsed patients.** Often the cheapest "new" patients are people who have not visited in over a year.
7. **Community education talks** (schools, workplaces, residents' associations) led by the dentist. Check rules on camps first. ⚖️
8. **Online booking inside the clinic's own channels** (website, Google, WhatsApp).

### Ideas to explore later
- Referral relationships between general dentists and specialists, with **no per-patient payments**. ⚖️
- Partnerships with local clinics and labs for shared patient-education material.

---

## 8. Integration with Existing Clinic Software

Many clinics already use dental practice software. We do not rebuild theirs for every clinic. We connect to it.

### Approach
1. **Build connectors once** for the 3 to 4 most common dental software tools, then reuse across clinics.
2. **CSV and Excel import** as a universal fallback for any other software.
3. **Standard data model:** patients, appointments, treatments, stages, dates. Every connector maps into it.
4. **Paid setup service** for each clinic: data migration, connector configuration, staff training.

### What we do not do
- We do not fork the product per clinic.
- Special requests are quoted separately and built as configurable options, not custom branches.

### Where it fits as a service
- **Starter setup (CSV import and training):** included in annual plans or a small fee.
- **Integration setup (connector and migration):** one-time paid service.
- **Full migration or workflow redesign:** one-time project fee, kept bounded.

---

## 9. Revenue Model

All numbers are **starting hypotheses** to be tested with real clinics.

### 9.1 Recurring subscriptions (per clinic)

| Plan | Price (hypothesis) | Includes |
|---|---|---|
| **Starter** | ₹2,999 to ₹3,999 / month | Retention engine, WhatsApp reminders and recalls, booking, dashboard, basic PWA, message quota |
| **Growth** | ₹5,999 to ₹7,999 / month | Starter plus compliant website, Google Business Profile management, content library, multi-user roles, monthly report, higher message quota |
| **Multi-Location** | ₹12,999+ / month for 2 to 5 clinics | Growth plus consolidated dashboard, cross-clinic reporting, role-based access |

### 9.2 One-time services
| Service | Price (hypothesis) |
|---|---|
| Setup and training | ₹5,000 to ₹10,000 |
| Integration setup (connector and data migration) | ₹10,000 to ₹25,000 |
| Compliance checklist audit | ₹5,000 to ₹10,000 |
| Extra content packs | ₹1,500 to ₹2,500 / month (optional) |

### 9.3 Other revenue levers
- **Annual prepay discount** (for example 2 months free). Improves cash flow and lowers churn.
- **Message overage:** WhatsApp usage beyond the quota is charged at cost plus a small margin.
- **Add-on clinics:** extra locations at a lower per-clinic rate.

### 9.4 What we never charge
Commission per patient, per booking or per lead. ⚖️

### 9.5 Illustrative revenue (not a forecast)

| Paying clinics | Average monthly fee | Monthly recurring revenue |
|---|---|---|
| 10 | ₹4,000 | ₹40,000 |
| 50 | ₹5,000 | ₹2,50,000 |
| 100 | ₹5,500 | ₹5,50,000 |

Setup fees come on top. Costs to subtract: WhatsApp messages, hosting, GST, payment fees, support time, and churn.

### 9.6 Unit economics to track from day one
- Cost per clinic of WhatsApp messages, hosting and support.
- Time spent onboarding each clinic.
- Monthly and annual churn.
- Recovered revenue per clinic (the proof for renewals and sales).

---

## 10. Go-To-Market

1. **Dentist interviews first** (15 to 20). Learn current software, pain points and willingness to log data.
2. **Free pilot with one clinic** for 2 months, with weekly check-ins.
3. **Measure:** sittings recovered, recalls converted, no-show change. These numbers become the sales material.
4. **Convert to paid** and ask for a written case study (factual, and checked against advertising rules, no patient testimonials). ⚖️
5. **Sell clinic by clinic** through the owner's network: dental associations, college alumni, local dentist groups.
6. **Owner with a second clinic** becomes a Multi-Location upsell.
7. **Onboarding as a checklist:** clinic details, doctor credentials, fee ranges, WhatsApp setup, data import, staff training, go-live.

---

## 11. Regulatory and Legal Map ⚖️

*Everything here comes from the original plan and has not been independently verified. A healthcare lawyer must confirm each row before launch.*

| Area | What it means for us |
|---|---|
| Dental Council advisory on advertising (cited as Oct 2026) | No testimonials, before/after photos, procedure recordings or exaggerated promotion |
| Dentists Code of Ethics (2014) | No commission per patient, no canvassers, factual website claims only, no disguised advertising as "education" |
| Drugs and Magic Remedies Act, 1954 | No advertising of drugs for listed conditions |
| ASCI Code | No misleading claims or dark patterns in content we publish |
| **DPDP Act (data protection)** | Consent, notice, security, breach duties, data-processor contract, extra care for minors, cross-border transfer rules |
| WhatsApp / Meta policies | Opt-in, template categories, per-message pricing |
| GST and payment rules | Invoicing, recurring billing |

### Legal actions we need
1. Lawyer review of the advertising rules table above.
2. DPDP review: consent flow, privacy notice, data-processing agreement.
3. Terms of service with limitation of liability, and a clear statement that post-op alerts are operational, not clinical.
4. Wording rule: say **"we help you stay within the guidelines"**, never **"we keep you licensed."**

---

## 12. Data Protection and Security

- Collect the **minimum** needed for each feature.
- Consent captured at registration, with an easy way to withdraw and delete.
- Indian-region hosting, encryption in transit and at rest, daily backups.
- Role-based access inside each clinic.
- Per-clinic data isolation (multi-tenant with strict separation).
- Audit logs for who viewed or changed patient records.
- **No identifiable patient data sent to LLMs.** AI is used for drafting generic education content only.
- Breach response plan written before launch.
- Medical files (X-rays, prescriptions) stored in encrypted object storage with expiring access links.

---

## 13. Technical Architecture (High Level)

- **Frontend:** web dashboard for clinics, PWA for patients.
- **Backend:** multi-tenant API, with every record scoped to a clinic.
- **Database:** managed relational database with backups.
- **Job scheduler:** drives reminders, recalls and post-op check-ins.
- **WhatsApp:** through a BSP API, with webhook handling for replies.
- **Storage:** encrypted object storage for files.
- **Integration service:** connectors and importers, separate from core logic.
- **Config-driven clinics:** fees, languages, recall intervals, templates and branding set per clinic in the database, never in code.
- **Monitoring:** error tracking, uptime alerts, message delivery tracking.

---

## 14. Roadmap

### Phase 1: Prove the core (about 3 months)
- Retention engine, WhatsApp reminders, booking, dashboard, basic PWA.
- One pilot clinic, then 2 to 5 paid clinics.
- DPDP basics and contract in place.

### Phase 2: Be found (months 4 to 8)
- Compliant website, Google Business Profile management, content library.
- First connector for the most common dental software.
- Monthly reports and recovered-revenue dashboard polished.

### Phase 3: Scale (months 9 to 14)
- Multi-location dashboard.
- More connectors, bulk onboarding tools.
- Family accounts, expanded PWA features.
- More languages.

### Phase 4: Expand (after proving the model)
- Evaluate native app, more clinic types, other cities and states.

---

## 15. Risks and How We Handle Them

| Risk | Handling |
|---|---|
| Staff do not enter data | One-tap capture, bot commands, imports, data-health alerts |
| Strong existing competitors | Focus on the narrow wedge (missed sittings and recalls), study competitors feature by feature |
| WhatsApp cost and approval issues | Use a BSP, utility-only templates, message quotas in pricing |
| Legal or advertising mistakes | Lawyer review, dentist approval of content, strict "what we don't build" list |
| Data breach | Minimal data, encryption, access logs, breach plan |
| Over-building before validation | Phase gates tied to real clinic results |
| Becoming an agency | One product, paid setup, no forks |
| Churn | Recovered-revenue dashboard, annual plans, onboarding check-ins |
| Founder bandwidth | Strict phase order, clear split of responsibilities between the two of us |

---

## 16. Open Questions to Answer Next

1. Which dental practice software do clinics in our first city use most?
2. Will front-desk staff really log stages, and how much effort is acceptable?
3. How does Meta classify our recall messages in practice?
4. What do clinics currently pay for similar tools, and what do they dislike?
5. Which advertising and ethics rules were actually confirmed by a lawyer?
6. Which first city and language do we launch in?
7. What will we charge for integration setup, and what does it really cost us?
8. How do we split roles between the two founders?

---

## 17. Positioning (for conversations with dentists and with each other)

> *"Practo rents you patients. Dental software stores your records. Svastha One keeps the patients you already have, helps new ones find and book you, and keeps your digital presence within the guidelines. Flat fee, no commission."*

**Three things to remember**
1. We are not a marketplace, so we can say no to risky requests without losing money.
2. We are not an agency, so the product does the recurring work.
3. We sell recovered revenue, with compliance as the reason the clinic can trust us.

---

*Next step: start the dentist interviews, and use the answers to update Section 16 first.*
