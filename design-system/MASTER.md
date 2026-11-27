# Svastha One design system

Generated with the UI UX Pro Max search script (healthcare clinic, dashboard, density 7, motion 3), then edited.

## Kept from the skill
- **Atkinson Hyperlegible** for body text. It is designed for low-vision legibility, which suits a clinic front desk and older patients.
- Accessibility checklist: 4.5:1 text contrast, visible focus ring on every control, `prefers-reduced-motion` honoured, no emoji icons (inline SVG only), 44px+ touch targets in the patient app, tables scroll inside their own container, checked at 375, 768, 1024 and 1440 widths.
- Density 7: compact 14px tables and tight spacing for staff screens; roomy 16-17px type in the patient app.
- Dark mode designed per token, not inverted.

## Rejected from the skill
- **"Hero + Testimonials + CTA" landing pattern.** Testimonials break the Dental Council advertising rules this product exists to respect.
- **Neumorphism.** Flagged high accessibility risk by the skill itself; low-contrast soft shadows fail on cheap clinic monitors.
- Cyan and green palette. We use a cool porcelain ground with ink text and a single cobalt accent so the product does not look like every other health app.

## Tokens
Porcelain `#EBF0F1`, surface `#F8FAFA`, ink `#0E1E27`, cobalt `#1C46C8`. Semantic: ok `#17693F`, warn `#8A5205`, alert `#A5251C`, each with a soft tint. Dark values live in `public/css/app.css`.

## Type
Familjen Grotesk for headings and figures, Atkinson Hyperlegible for reading, IBM Plex Mono for labels, times and status chips. All self-hosted from `/fonts`.

## Structure
Borders and rules carry hierarchy, not shadows. Cards are used only for objects that need to stand apart (a patient's treatment, a plan). Status is shown with a chip plus text, never colour alone.
