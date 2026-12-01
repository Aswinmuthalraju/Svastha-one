/**
 * UI language (what the screens say). Message language is separate and stays per patient.
 * Keys are the English strings: anything without a Tamil entry falls back to English.
 * The Tamil below is a draft. Keep UI_TAMIL off in production until a native speaker reviews it.
 */
import { config } from '../config.js';

export const UI_LANGS = { en: 'English', ta: 'தமிழ்' };
export const tamilAvailable = () => config.uiTamil !== 'off';

export const TA = {
  // navigation
  Daily: 'தினசரி', Patients: 'நோயாளிகள்', Clinic: 'மருத்துவமனை', Setup: 'அமைப்பு', Business: 'வணிகம்',
  Today: 'இன்று', Queue: 'வரிசை', 'Call today': 'இன்று அழைக்க', Appointments: 'சந்திப்புகள்', Treatments: 'சிகிச்சைகள்', Recalls: 'மறு வருகைகள்',
  Messages: 'செய்திகள்', Lab: 'ஆய்வகம்', 'Lab queue': 'ஆய்வக வரிசை', Completed: 'முடிந்தவை', Billing: 'பில்லிங்', 'Income and expenses': 'வரவு செலவு', Reports: 'அறிக்கைகள்', Education: 'கல்விக் கட்டுரைகள்',
  Team: 'பணியாளர்கள்', Settings: 'அமைப்புகள்', 'All locations': 'அனைத்துக் கிளைகள்', 'Setup checklist': 'அமைப்புப் பட்டியல்', Branding: 'அடையாளம்', Website: 'இணையதளம்', Templates: 'செய்தி வார்ப்புருக்கள்', Import: 'இறக்குமதி', 'Compliance check': 'விதிமுறைச் சோதனை', 'Plan and branches': 'திட்டம் மற்றும் கிளைகள்', 'Deletion log': 'நீக்கப் பதிவு',
  'My settings': 'என் அமைப்புகள்', 'Sign out': 'வெளியேறு', Menu: 'பட்டி', 'Skip to content': 'உள்ளடக்கத்திற்குச் செல்',
  // roles
  Admin: 'நிர்வாகி', Owner: 'உரிமையாளர்', Dentist: 'பல் மருத்துவர்', Receptionist: 'வரவேற்பாளர்', 'Owner + Dentist': 'உரிமையாளர் + மருத்துவர்',
  // common actions and headings
  'New appointment': 'புதிய சந்திப்பு', 'Find patient': 'நோயாளியைத் தேடு', 'Add a patient': 'நோயாளியைச் சேர்', 'Add patient': 'நோயாளியைச் சேர்', Search: 'தேடு', Save: 'சேமி', Cancel: 'ரத்து செய்', Arrived: 'வந்துவிட்டார்', 'Start consult': 'ஆலோசனை தொடங்கு', Finish: 'முடி', 'Finish visit': 'வருகையை முடி', 'No-show': 'வரவில்லை',
  Call: 'அழை', Reached: 'பேசினேன்', 'No answer': 'பதில் இல்லை', Close: 'மூடு', Schedule: 'அட்டவணை', Overview: 'மேலோட்டம்', Records: 'பதிவுகள்', 'Tooth chart': 'பல் வரைபடம்', Consent: 'ஒப்புதல்', Bills: 'பில்கள்', Timeline: 'காலவரிசை',
  Expected: 'எதிர்பார்ப்பு', Waiting: 'காத்திருப்பு', 'In consult': 'ஆலோசனையில்', Done: 'முடிந்தது', 'Waiting now': 'இப்போது காத்திருப்பவர்', 'No-shows today': 'இன்று வராதவர்', 'Recovered this month': 'இம்மாதம் மீட்டது', 'No WhatsApp consent': 'WhatsApp ஒப்புதல் இல்லை', 'New patients this week': 'இவ்வார புதிய நோயாளிகள்',
  Booked: 'பதிவு', Cancelled: 'ரத்து', Scheduled: 'திட்டமிட்டது', Confirmed: 'உறுதி', 'No reply': 'பதில் இல்லை', Missed: 'தவறியது', Active: 'நடப்பில்', Requested: 'கோரப்பட்டது', 'In progress': 'நடைபெறுகிறது',
  // greeting
  'Good morning': 'காலை வணக்கம்', 'Good afternoon': 'மதிய வணக்கம்', 'Good evening': 'மாலை வணக்கம்', 'Clinic workspace ready': 'மருத்துவமனைப் பணித்தளம் தயார்', 'Sign in to your account to open your workspace.': 'உங்கள் பணித்தளத்தைத் திறக்க உள்நுழையவும்.', 'Sign in to Clinic': 'உள்நுழை', 'Patient sign in': 'நோயாளி உள்நுழைவு', 'Sign in': 'உள்நுழை', Email: 'மின்னஞ்சல்', Password: 'கடவுச்சொல்',
  // patient app
  Home: 'முகப்பு', 'My Teeth': 'என் பற்கள்', 'Patient Portal': 'நோயாளி தளம்', Visits: 'வருகைகள்', Privacy: 'தனியுரிமை', Hello: 'வணக்கம்', 'Next visit': 'அடுத்த வருகை', 'You have no upcoming visit.': 'அடுத்த வருகை எதுவும் இல்லை.', 'Book a visit': 'சந்திப்பைப் பதிவு செய்', 'Change or cancel': 'மாற்று அல்லது ரத்து செய்', 'Treatment plan': 'சிகிச்சைத் திட்டம்', 'Routine care': 'வழக்கமான பராமரிப்பு', 'Forms to sign': 'கையொப்பமிட வேண்டிய படிவங்கள்', 'Read and sign': 'படித்து கையொப்பமிடு', 'Open file': 'கோப்பைத் திற', 'Your data': 'உங்கள் தரவு', 'WhatsApp messages': 'WhatsApp செய்திகள்', 'Download my data': 'என் தரவைப் பதிவிறக்கு', 'Delete my data': 'என் தரவை நீக்கு', Language: 'மொழி', Upcoming: 'வரவிருப்பவை', Earlier: 'முந்தையவை'
};

export const translator = (lang) => (s) => (lang === 'ta' ? TA[s] || s : s);

export function resolveLang(req) {
  const want = req.cookies?.sv_ui_lang || req.staff?.user.ui_lang || 'en';
  return want === 'ta' && tamilAvailable() ? 'ta' : 'en';
}
