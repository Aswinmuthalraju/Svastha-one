/**
 * Public price list, copied from docs/svastha-one-price-sheet.md (Part 1). All amounts are whole
 * rupees before GST. Costs, margins, price floors and Studio rates are private and are NOT in this
 * codebase: never add them to anything a clinic can see.
 */
export const GST_RATE = 0.18;
export const withGst = (n) => n + Math.round(n * GST_RATE);

export const PLANS = {
  core: {
    name: 'Core',
    summary: 'The daily running of the clinic.',
    includes: ['Booking and queue', 'Patient records and dentist module', 'Billing, expenses and profit', 'Owner dashboard for all branches', 'WhatsApp confirmation and day-before reminder', 'Setup and data move']
  },
  retain: {
    name: 'Retain',
    summary: 'Everything in Core, plus the features that bring patients back.',
    includes: ['Follow-ups for treatments with many visits', 'Check-up and cleaning recalls', 'Call today list', 'After-treatment check-in', 'WhatsApp text receptionist', 'Recovered revenue report']
  }
};
const BRANCH = { core: [4999, 3299, 2799], retain: [5499, 3799, 3299] };
const FOUNDING = { core: 3999, retain: 4499 };
export const FOUNDING_NOTE = 'Founding clinic price: first 10 clinics, first branch only, fixed for 12 months.';
export const YEARLY_MONTHS_PAID = 10;

export const FAIR_USE = { staffLogins: 5, doctors: 2, storageGb: 50, messages: 1000, receptionistChats: 300 };
export const EXTRAS = [
  ['Extra doctor (more than 2)', 499, 'per month'],
  ['Extra staff login (more than 5)', 149, 'per month'],
  ['Extra storage, each 50 GB', 199, 'per month'],
  ['Extra reminder-type WhatsApp message (after 1,000)', 0.25, 'each'],
  ['Extra promotional-type WhatsApp message', 1.5, 'each'],
  ['Extra data move, each 2,000 patients or messy data', 2999, 'once'],
  ['Extra online staff training session', 999, 'each']
];
export const DISCOVER = { build: 3999, monthly: 499, freeMonths: 12 };
export const TERMS = ['14-day free trial with sample patients.', 'Minimum 3 months, then cancel any time on the monthly plan.', 'Setup and data move are free within the fair-use limits.', 'Yearly plan: pay upfront, 10 months for 12.'];

/** Monthly price before GST for the branch at position `index` (0 = first branch). */
export function monthlyPrice(plan, index = 0, founding = false) {
  const tier = BRANCH[plan][Math.min(index, 2)];
  return founding && index === 0 ? FOUNDING[plan] : tier;
}

export function quote({ plan, branchIndex = 0, founding = false, cycle = 'monthly' }) {
  const monthly = monthlyPrice(plan, branchIndex, founding);
  const amount = cycle === 'yearly' ? monthly * YEARLY_MONTHS_PAID : monthly;
  return { plan, branchIndex, cycle, monthly, beforeGst: amount, gst: withGst(amount) - amount, total: withGst(amount) };
}
