import * as db from '../db.js';
import { nowIso } from './dates.js';

/** Record who did what. Never put message bodies or clinical notes in meta. */
export function audit({ clinicId = null, actorType = 'system', actorId = null, action, entity = null, entityId = null, meta = null }) {
  db.run('INSERT INTO audit_log (clinic_id, actor_type, actor_id, action, entity, entity_id, meta, created_at) VALUES (?,?,?,?,?,?,?,?)',
    clinicId, actorType, actorId, action, entity, entityId, meta ? JSON.stringify(meta) : null, nowIso());
}
export const actor = (req) => req.staff
  ? { actorType: 'staff', actorId: req.staff.user.id }
  : req.patientSession ? { actorType: 'patient', actorId: req.patientSession.phone } : { actorType: 'system' };
