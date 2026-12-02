/**
 * UI language (what the screens say). Message language is separate and stays per patient.
 * Keys are the English strings: anything without a Tamil entry falls back to English.
 * Numbers, currency figures, IDs and proper names are never altered.
 */
import { config } from '../config.js';

export const UI_LANGS = { en: 'English', ta: 'தமிழ்' };
export const tamilAvailable = () => config.uiTamil !== 'off';

export const TA = {
  // navigation & header
  Daily: 'தினசரி', Patients: 'நோயாளிகள்', Clinic: 'மருத்துவமனை', Setup: 'அமைப்பு', Business: 'வணிகம்',
  Today: 'இன்று', Queue: 'வரிசை', 'Call today': 'இன்று அழைக்க', Appointments: 'சந்திப்புகள்', Treatments: 'சிகிச்சைகள்', Recalls: 'மறு வருகைகள்',
  Messages: 'செய்திகள்', Lab: 'ஆய்வகம்', 'Lab queue': 'ஆய்வக வரிசை', Completed: 'முடிந்தவை', Billing: 'பில்லிங்', 'Income and expenses': 'வரவு செலவு', Reports: 'அறிக்கைகள்', Education: 'கல்விக் கட்டுரைகள்',
  Team: 'பணியாளர்கள்', Settings: 'அமைப்புகள்', 'All locations': 'அனைத்துக் கிளைகள்', 'Setup checklist': 'அமைப்புப் பட்டியல்', Branding: 'அடையாளம்', Website: 'இணையதளம்', Templates: 'செய்தி வார்ப்புருக்கள்', Import: 'இறக்குமதி', 'Compliance check': 'விதிமுறைச் சோதனை', 'Plan and branches': 'திட்டம் மற்றும் கிளைகள்', 'Deletion log': 'நீக்கப் பதிவு',
  'My settings': 'என் அமைப்புகள்', 'Sign out': 'வெளியேறு', Menu: 'பட்டி', More: 'மேலும்', 'Skip to content': 'உள்ளடக்கத்திற்குச் செல்',
  'Patient Queue': 'நோயாளி வரிசை', 'Admin Queue': 'நிர்வாக வரிசை', 'Queue is clear': 'வரிசை காலியாக உள்ளது', 'No appointments booked today.': 'இன்று சந்திப்புகள் எதுவும் இல்லை.',
  'No new alerts': 'புதிய அறிவிப்புகள் இல்லை', Switch: 'மாற்று',

  // roles
  Admin: 'நிர்வாகி', Owner: 'உரிமையாளர்', Dentist: 'பல் மருத்துவர்', Receptionist: 'வரவேற்பாளர்', 'Owner + Dentist': 'உரிமையாளர் + மருத்துவர்',

  // dashboard & bento widgets
  'Business view': 'வணிகப் பார்வை', 'Chairside view': 'சிகிச்சைப் பார்வை',
  'Appointments today': 'இன்றைய சந்திப்புகள்', 'Schedule utilization': 'அட்டவணை பயன்பாடு', 'No-show rate': 'வராதோர் விகிதம்',
  'Received this month': 'இம்மாத வரவு', 'Collection health': 'வசூல் நிலை', 'Recalls converted': 'மறு வருகை மாற்றம்',
  'Appointments Calendar': 'சந்திப்பு நாட்காட்டி', 'Clinic Performance': 'மருத்துவமனை செயல்திறன்',
  'Last 7 days · completed vs booked': 'கடந்த 7 நாட்கள் · முடிந்தவை / பதிவு',
  'Operations & Health': 'செயல்பாடு மற்றும் நிலை', 'Data health.': 'தரவு நிலை.',
  'Reports & Insights': 'அறிக்கைகள் மற்றும் பார்வைகள்', 'Clinic snapshot': 'மருத்துவமனை சுருக்கம்',
  'Avg. weekly visits': 'வார சராசரி வருகைகள்', 'Completion rate': 'நிறைவு விகிதம்', 'Patient overview': 'நோயாளி சுருக்கம்',
  'Patients today': 'இன்றைய நோயாளிகள்', 'Chairside progress': 'சிகிச்சை முன்னேற்றம்', 'Post-op flags': 'சிகிச்சைப் பின் எச்சரிக்கைகள்',
  'Urgent clinical follow-up': 'அவசர மருத்துவத் தொடர்பு', 'Lab results ready': 'ஆய்வக முடிவுகள் தயார்', 'Completed lab work': 'முடிந்த ஆய்வகப் பணிகள்',
  'Undated treatments': 'தேதியில்லா சிகிச்சைகள்', 'Next sittings set': 'அடுத்த வருகை நிர்ணயம்',
  'Lab reports ready to print or hand over': 'அச்சிட / வழங்க தயாரான ஆய்வக அறிக்கைகள்',
  'Consent forms awaiting signature': 'கையொப்பம் காத்திருக்கும் ஒப்புதல் படிவங்கள்',
  'Post-op flags: reported pain or swelling': 'சிகிச்சைப் பின் எச்சரிக்கை: வலி அல்லது வீக்கம்',
  'Lab results and re-collections': 'ஆய்வக முடிவுகள் & மறு சேகரிப்பு', 'Treatments needing a date': 'தேதி தேவைப்படும் சிகிச்சைகள்',
  'Nothing new': 'புதியது எதுவுமில்லை', 'All dated': 'அனைத்திற்கும் தேதி உள்ளது', 'Nothing to print': 'அச்சிட எதுவுமில்லை', 'Nothing waiting': 'காத்திருப்பு எதுவுமில்லை',
  'Setup remaining': 'மீதமுள்ள அமைப்புகள்', 'Credential gaps': 'தகுதி விவரம் இல்லை', 'Ready to erase': 'நீக்கத் தயார்', 'Records deleted': 'நீக்கப்பட்ட பதிவுகள்',
  'Setup is complete.': 'அமைப்பு முடிந்தது.', 'Finish setting up': 'அமைப்பை முடிக்கவும்',
  'Open queue': 'வரிசையைத் திற', 'Open': 'திற', 'Open ↗': 'திற ↗', 'Reports ↗': 'அறிக்கைகள் ↗',
  'Needs attention': 'கவனம் தேவை', 'All clear': 'எல்லாம் சரி', 'Last 3 days': 'கடந்த 3 நாட்கள்', 'Active plans': 'செயலில் உள்ள திட்டங்கள்',
  'Checked in': 'வந்துவிட்டனர்', 'Consults done': 'ஆலோசனை முடிந்தது', 'Calls remaining': 'மீதமுள்ள அழைப்புகள்', 'Ask at reception': 'வரவேற்பில் கேட்கவும்',
  'Booked / Active': 'பதிவு / செயலில்',

  // weekdays & calendar
  Mo: 'தி', Tu: 'செ', We: 'பு', Th: 'வி', Fr: 'வெ', Sa: 'ச', Su: 'ஞா',

  // common actions, tables and headings
  'New appointment': 'புதிய சந்திப்பு', 'Find patient': 'நோயாளியைத் தேடு', 'Add a patient': 'நோயாளியைச் சேர்', 'Add patient': 'நோயாளியைச் சேர்',
  Search: 'தேடு', Save: 'சேமி', Cancel: 'ரத்து செய்', Arrived: 'வந்துவிட்டார்', 'Start consult': 'ஆலோசனை தொடங்கு',
  Finish: 'முடி', 'Finish visit': 'வருகையை முடி', 'No-show': 'வரவில்லை', Call: 'அழை', Reached: 'பேசினேன்', 'No answer': 'பதில் இல்லை',
  Close: 'மூடு', Schedule: 'அட்டவணை', Overview: 'மேலோட்டம்', Records: 'பதிவுகள்', 'Tooth chart': 'பல் வரைபடம்', Consent: 'ஒப்புதல்',
  Bills: 'பில்கள்', Timeline: 'காலவரிசை', Edit: 'திருத்து', Delete: 'நீக்கு', Print: 'அச்சிடு', 'Print PDF': 'PDF அச்சிடு',
  Time: 'நேரம்', Patient: 'நோயாளி', Reason: 'காரணம்', 'Clinical context': 'மருத்துவ விவரம்', Status: 'நிலை',
  Name: 'பெயர்', Phone: 'தொலைபேசி', Role: 'பங்கு', Actions: 'செயல்கள்', Date: 'தேதி', Amount: 'தொகை', Total: 'மொத்தம்',
  Expected: 'எதிர்பார்ப்பு', Waiting: 'காத்திருப்பு', 'In consult': 'ஆலோசனையில்', Done: 'முடிந்தது', 'Waiting now': 'இப்போது காத்திருப்பவர்',
  'No-shows today': 'இன்று வராதவர்', 'Recovered this month': 'இம்மாதம் மீட்டது', 'No WhatsApp consent': 'WhatsApp ஒப்புதல் இல்லை', 'New patients this week': 'இவ்வார புதிய நோயாளிகள்',
  Booked: 'பதிவு', Cancelled: 'ரத்து', Scheduled: 'திட்டமிட்டது', Confirmed: 'உறுதி', 'No reply': 'பதில் இல்லை', Missed: 'தவறியது', Active: 'நடப்பில்',
  Requested: 'கோரப்பட்டது', 'In progress': 'நடைபெறுகிறது', 'Re-collect needed': 'மறு சேகரிப்பு தேவை',
  Paid: 'செலுத்தியது', Void: 'ரத்து', Urgent: 'அவசரம்', Routine: 'வழக்கம்', Ready: 'தயார்',
  'All': 'அனைத்தும்', 'Record': 'பதிவு', '3D Teeth': '3D பற்கள்', 'Set date': 'தேதி அமை',
  'Sent to patient': 'நோயாளிக்கு அனுப்பப்பட்டது', 'Ready to print / hand over': 'அச்சிட / வழங்க தயார்', 'Handed over': 'வழங்கப்பட்டது',
  'Work on it': 'பணி தொடங்கு', 'Start work': 'பணியைத் தொடங்கு', 'Complete and publish result': 'முடித்து முடிவு வெளியிடு', 'Attach file': 'கோப்பை இணை',
  'See all': 'அனைத்தையும் பார்', 'No appointments today': 'இன்று சந்திப்புகள் இல்லை', 'No open orders': 'திறந்த ஆர்டர்கள் இல்லை', 'No completed orders yet': 'முடிந்த ஆர்டர்கள் இல்லை',
  'Search for patient': 'நோயாளியைத் தேடு', 'Search order or patient': 'ஆர்டர் அல்லது நோயாளியைத் தேடு',
  'Open record': 'பதிவைத் திற', 'Questions': 'கேள்விகள்', 'Reschedule': 'மறு அட்டவணை', 'Lapsed': 'தவறியது',
  'Only the exceptions: patients who did not reply, asked to reschedule, lapsed, or reported pain after a procedure.': 'விதிவிலக்குகள் மட்டும்: பதிலளிக்காதவர்கள், நேரம் மாற்றக் கேட்டவர்கள், தவறியவர்கள் அல்லது வலி தெரிவித்த நோயாளிகள்.',
  'Nobody to call': 'அழைக்க யாருமில்லை', 'All clear. New items appear here when a reminder gets no reply.': 'எல்லாம் சரி. நினைவூட்டலுக்கு பதில் வராதபோது புதியவை இங்கே தோன்றும்.',

  // billing & finance
  'Make bills and record how patients paid.': 'பில்கள் உருவாக்கி நோயாளி செலுத்திய தொகையைப் பதிவு செய்யவும்.',
  'Collected today': 'இன்று வசூலித்தது', 'Still to collect': 'வசூலிக்க வேண்டியது', 'Paid bills': 'செலுத்திய பில்கள்',
  'Open balance': 'நிலுவைத் தொகை', 'Collection completion': 'வசூல் நிறைவு', 'Nothing yet': 'இன்னும் இல்லை',
  'New bill': 'புதிய பில்', 'Create bill': 'பில் உருவாக்கு', 'Fee schedule': 'கட்டணப் பட்டியல்', 'Back to Billing': 'பில்லிங்கிற்குத் திரும்பு',
  Bill: 'பில்', Due: 'நிலுவை', Item: 'பொருள்', Tooth: 'பல்', Qty: 'அளவு', 'Price (₹)': 'விலை (₹)', Price: 'விலை',
  Subtotal: 'கூட்டுத்தொகை', Discount: 'தள்ளுபடி', Balance: 'மீதம்', 'Record payment': 'பணம் பதிவு செய்',
  'Amount received (₹)': 'பெற்ற தொகை (₹)', 'Paid by': 'செலுத்திய முறை', 'Print bill': 'பில் அச்சிடு', 'Payments': 'பணம் செலுத்துதல்கள்',
  'Void this bill': 'பில்லை ரத்து செய்', 'Void bill': 'பில்லை ரத்து செய்', 'No bills': 'பில்கள் இல்லை',
  Cash: 'பணம்', UPI: 'UPI', Card: 'கார்டு', 'Bank transfer': 'வங்கிப் பரிமாற்றம்',
  Received: 'வரவு', Spent: 'செலவு', Profit: 'லாபம்', 'Payments recorded': 'பதிவான வரவுகள்', 'Received minus spent': 'வரவு கழித்தல் செலவு',
  'All open bills': 'அனைத்து திறந்த பில்கள்', 'Inflow': 'வரவு விகிதம்', 'Expense ratio': 'செலவு விகிதம்', 'Margin': 'லாப வரம்பு', 'Open receivables': 'நிலுவை வரவுகள்',
  'Last six months': 'கடந்த ஆறு மாதங்கள்', Expenses: 'செலவுகள்', Category: 'வகை', Details: 'விவரம்', 'Add expense': 'செலவு சேர்',
  'No expenses this month': 'இம்மாதம் செலவுகள் இல்லை', Previous: 'முந்தைய', Next: 'அடுத்த', 'Export CSV': 'CSV ஏற்றுமதி',
  'Book an appointment': 'சந்திப்பு பதிவு செய்', 'Book and send confirmation': 'பதிவு செய்து உறுதிப்படுத்து',
  'No appointments on this day': 'இந்நாளில் சந்திப்புகள் இல்லை', 'Use the form below to book one.': 'பதிவு செய்ய கீழே உள்ள படிவத்தைப் பயன்படுத்தவும்.',
  'Visit & Completion Trend': 'வருகை & நிறைவு போக்கு', 'Treatment quality': 'சிகிச்சைத் தரம்', 'Treatment completion': 'சிகிச்சை நிறைவு',
  'Post-op flag rate': 'சிகிச்சைப் பின் எச்சரிக்கை விகிதம்', 'Treatments stopped': 'நிறுத்தப்பட்ட சிகிச்சைகள்', 'Abandoned in period': 'இக்காலத்தில் நிறுத்தப்பட்டவை',
  'Recovered revenue': 'மீட்ட வருவாய்', 'Sittings recovered': 'மீட்ட அமர்வுகள்', 'Completed later': 'பின்னர் முடிந்தவை',
  'Reminders sent': 'அனுப்பிய நினைவூட்டல்கள்', 'Visits & sittings': 'வருகைகள் & அமர்வுகள்', Activity: 'செயல்பாடு', 'Lab orders': 'ஆய்வக ஆர்டர்கள்',
  'Last 30 days': 'கடந்த 30 நாட்கள்', 'Last 90 days': 'கடந்த 90 நாட்கள்', 'All time': 'எல்லா நேரமும்',
  'Consider a confirmation call before their next visit.': 'அடுத்த வருகைக்கு முன் உறுதிப்படுத்தல் அழைப்பு செய்யவும்.',
  'Nobody has missed twice.': 'யாரும் இருமுறை தவறவில்லை.', None: 'ஏதுமில்லை', 'No visits yet': 'இன்னும் வருகைகள் இல்லை',

  // settings & profile
  'Profile and preferences': 'சுயவிவரம் மற்றும் விருப்பங்கள்', 'Display name': 'காட்சிப் பெயர்', 'My credentials': 'என் தகுதிகள்',
  Qualification: 'கல்வித் தகுதி', 'Council registration': 'கவுன்சில் பதிவு எண்', 'Not recorded': 'பதிவு செய்யப்படவில்லை',
  'Change password': 'கடவுச்சொல் மாற்று', 'Current password': 'தற்போதைய கடவுச்சொல்', 'New password': 'புதிய கடவுச்சொல்', 'Repeat new password': 'புதிய கடவுச்சொல்லை மீண்டும் இடவும்',
  'Change email': 'மின்னஞ்சல் மாற்று', 'New email': 'புதிய மின்னஞ்சல்', Plan: 'திட்டம்', Audit: 'தணிக்கை',
  'Clinic profile': 'மருத்துவமனை விவரம்', 'Hours and slots': 'நேரங்கள்', Reminders: 'நினைவூட்டல்கள்', 'Plan and billing': 'திட்டம் மற்றும் பில்லிங்', 'Activity log': 'செயல்பாட்டுப் பதிவு',
  'No-show breakdown': 'வராதோர் விவரம்', 'By branch': 'கிளை வாரியாக', 'By dentist': 'மருத்துவர் வாரியாக', 'Repeat no-show patients (2 or more, all time)': 'தொடர்ந்து வராத நோயாளிகள் (2 அல்லது அதற்கு மேல்)',
  'Setup checklist': 'அமைப்புப் பட்டியல்', 'Team and credentials': 'பணியாளர்கள் & தகுதிகள்', 'Deletion log': 'நீக்கப் பதிவு',

  // greeting & auth
  'Good morning': 'காலை வணக்கம்', 'Good afternoon': 'மதிய வணக்கம்', 'Good evening': 'மாலை வணக்கம்',
  'Clinic workspace ready': 'மருத்துவமனைப் பணித்தளம் தயார்', 'Sign in to your account to open your workspace.': 'உங்கள் பணித்தளத்தைத் திறக்க உள்நுழையவும்.',
  'Sign in to Clinic': 'உள்நுழை', 'Patient sign in': 'நோயாளி உள்நுழைவு', 'Sign in': 'உள்நுழை', Email: 'மின்னஞ்சல்', Password: 'கடவுச்சொல்',
  'Sign in as someone else': 'வேறு கணக்கில் உள்நுழை', 'Not you?': 'நீங்கள் இல்லையா?',

  // patient app
<<<<<<< HEAD
  Home: 'முகப்பு', 'My Teeth': 'என் பற்கள்', 'Patient Portal': 'நோயாளி தளம்', Visits: 'வருகைகள்', Privacy: 'தனியுரிமை', Hello: 'வணக்கம்', 'Next visit': 'அடுத்த வருகை', 'You have no upcoming visit.': 'அடுத்த வருகை எதுவும் இல்லை.', 'Book a visit': 'சந்திப்பைப் பதிவு செய்', 'Change or cancel': 'மாற்று அல்லது ரத்து செய்', 'Treatment plan': 'சிகிச்சைத் திட்டம்', 'Routine care': 'வழக்கமான பராமரிப்பு', 'Forms to sign': 'கையொப்பமிட வேண்டிய படிவங்கள்', 'Read and sign': 'படித்து கையொப்பமிடு', 'Open file': 'கோப்பைத் திற', 'Your data': 'உங்கள் தரவு', 'WhatsApp messages': 'WhatsApp செய்திகள்', 'Download my data': 'என் தரவைப் பதிவிறக்கு', 'Delete my data': 'என் தரவை நீக்கு', Language: 'மொழி', Upcoming: 'வரவிருப்பவை', Earlier: 'முந்தையவை'
=======
  Home: 'முகப்பு', 'My Teeth': 'என் பற்கள்', Visits: 'வருகைகள்', Privacy: 'தனியுரிமை', Hello: 'வணக்கம்', 'Next visit': 'அடுத்த வருகை',
  'You have no upcoming visit.': 'அடுத்த வருகை எதுவும் இல்லை.', 'Book a visit': 'சந்திப்பைப் பதிவு செய்', 'Change or cancel': 'மாற்று அல்லது ரத்து செய்',
  'Treatment plan': 'சிகிச்சைத் திட்டம்', 'Routine care': 'வழக்கமான பராமரிப்பு', 'Forms to sign': 'கையொப்பமிட வேண்டிய படிவங்கள்',
  'Read and sign': 'படித்து கையொப்பமிடு', 'Open file': 'கோப்பைத் திற', 'Your data': 'உங்கள் தரவு', 'WhatsApp messages': 'WhatsApp செய்திகள்',
  'Download my data': 'என் தரவைப் பதிவிறக்கு', 'Delete my data': 'என் தரவை நீக்கு', Language: 'மொழி', Upcoming: 'வரவிருப்பவை', Earlier: 'முந்தையவை'
>>>>>>> 4755ac0 (fix(ui,i18n): compact sign-out button, full Tamil screen translation, and unified DentRa inner sections)
};

export const translator = (lang) => (s) => (lang === 'ta' ? TA[s] || s : s);

function translatePhrase(text) {
  const trimmed = text.trim();
  if (!trimmed || /^[\d\s₹%.,:;/+\-–—()]+$/.test(trimmed)) return text;
  let out = TA[trimmed];
  if (!out) {
    out = trimmed
      .replace(/^(\d+)\s+sittings?$/i, '$1 அமர்வுகள்')
      .replace(/^(\d+)\s+done$/i, '$1 முடிந்தது')
      .replace(/^(\d+)\s+booked$/i, '$1 பதிவு')
      .replace(/^(\d+)\s+booked today$/i, 'இன்று $1 பதிவு')
      .replace(/^(\d+)\s+appointments today$/i, 'இன்று $1 சந்திப்புகள்')
      .replace(/^(\d+)\s+open$/i, '$1 திறந்தவை')
      .replace(/^(\d+)\s+of\s+(\d+)\s+done$/i, '$2 இல் $1 முடிந்தது')
      .replace(/^(\d+)\s+of\s+(\d+)\s+completed$/i, '$2 இல் $1 முடிந்தது')
      .replace(/^(\d+)\s+re-collect$/i, '$1 மறு சேகரிப்பு')
      .replace(/^(\d+)\s+lab PDFs$/i, '$1 ஆய்வக PDF')
      .replace(/^(\d+)\s+new this week$/i, 'இவ்வாரம் $1 புதியவை')
      .replace(/^(\d+)%\s+month rate$/i, 'மாத விகிதம் $1%')
      .replace(/^(\d+)\s+edu drafts$/i, '$1 கட்டுரை வரைவு')
      .replace(/^(\d+)\s+open bills$/i, '$1 திறந்த பில்கள்')
      .replace(/^(\d+)\s+total$/i, 'மொத்தம் $1')
      .replace(/^(\d+)\s+expenses$/i, '$1 செலவுகள்')
      .replace(/^(\d+)\s+no-shows$/i, '$1 வரவில்லை')
      .replace(/^(\d+)\s+completed$/i, '$1 முடிந்தது')
      .replace(/^(\d+)\s+nudges sent$/i, '$1 நினைவூட்டல்கள்')
      .replace(/^(\d+)\s+of\s+(\d+)\s+started$/i, '$2 இல் $1 தொடங்கியது')
      .replace(/^(\d+)\s+of\s+(\d+)\s+check-ins$/i, '$2 இல் $1 சோதனைகள்')
      .replace(/^(\d+)\s+of\s+(\d+)\s+visits$/i, '$2 இல் $1 வருகைகள்')
      .replace(/^Questions\s*(\d+)?$/i, (_, n) => (n ? `கேள்விகள் ${n}` : 'கேள்விகள்'))
      .replace(/^Reschedule\s*(\d+)?$/i, (_, n) => (n ? `மறு அட்டவணை ${n}` : 'மறு அட்டவணை'))
      .replace(/^Lapsed\s*(\d+)?$/i, (_, n) => (n ? `தவறியது ${n}` : 'தவறியது'))
      .replace(/^Reported pain or swelling after (.+?)\. Call today\.$/i, '$1க்குப் பிறகு வலி அல்லது வீக்கம். இன்று அழைக்கவும்.')
      .replace(/^Did not attend \((.+?)\)\. Call to rebook\.$/i, 'வரவில்லை ($1). மீண்டும் பதிவு செய்ய அழைக்கவும்.')
      .replace(/^Did not attend\. Call to rebook\.$/i, 'வரவில்லை. மீண்டும் பதிவு செய்ய அழைக்கவும்.')
      .replace(/^Did not attend the sitting\. Call to rebook\.$/i, 'அமர்வுக்கு வரவில்லை. மீண்டும் பதிவு செய்ய அழைக்கவும்.')
      .replace(/^Asked to reschedule\. Offer new times\.$/i, 'நேரம் மாற்றக் கேட்டார். புதிய நேரம் வழங்கவும்.')
      .replace(/^(.+?)\s+overdue\. No booking after the reminder\.$/i, '$1 காலாவதியானது. நினைவூட்டலுக்குப் பின் பதிவு இல்லை.')
      .replace(/^·\s*opened\s+(.+)$/i, '· திறந்தது $1')
      .replace(/^Last (\d+) days$/i, 'கடந்த $1 நாட்கள்')
      .replace(/^See all (\d+)$/i, 'அனைத்தையும் பார் ($1)');
    if (out === trimmed) return text;
  }
  const lead = text.match(/^\s*/)[0];
  const trail = text.match(/\s*$/)[0];
  return lead + out + trail;
}

/**
 * Translates visible HTML text nodes and placeholder/title attributes into Tamil when lang === 'ta',
 * skipping scripts, styles, code/pre/textarea blocks, and pure numbers.
 */
export function translateHtml(htmlStr, lang) {
  if (lang !== 'ta') return htmlStr;
  let skip = 0;
  return String(htmlStr).replace(/(<[^>]+>)|([^<]+)/g, (m, tag, txt) => {
    if (tag) {
      if (/^<(script|style|pre|code|textarea)\b/i.test(tag) && !/\/>$/.test(tag)) skip++;
      else if (/^<\/(script|style|pre|code|textarea)>/i.test(tag)) skip = Math.max(0, skip - 1);
      return tag.replace(/\b(placeholder|title)="([^"]+)"/gi, (_a, attr, val) => `${attr}="${translatePhrase(val)}"`);
    }
    if (skip > 0 || !txt) return txt;
    return translatePhrase(txt);
  });
}

export function resolveLang(req) {
  const want = req.cookies?.sv_ui_lang || req.staff?.user.ui_lang || 'en';
  return want === 'ta' && tamilAvailable() ? 'ta' : 'en';
}
