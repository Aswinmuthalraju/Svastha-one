/** What a clinic needs before go-live, shown to the admin (and to the owner until finished). */
import * as db from '../db.js';
import * as D from '../domain.js';
import { planAllows } from '../lib/roles.js';

export function setupChecklist(clinic) {
  const n = (sql) => db.get(sql, clinic.id).n;
  const clinicians = D.dentists(clinic.id);
  const items = [
    { label: 'Clinic address and phone', done: !!(clinic.address && clinic.phone), href: '/app/settings' },
    { label: 'Logo uploaded', done: !!clinic.logo_path, href: '/app/setup/branding', adminOnly: true },
    { label: 'At least one dentist added', done: clinicians.length > 0, href: '/app/team' },
    { label: 'Every dentist has a qualification and council registration number', done: clinicians.length > 0 && clinicians.every((d) => d.qualification && d.council_reg), href: '/app/team' },
    { label: 'Reception account created', done: n("SELECT COUNT(*) AS n FROM memberships WHERE clinic_id = ? AND role = 'front_desk' AND active = 1") > 0, href: '/app/team' },
    { label: 'Message templates reviewed', done: n("SELECT COUNT(*) AS n FROM audit_log WHERE clinic_id = ? AND action = 'templates.save'") > 0, href: '/app/setup/templates', adminOnly: true },
    { label: 'First patients added or imported', done: n("SELECT COUNT(*) AS n FROM patients WHERE clinic_id = ? AND deleted_at IS NULL AND (notes IS NULL OR notes NOT LIKE 'Training data%')") > 0, href: '/app/setup/import', adminOnly: true }
  ];
  if (planAllows(clinic, 'website')) items.push({ label: 'Website published', done: n('SELECT COUNT(*) AS n FROM sites WHERE clinic_id = ? AND published = 1') > 0, href: '/app/setup/website', adminOnly: true });
  return items;
}
