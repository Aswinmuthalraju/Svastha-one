/**
 * UI language (what the screens say). Message language is separate and stays per patient.
 * Keys are the English strings: anything without a Tamil entry falls back to English.
 * The Tamil below is a draft. Keep UI_TAMIL off in production until a native speaker reviews it.
 */
import { config } from '../config.js';

export const UI_LANGS = { en: 'English', ta: 'தமிழ்' };
export const tamilAvailable = () => config.uiTamil !== 'off';

export const TA = {
  // navigation & sections
  Daily: 'தினசரி', Patients: 'நோயாளிகள்', Clinic: 'மருத்துவமனை', Setup: 'அமைப்பு', Business: 'வணிகம்',
  Today: 'இன்று', Queue: 'வரிசை', 'Call today': 'இன்று அழைக்க', Appointments: 'சந்திப்புகள்', Treatments: 'சிகிச்சைகள்', Recalls: 'மறு வருகைகள்',
  Messages: 'செய்திகள்', Lab: 'ஆய்வகம்', 'Lab queue': 'ஆய்வக வரிசை', Completed: 'முடிந்தவை', Billing: 'பில்லிங்', 'Income and expenses': 'வரவு செலவு', Reports: 'அறிக்கைகள்', Education: 'கல்விக் கட்டுரைகள்',
  Team: 'பணியாளர்கள்', Settings: 'அமைப்புகள்', 'All locations': 'அனைத்துக் கிளைகள்', 'Setup checklist': 'அமைப்புப் பட்டியல்', Branding: 'அடையாளம்', Website: 'இணையதளம்', Templates: 'செய்தி வார்ப்புருக்கள்', Import: 'இறக்குமதி', 'Compliance check': 'விதிமுறைச் சோதனை', 'Plan and branches': 'திட்டம் மற்றும் கிளைகள்', 'Deletion log': 'நீக்கப் பதிவு',
  'My settings': 'என் அமைப்புகள்', 'Sign out': 'வெளியேறு', Menu: 'பட்டி', 'Skip to content': 'உள்ளடக்கத்திற்குச் செல்',

  // roles
  Admin: 'நிர்வாகி', Owner: 'உரிமையாளர்', Dentist: 'பல் மருத்துவர்', Receptionist: 'வரவேற்பாளர்', 'Owner + Dentist': 'உரிமையாளர் + மருத்துவர்',

  // common actions & headings
  'New appointment': 'புதிய சந்திப்பு', 'Find patient': 'நோயாளியைத் தேடு', 'Add a patient': 'நோயாளியைச் சேர்', 'Add patient': 'நோயாளியைச் சேர்',
  Search: 'தேடு', Save: 'சேமி', Cancel: 'ரத்து செய்', Arrived: 'வந்துவிட்டார்', 'Start consult': 'ஆலோசனை தொடங்கு', Finish: 'முடி', 'Finish visit': 'வருகையை முடி', 'No-show': 'வரவில்லை',
  Call: 'அழை', Reached: 'பேசினேன்', 'No answer': 'பதில் இல்லை', Close: 'மூடு', Schedule: 'அட்டவணை', Chairside: 'சிகிச்சை அறை', Overview: 'மேலோட்டம்',
  Records: 'பதிவுகள்', 'Tooth chart': 'பல் வரைபடம்', Consent: 'ஒப்புதல்', Bills: 'பில்கள்', Timeline: 'காலவரிசை',
  Open: 'திற', 'Open queue': 'வரிசையைத் திற', 'Open record': 'பதிவைத் திற', Record: 'பதிவு', '3D Teeth': '3D பற்கள்',
  Previous: 'முந்தைய', Next: 'அடுத்தது', Back: 'பின்', Confirm: 'உறுதி செய்', Delete: 'நீக்கு', 'Delete permanently': 'நிரந்தரமாக நீக்கு',
  Download: 'பதிவிறக்கு', 'Download PDF': 'PDF பதிவிறக்கு', 'Work on it': 'வேலை செய்', 'Start work': 'வேலையைத் தொடங்கு',
  'Business view': 'வணிகப் பார்வை', 'Chairside view': 'சிகிச்சைப் பார்வை',

  // stats & statuses
  Expected: 'எதிர்பார்ப்பு', Waiting: 'காத்திருப்பு', 'In consult': 'ஆலோசனையில்', Done: 'முடிந்தது',
  'Waiting now': 'இப்போது காத்திருப்பவர்', 'No-shows today': 'இன்று வராதவர்', 'Recovered this month': 'இம்மாதம் மீட்டது',
  'Received this month': 'இம்மாதம் பெற்றது', 'To collect': 'வசூலிக்க வேண்டியது', 'Open bills': 'நிலுவை பில்கள்',
  'No WhatsApp consent': 'WhatsApp ஒப்புதல் இல்லை', 'New patients this week': 'இவ்வார புதிய நோயாளிகள்',
  'Setup remaining': 'மீதமுள்ள அமைப்பு', 'Credential gaps': 'சான்றிதழ் குறைகள்', 'Ready to erase': 'நீக்கத் தயார்', 'Records deleted': 'நீக்கப்பட்ட பதிவுகள்',
  Booked: 'பதிவு', Cancelled: 'ரத்து', Scheduled: 'திட்டமிட்டது', Confirmed: 'உறுதி', 'No reply': 'பதில் இல்லை', Missed: 'தவறியது',
  'Wants to move': 'நேரம் மாற்ற வேண்டும்', 'Not scheduled': 'திட்டமிடவில்லை',
  Active: 'நடப்பில்', Abandoned: 'நிறுத்தப்பட்டது', Upcoming: 'வரவிருப்பவை', Earlier: 'முந்தையவை', Nudged: 'நினைவூட்டப்பட்டது', Lapsed: 'தவறியது',
  Requested: 'கோரப்பட்டது', 'In progress': 'நடைபெறுகிறது', 'Re-collect needed': 'மறு மாதிரி தேவை',
  Paid: 'செலுத்தப்பட்டது', Void: 'ரத்து செய்யப்பட்டது', Urgent: 'அவசரம்', Routine: 'வழக்கம்', Ready: 'தயார்',
  On: 'இயக்கத்தில்', Off: 'நிறுத்தப்பட்டது',

  // task labels
  'Post-op flag': 'சிகிச்சைக்குப் பின் எச்சரிக்கை', 'Lapsed recall': 'தவறிய மறு வருகை', 'Wants to reschedule': 'நேரம் மாற்ற விருப்பம்',
  'Data deletion request': 'தரவு நீக்கக் கோரிக்கை', 'WhatsApp question': 'WhatsApp கேள்வி',

  // greeting & auth
  'Good morning': 'காலை வணக்கம்', 'Good afternoon': 'மதிய வணக்கம்', 'Good evening': 'மாலை வணக்கம்',
  'Welcome to Svastha One': 'ஸ்வஸ்தா ஒன்-க்கு வரவேற்கிறோம்',
  'Clinic workspace ready': 'மருத்துவமனைப் பணித்தளம் தயார்',
  'Ready for setup': 'அமைக்கத் தயார்',
  'First-time setup': 'முதல் முறை அமைப்பு',
  'Sign in to your account to open your workspace.': 'உங்கள் பணித்தளத்தைத் திறக்க உள்நுழையவும்.',
  'Sign in to Clinic': 'உள்நுழை', 'Patient sign in': 'நோயாளி உள்நுழைவு', 'Sign in': 'உள்நுழை',
  Email: 'மின்னஞ்சல்', Password: 'கடவுச்சொல்',
  'Sign in as someone else': 'வேறு கணக்கில் உள்நுழை', 'Use another account': 'வேறு கணக்கைப் பயன்படுத்து', 'Use a different number': 'வேறு எண்ணைப் பயன்படுத்து',
  'Not you?': 'நீங்கள் இல்லையா?', 'Start Clinic Setup': 'மருத்துவமனை அமைப்பைத் தொடங்கு', 'Already set up? Sign in': 'ஏற்கனவே அமைத்தீர்களா? உள்நுழைக',
  Location: 'இடம்', "Today's hours": 'இன்றைய நேரம்', 'In-house lab': 'உள்ளக ஆய்வகம்', 'Closed today': 'இன்று விடுமுறை', 'By appointment': 'சந்திப்பு மூலம்',
  'Not configured': 'அமைக்கப்படவில்லை', 'Clinic workspace': 'மருத்துவமனைப் பணித்தளம்', 'Clinic staff workspace': 'பணியாளர் பணித்தளம்',
  'Authorized clinic staff only': 'அனுமதிக்கப்பட்ட பணியாளர்கள் மட்டும்',
  'Your Dental Care Portal': 'உங்கள் பல் மருத்துவ தளம்',
  'Inside your portal': 'உங்கள் தளத்தில்',
  'OTP sign-in': 'OTP உள்நுழைவு',
  'View your visits, 3D tooth chart, prescriptions, lab reports and consent forms.': 'உங்கள் வருகைகள், 3D பல் வரைபடம், மருந்துச் சீட்டுகள், ஆய்வக அறிக்கைகள் மற்றும் ஒப்புதல் படிவங்களைப் பார்க்கவும்.',
  'Sign in with your mobile number to view your visits, 3D tooth chart, prescriptions, lab reports and consent forms.': 'உங்கள் வருகைகள், 3D பல் வரைபடம், மருந்துச் சீட்டுகள், ஆய்வக அறிக்கைகள் மற்றும் ஒப்புதல் படிவங்களைப் பார்க்க உங்கள் கைபேசி எண்ணுடன் உள்நுழையவும்.',
  'No password needed — 6-digit WhatsApp code.': 'கடவுச்சொல் தேவையில்லை — 6 இலக்க WhatsApp குறியீடு.',
  'Mobile number': 'கைபேசி எண்', 'Send code': 'குறியீட்டை அனுப்பு', 'Enter your code': 'குறியீட்டை உள்ளிடவும்', '6-digit code': '6 இலக்க குறியீடு',
  Privacy: 'தனியுரிமை', Terms: 'விதிமுறைகள்', 'Staff sign in': 'பணியாளர் உள்நுழைவு',

  // errors & system
  'Page not found': 'பக்கம் கிடைக்கவில்லை',
  'The page you asked for does not exist.': 'நீங்கள் கேட்ட பக்கம் இல்லை.',
  'Go home': 'முகப்புக்குச் செல்',
  'Go back': 'பின் செல்',
  'Not available': 'கிடைக்காது',
  'Not found': 'கிடைக்கவில்லை',
  'Something went wrong': 'ஏதோ தவறு நடந்துவிட்டது',

  // clinic pages & components
  'Patient requests': 'நோயாளி கோரிக்கைகள்',
  'Approve deletion': 'நீக்கத்தை அங்கீகரி',
  'No appointments today': 'இன்று சந்திப்புகள் இல்லை',
  'Finish setting up': 'அமைப்பை முடிக்கவும்',
  'Setup is complete.': 'அமைப்பு முடிந்தது.',
  'Lab results and re-collections': 'ஆய்வக முடிவுகள் & மறு மாதிரிகள்',
  'Treatments needing a date': 'தேதி தேவைப்படும் சிகிச்சைகள்',
  'Set date': 'தேதி அமை',
  'Lab reports ready to print or hand over': 'அச்சிட அல்லது வழங்கத் தயாராக உள்ள ஆய்வக அறிக்கைகள்',
  'Consent forms awaiting signature': 'கையொப்பத்திற்குக் காத்திருக்கும் ஒப்புதல் படிவங்கள்',
  'Book an appointment': 'சந்திப்பைப் பதிவு செய்',
  'Book and send confirmation': 'பதிவு செய்து உறுதிப்படுத்தலை அனுப்பு',
  'Choose a patient': 'நோயாளியைத் தேர்ந்தெடுக்கவும்',
  'Pick a date first': 'முதலில் தேதியைத் தேர்ந்தெடுக்கவும்',
  Date: 'தேதி', Time: 'நேரம்', Patient: 'நோயாளி', Reason: 'காரணம்', Status: 'நிலை',
  Board: 'பலகை', List: 'பட்டியல்',
  'Confirm move': 'மாற்றத்தை உறுதி செய்',
  'Record no-show': 'வராததைப் பதிவு செய்',
  'Reason for deleting': 'நீக்குவதற்கான காரணம்',
  'All': 'அனைத்தும்', 'Post-op flags': 'சிகிச்சைக்குப் பின் எச்சரிக்கைகள்', Questions: 'கேள்விகள்', Reschedule: 'நேரம் மாற்று', Lapsed: 'தவறியவை',
  'Nobody to call': 'அழைக்க யாரும் இல்லை',
  Language: 'மொழி',
  'Profile and preferences': 'சுயவிவரம் மற்றும் விருப்பங்கள்',
  'Display name': 'காட்சிப் பெயர்',
  'Change password': 'கடவுச்சொல்லை மாற்று',
  'Current password': 'தற்போதைய கடவுச்சொல்',
  'New password': 'புதிய கடவுச்சொல்',
  'Repeat new password': 'புதிய கடவுச்சொல்லை மீண்டும் உள்ளிடவும்',
  'Change email': 'மின்னஞ்சலை மாற்று',
  'New email': 'புதிய மின்னஞ்சல்',

  // patient app
  Home: 'முகப்பு', 'My Teeth': 'என் பற்கள்', 'Patient Portal': 'நோயாளி தளம்', Visits: 'வருகைகள்', Hello: 'வணக்கம்',
  'Next visit': 'அடுத்த வருகை', 'You have no upcoming visit.': 'அடுத்த வருகை எதுவும் இல்லை.',
  'Book a visit': 'சந்திப்பைப் பதிவு செய்', 'Book a time': 'நேரத்தைப் பதிவு செய்', 'Change or cancel': 'மாற்று அல்லது ரத்து செய்',
  'Treatment plan': 'சிகிச்சைத் திட்டம்', 'Routine care': 'வழக்கமான பராமரிப்பு',
  'Forms to sign': 'கையொப்பமிட வேண்டிய படிவங்கள்', 'Read and sign': 'படித்து கையொப்பமிடு', 'Open file': 'கோப்பைத் திற',
  'Your data': 'உங்கள் தரவு', 'WhatsApp messages': 'WhatsApp செய்திகள்',
  'Turn off WhatsApp messages': 'WhatsApp செய்திகளை நிறுத்து', 'Turn on WhatsApp messages': 'WhatsApp செய்திகளை இயக்கு',
  'Download my data': 'என் தரவைப் பதிவிறக்கு', 'Delete my data': 'என் தரவை நீக்கு', 'Request deletion': 'நீக்கக் கோரிக்கை அனுப்பு', 'Request sent': 'கோரிக்கை அனுப்பப்பட்டது',
  'No upcoming visits': 'வரவிருக்கும் வருகைகள் இல்லை', 'Cancel or reschedule': 'ரத்து செய் அல்லது நேரம் மாற்று', 'Nothing yet.': 'இன்னும் எதுவும் இல்லை.',
  Prescriptions: 'மருந்துச் சீட்டுகள்', 'No records yet': 'இன்னும் பதிவுகள் இல்லை',
  Adult: 'பெரியவர்', Primary: 'பால் பற்கள்', 'Dentist notes': 'மருத்துவர் குறிப்புகள்',
  'You are offline': 'நீங்கள் ஆஃப்லைனில் உள்ளீர்கள்', 'Try again': 'மீண்டும் முயற்சிக்கவும்',

  // 3D odontogram
  Front: 'முன்பக்கம்', Upper: 'மேல்', Lower: 'கீழ்', Left: 'இடது', Right: 'வலது',
  'Hide gums': 'ஈறுகளை மறை', 'Show gums': 'ஈறுகளைக் காட்டு',
  'Show 2D chart': '2D வரைபடம் காட்டு', 'Show 3D model': '3D மாதிரி காட்டு',
  'Extra teeth:': 'கூடுதல் பற்கள்:',
  'Drag to rotate · Scroll or pinch to zoom · Tap a tooth to inspect': 'சுழற்ற இழுக்கவும் · பெரிதாக்க உருட்டவும் · பார்க்க பல்லைத் தொடவும்',
  Tooth: 'பல்', 'Clinical note:': 'மருத்துவக் குறிப்பு:', 'Edit tooth': 'பல்லைத் திருத்து',
  'No issues recorded on this tooth.': 'இந்தப் பல்லில் எந்தப் பிரச்சினையும் பதிவாகவில்லை.',
  'Your dentist recorded this condition.': 'உங்கள் பல் மருத்துவர் இந்த நிலையைப் பதிவு செய்துள்ளார்.',
  Healthy: 'ஆரோக்கியமானது', Cavity: 'சொத்தை', Filled: 'நிரப்பப்பட்டது', Crown: 'கிரவுன்',
  'Root canal needed': 'வேர் சிகிச்சை தேவை', 'Root canal done': 'வேர் சிகிச்சை முடிந்தது',
  Missing: 'இல்லை', Extracted: 'எடுக்கப்பட்டது', Implant: 'இம்ப்ளான்ட்', Fractured: 'உடைந்தது', Other: 'மற்றவை',

  // client-side JS (slot picker, upload, queue dialog, greeting overlay)
  'Loading times': 'நேரங்கள் ஏற்றப்படுகின்றன',
  'No free times that day': 'அந்த நாளில் காலியான நேரங்கள் இல்லை',
  'Could not load times': 'நேரங்களை ஏற்ற முடியவில்லை',
  'That file is over 10 MB.': 'அந்தக் கோப்பு 10 MB-க்கு மேல் உள்ளது.',
  Uploading: 'பதிவேற்றப்படுகிறது',
  'Upload failed.': 'பதிவேற்றம் தோல்வியடைந்தது.',
  'That image is too large.': 'அந்தப் படம் மிகவும் பெரியது.',
  ' has arrived and is waiting?': ' வந்துவிட்டு காத்திருக்கிறாரா?',
  ': start the consultation?': ': ஆலோசனையைத் தொடங்கவா?',
  'The next waiting patient may get a "you are next" WhatsApp message.': 'அடுத்து காத்திருக்கும் நோயாளிக்கு WhatsApp செய்தி அனுப்பப்படலாம்.',
  ': finish this visit?': ': இந்த வருகையை முடிக்கவா?',
  'This completes the visit and any treatment sitting. It cannot be undone here.': 'இது வருகையையும் சிகிச்சை அமர்வையும் முடிக்கும். இதை இங்கே மாற்ற முடியாது.',
  ' did not come?': ' வரவில்லையா?',
  "This is added to the patient's timeline. Only the admin can remove it.": 'இது நோயாளியின் காலவரிசையில் சேர்க்கப்படும். நிர்வாகி மட்டுமே இதை நீக்க முடியும்.',
  'Mark arrived': 'வந்ததாகக் குறி',
  'Continue': 'தொடர்',
  "Let\u2019s set up your workspace": 'உங்கள் பணித்தளத்தை அமைப்போம்',
  "Let\u2019s configure your clinic workspace": 'உங்கள் மருத்துவமனை பணித்தளத்தை அமைப்போம்',
  'Welcome back, ': 'மீண்டும் வருக, ',
  'Welcome to ': 'வரவேற்கிறோம், '
};

const CLIENT_KEYS = [
  'Loading times', 'No free times that day', 'Could not load times',
  'That file is over 10 MB.', 'Uploading', 'Upload failed.', 'That image is too large.',
  ' has arrived and is waiting?', ': start the consultation?',
  'The next waiting patient may get a "you are next" WhatsApp message.',
  ': finish this visit?', 'This completes the visit and any treatment sitting. It cannot be undone here.',
  ' did not come?', "This is added to the patient's timeline. Only the admin can remove it.",
  'Mark arrived', 'Start consult', 'Finish visit', 'Record no-show', 'Back', 'Next',
  'Continue', "Let\u2019s set up your workspace", "Let\u2019s configure your clinic workspace",
  'Clinic workspace ready', 'Welcome back, ', 'Welcome to ',
  'Tooth', 'Clinical note:', 'Edit tooth', 'No issues recorded on this tooth.',
  'Your dentist recorded this condition.', 'Hide gums', 'Show gums', 'Show 2D chart', 'Show 3D model'
];

export const translator = (lang) => (s) => (lang === 'ta' ? TA[s] || s : s);

export function clientTranslations(lang) {
  if (lang !== 'ta') return {};
  const out = {};
  for (const k of CLIENT_KEYS) if (TA[k]) out[k] = TA[k];
  return out;
}

export function resolveLang(req) {
  const want = req.cookies?.sv_ui_lang || req.staff?.user.ui_lang || 'en';
  return want === 'ta' && tamilAvailable() ? 'ta' : 'en';
}
