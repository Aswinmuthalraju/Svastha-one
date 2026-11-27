/**
 * Advertising and ethics linter for anything a clinic publishes (website, articles, profile).
 * Rules come from the blueprint. They are guidance to help clinics stay within the guidelines
 * and have NOT been confirmed by a lawyer. A pass means "no known issue", never legal advice.
 */
export const RULES = [
  { id: 'testimonial', label: 'Testimonials and patient reviews', source: 'Dental Council advertising advisory',
    re: /\b(testimonials?|patient reviews?|what (our )?(patients|clients) say|(five|5)[- ]star|rated \d(\.\d)?|reviews? from)\b/i },
  { id: 'before-after', label: 'Before/after photos', source: 'Dental Council advertising advisory',
    re: /\bbefore\s*(\/|and|&|-|\+)\s*after\b|\bsmile (makeover )?gallery\b|\btransformations?\b/i },
  { id: 'superlative', label: 'Superlatives and comparative claims', source: 'Dental Council advisory, ASCI',
    re: /\b(best|no\.?\s?1|number\s*one|top[- ]rated|top\s+dentist|leading|finest|unmatched|unrivall?ed|world[- ]class|premier|most (trusted|advanced|experienced)|award[- ]winning)\b|#1/i },
  { id: 'guarantee', label: 'Guarantees and absolute outcomes', source: 'ASCI Code',
    re: /\b(guarantee[ds]?|100\s?%|risk[- ]free|completely painless|zero pain|permanent(ly)? cure|miracle)\b/i },
  { id: 'inducement', label: 'Discounts, offers and urgency', source: 'Dentists Code of Ethics',
    re: /\b(discounts?|\d+\s?%\s?off|special offers?|limited[- ]time|hurry|book now|today only|last (few )?slots?|free (checkup|check-up|consultation|scaling|whitening)|cashback|combo (offer|pack))\b/i },
  { id: 'referral-reward', label: 'Rewards for referrals', source: 'Dentists Code of Ethics',
    re: /\b(refer (and|&) earn|referral (bonus|reward|discount)|earn (rewards?|points) for)\b/i },
  { id: 'drug-claim', label: 'Drug and cure claims', source: 'Drugs and Magic Remedies Act, 1954',
    re: /\b(cures?|miracle (drug|cure)|magic remed(y|ies)|herbal (cure|remedy) for)\b/i },
  { id: 'procedure-video', label: 'Procedure recordings', source: 'Dental Council advertising advisory',
    re: /\b(live (surgery|procedure)|procedure video|surgery video|watch (the )?procedure)\b/i }
];

/** Returns one entry per rule that matches: { rule, label, source, match }. */
export function lint(text) {
  const out = [];
  const t = String(text || '');
  for (const r of RULES) {
    const m = r.re.exec(t);
    if (m) out.push({ rule: r.id, label: r.label, source: r.source, match: m[0] });
  }
  return out;
}
export const lintAll = (fields) => Object.entries(fields).flatMap(([field, text]) => lint(text).map((v) => ({ ...v, field })));

/** Checklist of what a compliant public site needs before it can be published. */
export function siteReadiness({ clinic, doctors, services, about }) {
  const checks = [];
  const add = (ok, label, hint) => checks.push({ ok, label, hint });
  add(!!clinic.address, 'Address is listed', 'Add the clinic address in Settings.');
  add(!!clinic.phone, 'Phone number is listed', 'Add a phone number in Settings.');
  add(doctors.length > 0, 'At least one dentist is listed', 'Add a dentist in Team.');
  add(doctors.length > 0 && doctors.every((d) => d.council_reg && d.qualification),
    'Every dentist shows a qualification and State Dental Council number', 'Add both for each dentist in Team.');
  add(services.length > 0, 'Services are listed', 'Add at least one service.');
  add(services.every((s) => Number.isFinite(s.fee_min) && Number.isFinite(s.fee_max)), 'Every service shows a fee range', 'Add a minimum and maximum fee for each service.');
  const violations = lintAll({ about, ...Object.fromEntries(services.map((s, i) => [`service ${i + 1}`, `${s.name} ${s.description || ''}`])) });
  add(violations.length === 0, 'No testimonials, superlatives, guarantees or offers in the copy',
    violations.map((x) => `"${x.match}" (${x.field})`).join(', '));
  return { checks, violations, ready: checks.every((c) => c.ok) };
}
