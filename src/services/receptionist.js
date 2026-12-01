/**
 * WhatsApp text receptionist (Retain). Rule-based on purpose: it answers timings, address, fees,
 * booking and next visit, never gives medical advice, and hands everything else to a person.
 * No patient data leaves the server and no language model is involved.
 */
import * as db from '../db.js';
import { sendTemplate } from '../lib/whatsapp/index.js';
import { planAllows } from '../lib/roles.js';
import { nowIso, addHours, monthKey } from '../lib/dates.js';
import { FAIR_USE } from '../lib/pricing.js';
import * as D from '../domain.js';

const DAILY_PER_PATIENT = 10;
// Order matters: symptoms win over everything, so "how much for this pain" reaches a person.
const INTENTS = [
  ['medical', /\b(pain|paining|hurts?|ache|aching|swell\w*|bleed\w*|fever|pus|broken|fell|accident|emergency|urgent|medicine|tablet|antibiotic|painkiller|dosage|allerg\w*)\b|दर्द|सूजन|खून|बुखार|दवा|வலி|வீக்கம்|ரத்தம்|இரத்தம்|காய்ச்சல்|மருந்து/i],
  ['staff', /\b(staff|human|person|call me|talk to|speak to|doctor)\b|स्टाफ़|பணியாளர்/i],
  ['next_visit', /\b(my (next )?(appointment|visit|sitting)|when is my|next visit)\b|मेरी अपॉइंटमेंट|என் சந்திப்பு/i],
  ['booking', /\b(book\w*|appointment|slot|resched\w*|cancel|change (the )?(time|date))\b|बुक|अपॉइंटमेंट|பதிவு|சந்திப்பு/i],
  ['fees', /\b(fees?|cost|price|charges?|how much|rate)\b|फीस|कीमत|खर्च|கட்டணம்|விலை|செலவு/i],
  ['hours', /\b(timings?|hours?|open|close[ds]?|sunday|holiday|time)\b|समय|खुला|நேரம்|திறந்/i],
  ['address', /\b(address|location|where|directions?|map|reach)\b|पता|कहाँ|முகவரி|எங்கே/i],
  ['greeting', /^\s*(hi|hello|hey|good (morning|afternoon|evening)|namaste|vanakkam|नमस्ते|வணக்கம்)\b/i]
];
export const detectIntent = (text) => INTENTS.find(([, re]) => re.test(text))?.[0] || 'unknown';

export const chatsThisMonth = (clinicId) => db.get(
  "SELECT COUNT(*) AS n FROM messages WHERE clinic_id = ? AND template LIKE 'rx\\_%' ESCAPE '\\' AND status = 'sent' AND substr(created_at,1,7) = ?", clinicId, monthKey()).n;

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export async function answerEnquiry(clinic, patient, text) {
  if (!planAllows(clinic, 'receptionist') || !clinic.receptionist_on || !text) return { handled: false, reason: 'no_context' };
  // A plain acknowledgement needs no reply and no phone call.
  if (/^(?:[\s,.!]*(?:okay|ok|thank you|thank u|thanks|thank|sure|fine|k|👍|🙏|நன்றி|சரி|धन्यवाद|ठीक है))+[\s,.!]*$/iu.test(text)) return { handled: false, reason: 'acknowledgement' };
  const intent = detectIntent(text);
  const needsPerson = ['medical', 'staff', 'unknown'].includes(intent);
  if (needsPerson) {
    D.openTask(clinic.id, patient.id, 'enquiry', 'patient', patient.id,
      intent === 'medical' ? 'WhatsApp message mentions a symptom or medicine. Call today and read the message log.' : 'Sent a WhatsApp message the receptionist could not answer. Read the log and reply.');
  }
  const recent = db.get("SELECT COUNT(*) AS n FROM messages WHERE patient_id = ? AND template LIKE 'rx\\_%' ESCAPE '\\' AND created_at > ?", patient.id, addHours(nowIso(), -24)).n;
  // Symptoms are always acknowledged, whatever the limits say.
  if (intent !== 'medical' && (recent >= DAILY_PER_PATIENT || chatsThisMonth(clinic.id) >= FAIR_USE.receptionistChats))
    return { handled: needsPerson, action: 'handoff', reason: 'limit' };

  let template = `rx_${intent}`; const vars = {};
  if (intent === 'hours') {
    const h = D.clinicHours(clinic);
    vars.what = [1, 2, 3, 4, 5, 6, 0].map((d) => `${DAYS[d]}: ${h[d] ? `${h[d][0]} to ${h[d][1]}` : 'Closed'}`).join('\n');
  } else if (intent === 'address') {
    const site = db.get('SELECT google_maps_url FROM sites WHERE clinic_id = ?', clinic.id);
    vars.what = [clinic.address || clinic.city, site?.google_maps_url, clinic.phone].filter(Boolean).join('\n');
  } else if (intent === 'fees') {
    let services = []; try { services = JSON.parse(db.get('SELECT services_json FROM sites WHERE clinic_id = ?', clinic.id)?.services_json || '[]'); } catch { /* none */ }
    const priced = services.filter((s) => s.fee_min != null && s.fee_max != null).slice(0, 8);
    if (!priced.length) { template = 'rx_handoff'; vars.what = clinic.phone; D.openTask(clinic.id, patient.id, 'enquiry', 'patient', patient.id, 'Asked about fees. No fee ranges are published, so reply by phone.'); }
    else vars.what = priced.map((s) => `${s.name}: ₹${s.fee_min} to ₹${s.fee_max}`).join('\n');
  } else if (intent === 'booking') vars.link = D.bookingLink(clinic);
  else if (intent === 'next_visit') {
    const next = db.get("SELECT starts_at FROM appointments WHERE patient_id = ? AND clinic_id = ? AND status = 'booked' AND starts_at > ? ORDER BY starts_at LIMIT 1", patient.id, clinic.id, nowIso());
    if (next) vars.when = D.whenText(next.starts_at); else { template = 'rx_booking'; vars.link = D.bookingLink(clinic); }
  } else if (intent === 'medical') vars.what = clinic.phone;
  else if (needsPerson) { template = 'rx_handoff'; vars.what = clinic.phone; }

  const r = await sendTemplate({ clinic, patient, template, vars });
  return { handled: r.sent || needsPerson, action: needsPerson ? 'handoff' : `answered_${intent}`, reason: r.reason };
}
