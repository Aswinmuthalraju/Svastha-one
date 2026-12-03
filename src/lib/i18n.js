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
  Close: 'மூடு', Schedule: 'அட்டவணை', Overview: 'மேலோட்டம்', Records: 'பதிவுகள்', 'Notes & Rx': 'குறிப்புகள் & மருந்துகள்', 'Today\'s patients': 'இன்றைய நோயாளிகள்', 'Tooth chart': 'பல் வரைபடம்', Consent: 'ஒப்புதல்',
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
  Home: 'முகப்பு', 'My Teeth': 'என் பற்கள்', Visits: 'வருகைகள்', Privacy: 'தனியுரிமை', Hello: 'வணக்கம்', 'Next visit': 'அடுத்த வருகை',
  'Welcome Back': 'மீண்டும் வருக', 'Quick Actions': 'விரைவுச் செயல்கள்', 'Recent Activity': 'சமீபத்திய செயல்பாடுகள்', 'Quick Care': 'விரைவுப் பராமரிப்பு',
  'How can we help?': 'எப்படி உதவலாம்?', 'Try Asking': 'இவற்றை முயற்சிக்கவும்', 'Dentist notes': 'மருத்துவர் குறிப்புகள்',
  'Interactive 3D tooth chart': '3D பல் வரைபடம்', 'Upcoming & past visits': 'வரவிருக்கும் & முந்தைய வருகைகள்',
  'Rx, labs & consent PDFs': 'மருந்துகள், ஆய்வகம் & படிவங்கள்', 'Book or sign forms': 'நேரம் பதிவு அல்லது படிவம்',
  'Care status': 'பராமரிப்பு நிலை', 'All caught up': 'எல்லாம் தயார்', 'Action needed': 'செயல் தேவை',
  Past: 'முந்தையவை', Prescriptions: 'மருந்துச் சீட்டுகள்', Report: 'அறிக்கை', Reports: 'அறிக்கைகள்', Bill: 'பில்', Bills: 'கட்டணப் பில்கள்',
  'Your dental care portal': 'உங்கள் பல் பராமரிப்பு தளம்',
  'No expected visits': 'எதிர்பார்க்கப்படும் வருகைகள் இல்லை', 'No patients waiting': 'காத்திருக்கும் நோயாளிகள் இல்லை',
  'No consults in progress': 'ஆலோசனையில் யாரும் இல்லை', 'No finished visits yet': 'முடிந்த வருகைகள் இல்லை',
  'Sign out': 'வெளியேறு', Family: 'குடும்பம்', 'Active plans': 'செயலில் உள்ள திட்டங்கள்', 'Pending forms': 'நிலுவைப் படிவங்கள்',
  Back: 'பின்செல்', Notifications: 'அறிவிப்புகள்', 'No new reminders': 'புதிய நினைவூட்டல்கள் இல்லை',
  'Inside your portal': 'உங்கள் தளத்தில்', 'Your Dental Care Portal': 'உங்கள் பல் பராமரிப்பு தளம்', 'OTP sign-in': 'OTP உள்நுழைவு',
  Download: 'பதிவிறக்கு', 'Download PDF': 'PDF பதிவிறக்கு', 'Request sent': 'கோரிக்கை அனுப்பப்பட்டது', 'Request deletion': 'நீக்கக் கோரிக்கை',
  'Turn on WhatsApp messages': 'WhatsApp செய்திகளை இயக்கு', 'Turn off WhatsApp messages': 'WhatsApp செய்திகளை நிறுத்து',
  'Cancel or reschedule': 'ரத்து செய் அல்லது மாற்று', On: 'இயக்கத்தில்', Off: 'நிறுத்தப்பட்டது',
  'You have no upcoming visit.': 'அடுத்த வருகை எதுவும் இல்லை.', 'Book a visit': 'சந்திப்பைப் பதிவு செய்', 'Change or cancel': 'மாற்று அல்லது ரத்து செய்',
  'Treatment plan': 'சிகிச்சைத் திட்டம்', 'Routine care': 'வழக்கமான பராமரிப்பு', 'Forms to sign': 'கையொப்பமிட வேண்டிய படிவங்கள்',
  'Read and sign': 'படித்து கையொப்பமிடு', 'Open file': 'கோப்பைத் திற', 'Your data': 'உங்கள் தரவு', 'WhatsApp messages': 'WhatsApp செய்திகள்',
  'Download my data': 'என் தரவைப் பதிவிறக்கு', 'Delete my data': 'என் தரவை நீக்கு', Language: 'மொழி', Upcoming: 'வரவிருப்பவை', Earlier: 'முந்தையவை',
  'Paid in full': 'முழுவதும் செலுத்தப்பட்டது', 'Due balance': 'நிலுவைத் தொகை', 'Teeth noted': 'குறிக்கப்பட்ட பற்கள்',
  'Latest prescription': 'சமீபத்திய மருந்துச் சீட்டு', 'Billing summary': 'கட்டணச் சுருக்கம்', 'Total billed': 'மொத்தக் கட்டணம்',
  'Call clinic': 'மருத்துவமனையை அழை', 'Share booking link': 'பதிவு இணைப்பைப் பகிர்',
  'How do I reschedule my visit?': 'என் வருகையை எப்படி மாற்றுவது?',
  'Where are my X-rays & prescriptions?': 'என் X-ray மற்றும் மருந்துச் சீட்டுகள் எங்கே?',
  'How do WhatsApp reminders work?': 'WhatsApp நினைவூட்டல்கள் எப்படி வேலை செய்கின்றன?',
  'Who can view my dental records?': 'என் பல் மருத்துவப் பதிவுகளை யார் பார்க்கலாம்?',
  Sitting: 'அமர்வு',
  'Date to be set by your dentist': 'பல் மருத்துவர் தேதி நிர்ணயிப்பார்',
  'Due now': 'இப்போது செலுத்த வேண்டியது',
  due: 'நிலுவை',
  paid: 'செலுத்தப்பட்டது',
  'Interactive 3D tooth chart': '3D பல் வரைபடம்',
  'Book or sign forms': 'பதிவு அல்லது படிவம் கையொப்பம்',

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

  // equipment
  Equipment: 'உபகரணங்கள்', 'Total equipment': 'மொத்த உபகரணங்கள்', Working: 'செயல்பாட்டில்',
  'Needs attention': 'கவனம் தேவை', 'Needs service': 'சர்வீஸ் தேவை', 'Out of order': 'பழுதடைந்துள்ளது',
  'Service due': 'சர்வீஸ் நிலுவை', 'Last serviced': 'கடைசி சர்வீஸ்', 'Next service due': 'அடுத்த சர்வீஸ் தேதி',
  Overdue: 'தாமதம்', 'Due soon': 'விரைவில்', Vendor: 'விற்பனையாளர்', 'Call vendor': 'விற்பனையாளரை அழை',
  'Flag issue': 'பிரச்சினை குறி', 'Log service': 'சர்வீஸ் பதிவு செய்', 'Add equipment': 'உபகரணம் சேர்',
  'Dental chair': 'பல் நாற்காலி', Sterilization: 'கிருமி நீக்கம்', 'Imaging / X-ray': 'X-ray / இமேஜிங்',
  'Handpiece / Motor': 'ஹேண்ட்பீஸ் / மோட்டார்', 'Compressor / Suction': 'கம்ப்ரசர் / சக்ஷன்',
  'No equipment matches': 'பொருந்தும் உபகரணங்கள் இல்லை', Edit: 'திருத்து',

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
  'Welcome to ': 'வரவேற்கிறோம், ',

  // simplification pass
  'Calendar and clinic performance': 'நாட்காட்டி மற்றும் மருத்துவமனை செயல்திறன்',
  'patients today': 'இன்றைய நோயாளிகள்',
  'done': 'முடிந்தது',
  'waiting': 'காத்திருப்பவர்',
  'post-op flags': 'அறுவை பின் எச்சரிக்கைகள்',
  'lab re-collect': 'மாதிரி மீண்டும் தேவை',
  'booked today': 'இன்று பதிவானவை',
  'in consult': 'ஆலோசனையில்',
  'to call': 'அழைக்க வேண்டியவை',
  'without WhatsApp consent': 'வாட்ஸ்அப் ஒப்புதல் இல்லாதவர்',
  'Open patient': 'நோயாளியைத் திற',
  'Add note': 'குறிப்பு சேர்',
  'Prescription': 'மருந்துச் சீட்டு',
  'Visit in progress': 'வருகை நடைபெறுகிறது',
  'Waiting at reception': 'வரவேற்பில் காத்திருக்கிறார்',
  'Visits & notes': 'வருகைகள் & குறிப்புகள்',
  'Dental chart': 'பல் வரைபடம்',
  'Consent & forms': 'ஒப்புதல் & படிவங்கள்',
  'Today\'s queue': 'இன்றைய வரிசை',
  'Dental Practice OS': 'பல் மருத்துவமனை இயங்குதளம்',
  'Dental Practice Operations': 'பல் மருத்துவமனை செயல்பாடுகள்',
  '3D FDI charting': '3D FDI பல் வரைபடம்',
  'Role-scoped access': 'பணி-சார்ந்த அணுகல்',
  'Audit-logged records': 'தணிக்கை பதிவுகள்',
  'Calm operations for modern dental clinics.': 'நவீன பல் மருத்துவமனைகளுக்கான அமைதியான செயல்பாடு.',
  'Appointments, 3D tooth charting, prescriptions, lab orders, and consent — unified in one privacy-first workspace.': 'சந்திப்புகள், 3D பல் வரைபடம், மருந்துச் சீட்டுகள், ஆய்வக ஆணைகள் மற்றும் ஒப்புதல் — அனைத்தும் ஒரே பாதுகாப்பான பணித்தளத்தில்.',
  'Calm, role-aware clinical operations for modern dental practices — set up your clinic in five guided steps.': 'நவீன பல் மருத்துவமனைகளுக்கான அமைதியான பணித்தளம் — ஐந்து எளிய படிகளில் அமைக்கவும்.',
  'Schedule & Queue': 'அட்டவணை & வரிசை',
  '3D Chart & Rx': '3D வரைபடம் & Rx',
  'Lab & Consent': 'ஆய்வகம் & ஒப்புதல்',
  'Front Desk & Recall': 'வரவேற்பு & மறு அழைப்பு',
  'Live patient queue, sitting reminders, and follow-up calls': 'நேரடி நோயாளி வரிசை, சிகிச்சை நினைவூட்டல்கள் மற்றும் பின்தொடர்தல் அழைப்புகள்',
  'Chairside 3D & Rx': 'சிகிச்சை 3D & மருந்துச் சீட்டு',
  'Interactive 3D FDI tooth chart and structured PDF prescriptions': '3D FDI பல் வரைபடம் மற்றும் PDF மருந்துச் சீட்டுகள்',
  'Lab & Digital Consent': 'ஆய்வகம் & டிஜிட்டல் ஒப்புதல்',
  'In-house lab order tracking, e-consent, and encrypted records': 'ஆய்வக ஆணை கண்காணிப்பு, மின்-ஒப்புதல் மற்றும் பாதுகாப்பான பதிவுகள்'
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
  'Clinic workspace ready', 'Your dental care portal', 'Welcome back, ', 'Welcome to ',
  'Tooth', 'Clinical note:', 'Edit tooth', 'No issues recorded on this tooth.',
  'Your dentist recorded this condition.', 'Hide gums', 'Show gums', 'Show 2D chart', 'Show 3D model'
];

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
      .replace(/^Last (\d+) days$/i, 'கடந்த $1 நாட்கள்')
      .replace(/^See all (\d+)$/i, 'அனைத்தையும் பார் ($1)');
    if (out === trimmed) return text;
  }
  const lead = text.match(/^\s*/)[0];
  const trail = text.match(/\s*$/)[0];
  return lead + out + trail;
}

/**
 * Translates visible HTML text nodes into Tamil when lang === 'ta',
 * skipping scripts, styles, code/pre/textarea blocks, and pure numbers.
 */
export function translateHtml(htmlStr, lang) {
  if (lang !== 'ta') return htmlStr;
  let skip = 0;
  return String(htmlStr).replace(/(<[^>]+>)|([^<]+)/g, (m, tag, txt) => {
    if (tag) {
      if (/^<(script|style|pre|code|textarea)\b/i.test(tag) && !/\/>$/.test(tag)) skip++;
      else if (/^<\/(script|style|pre|code|textarea)>/i.test(tag)) skip = Math.max(0, skip - 1);
      return tag;
    }
    if (skip > 0 || !txt) return txt;
    return translatePhrase(txt);
  });
}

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
