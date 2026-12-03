/**
 * Who may do what. One table, used by route guards, navigation and page rendering, so a control
 * is only ever shown to someone who is allowed to use it.
 */
export const ROLE_LABEL = { admin: 'Admin', owner: 'Owner', dentist: 'Dentist', front_desk: 'Receptionist', lab: 'Lab' };
export const ROLE_ORDER = ['admin', 'owner', 'dentist', 'front_desk', 'lab'];
export const ROLE_HELP = {
  admin: 'Sets the clinic up: branding, website, templates, data import, branches and plan. The only role that can delete records. Cannot write clinical records.',
  owner: 'Runs the business: reports, billing, expenses, team, recalls and settings. Clinical actions only if the owner is also a dentist. Cannot delete records.',
  dentist: 'Treats patients: notes, prescriptions, tooth chart, consent forms, lab orders and education approval. No billing, team or settings.',
  front_desk: 'Runs reception: patients, appointments, queue, calls, messages, bills and consent signatures. Reads records but cannot write them.',
  lab: 'Processes lab orders and publishes results. Sees only the patient details printed on an order.'
};

const OPERATIONS = ['patients', 'appointments', 'queue', 'treatments', 'calls', 'records_view', 'lab_view', 'consent_view', 'equipment'];
const BASE = {
  admin: [...OPERATIONS, 'equipment_manage', 'messages', 'reports', 'billing', 'finance', 'settings', 'content', 'locations', 'setup', 'delete', 'consent_handle'],
  owner: [...OPERATIONS, 'equipment_manage', 'messages', 'reports', 'billing', 'finance', 'settings', 'content', 'locations'],
  dentist: [...OPERATIONS, 'reports', 'content', 'clinical', 'consent_handle'],
  front_desk: [...OPERATIONS, 'equipment_manage', 'messages', 'billing', 'consent_handle'],
  lab: ['lab_view', 'lab_process']
};

export const isClinician = (m) => !!m && (m.role === 'dentist' || (m.role === 'owner' && !!m.is_dentist));

export function capsFor(membership) {
  const caps = new Set(BASE[membership?.role] || []);
  if (isClinician(membership)) { caps.add('clinical'); caps.add('consent_handle'); }
  return caps;
}
export const can = (membership, cap) => capsFor(membership).has(cap);
/** Only a dentist (or dentist-owner) with a recorded qualification may approve clinical content. */
export const canApprove = (m) => isClinician(m) && !!m.qualification;

const DENIED = {
  setup: 'This page is for the clinic administrator account. Ask your Svastha One contact or the clinic admin.',
  delete: 'Only the clinic admin can delete records. You can add a correction, cancel or void instead.',
  settings: 'This page is for the clinic owner. If clinic settings need to change, ask the owner of {clinic}.',
  finance: 'Income, expenses and profit are available to the clinic owner.',
  billing: 'Billing is handled by reception and the clinic owner.',
  reports: 'Performance reports are available to the clinic owner and dentists.',
  messages: 'The WhatsApp log is managed by reception and the clinic owner.',
  clinical: 'Clinical actions require a Dentist profile.',
  consent_handle: 'Consent signatures are collected by the dentist or reception.',
  lab_process: 'Lab results are entered by the clinic\'s lab assistant.',
  content: 'Education articles are managed by dentists and the clinic owner.',
  locations: 'Comparing branches is available to the clinic owner.',
  patients: 'Your role does not open patient records. Use the lab queue.',
  equipment: 'Equipment tracking is available to clinic staff, dentists, and owners.',
  equipment_manage: 'Only reception, the clinic owner, or the admin can add or update equipment records. Dentists can flag issues.'
};
export const deniedMessage = (cap, clinicName) => (DENIED[cap] || 'Your role cannot open this page.').replace('{clinic}', clinicName);

/* ---------- plan features (price sheet) ---------- */
export const FEATURES = {
  retention: { test: (c) => c.plan === 'retain', name: 'Retain', label: 'Follow-ups, recalls, Call today and post-op check-ins are part of the Retain plan.' },
  receptionist: { test: (c) => c.plan === 'retain', name: 'Retain', label: 'The WhatsApp receptionist is part of the Retain plan.' },
  website: { test: (c) => !!c.discover, name: 'Discover', label: 'The clinic website is part of the Discover add-on.' },
  education: { test: (c) => c.plan === 'retain' || !!c.discover, name: 'Retain', label: 'The education library is part of the Retain plan or the Discover add-on.' }
};
export const planAllows = (clinic, feature) => FEATURES[feature].test(clinic);

/* ---------- default landing page per role ---------- */
export const homeFor = (role) => (role === 'lab' ? '/app/lab' : '/app');
