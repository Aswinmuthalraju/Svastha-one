/**
 * WhatsApp message templates. Every one is a UTILITY message about the patient's own care:
 * confirmations, reminders, follow-ups. No offers, no promotions, no review requests.
 *
 * Hindi and Tamil copy is a first draft and MUST be reviewed by native speakers before launch.
 * Variables: {{name}} patient, {{clinic}}, {{when}}, {{what}}, {{n}} sitting number, {{total}}, {{link}}.
 */
export const LANGS = { en: 'English', hi: 'हिन्दी', ta: 'தமிழ்' };

export const TEMPLATES = {
  sitting_reminder: {
    en: 'Hello {{name}}, your {{what}} sitting {{n}} of {{total}} at {{clinic}} is on {{when}}.\nReply 1 to confirm or 2 to reschedule.',
    hi: 'नमस्ते {{name}}, {{clinic}} में आपकी {{what}} की सिटिंग {{n}}/{{total}} {{when}} को है।\nपक्का करने के लिए 1 और समय बदलने के लिए 2 लिखें।',
    ta: 'வணக்கம் {{name}}, {{clinic}} மருத்துவமனையில் உங்கள் {{what}} சிகிச்சையின் {{n}}/{{total}} அமர்வு {{when}} அன்று.\nஉறுதி செய்ய 1, நேரம் மாற்ற 2 என பதிலளிக்கவும்.'
  },
  sitting_confirmed: {
    en: 'Confirmed. See you on {{when}}. {{clinic}}',
    hi: 'पक्का हो गया। {{when}} को मिलते हैं। {{clinic}}',
    ta: 'உறுதி செய்யப்பட்டது. {{when}} அன்று சந்திப்போம். {{clinic}}'
  },
  reschedule_ack: {
    en: 'No problem, {{name}}. {{clinic}} will message you new times shortly. You can also pick one here: {{link}}',
    hi: 'कोई बात नहीं {{name}}। {{clinic}} जल्द ही नए समय भेजेगा। आप यहाँ भी चुन सकते हैं: {{link}}',
    ta: 'பரவாயில்லை {{name}}. {{clinic}} விரைவில் புதிய நேரங்களை அனுப்பும். இங்கும் தேர்ந்தெடுக்கலாம்: {{link}}'
  },
  appt_confirmation: {
    en: 'Hello {{name}}, your appointment at {{clinic}} is booked for {{when}}. Manage it here: {{link}}',
    hi: 'नमस्ते {{name}}, {{clinic}} में आपकी अपॉइंटमेंट {{when}} के लिए बुक है। यहाँ देखें: {{link}}',
    ta: 'வணக்கம் {{name}}, {{clinic}} மருத்துவமனையில் உங்கள் சந்திப்பு {{when}} அன்று பதிவு செய்யப்பட்டுள்ளது. இங்கே பார்க்கலாம்: {{link}}'
  },
  appt_reminder: {
    en: 'Reminder: your appointment at {{clinic}} is on {{when}}.\nReply 1 to confirm or 2 to reschedule.',
    hi: 'याद दिलाना: {{clinic}} में आपकी अपॉइंटमेंट {{when}} को है।\nपक्का करने के लिए 1 और समय बदलने के लिए 2 लिखें।',
    ta: 'நினைவூட்டல்: {{clinic}} மருத்துவமனையில் உங்கள் சந்திப்பு {{when}} அன்று.\nஉறுதி செய்ய 1, நேரம் மாற்ற 2 என பதிலளிக்கவும்.'
  },
  recall_nudge: {
    en: 'Hello {{name}}, it is time for your {{what}} at {{clinic}}.\nReply 1 for a booking link or 2 to be reminded later.',
    hi: 'नमस्ते {{name}}, {{clinic}} में आपकी {{what}} का समय हो गया है।\nबुकिंग लिंक के लिए 1 और बाद में याद दिलाने के लिए 2 लिखें।',
    ta: 'வணக்கம் {{name}}, {{clinic}} மருத்துவமனையில் உங்கள் {{what}} செய்ய வேண்டிய நேரம் இது.\nபதிவு இணைப்புக்கு 1, பின்னர் நினைவூட்ட 2 என பதிலளிக்கவும்.'
  },
  recall_link: {
    en: 'Book a time that suits you: {{link}}',
    hi: 'अपनी सुविधा का समय चुनें: {{link}}',
    ta: 'உங்களுக்கு வசதியான நேரத்தைத் தேர்ந்தெடுக்கவும்: {{link}}'
  },
  recall_snooze: {
    en: 'Okay, we will remind you again in two weeks.',
    hi: 'ठीक है, हम दो हफ्ते बाद फिर याद दिलाएंगे।',
    ta: 'சரி, இரண்டு வாரங்களில் மீண்டும் நினைவூட்டுவோம்.'
  },
  postop_checkin: {
    en: 'Hello {{name}}, this is {{clinic}}. How are you feeling after your {{what}}?\nReply 1 if you are fine, or 2 if you have pain or swelling.',
    hi: 'नमस्ते {{name}}, यह {{clinic}} है। {{what}} के बाद आप कैसा महसूस कर रहे हैं?\nठीक हैं तो 1, दर्द या सूजन हो तो 2 लिखें।',
    ta: 'வணக்கம் {{name}}, இது {{clinic}}. {{what}} சிகிச்சைக்குப் பிறகு எப்படி உணர்கிறீர்கள்?\nநலமாக இருந்தால் 1, வலி அல்லது வீக்கம் இருந்தால் 2 என பதிலளிக்கவும்.'
  },
  postop_ok: {
    en: 'Good to hear. Contact {{clinic}} if anything changes.',
    hi: 'सुनकर अच्छा लगा। कुछ बदले तो {{clinic}} से संपर्क करें।',
    ta: 'மகிழ்ச்சி. ஏதேனும் மாற்றம் இருந்தால் {{clinic}} ஐத் தொடர்புகொள்ளவும்.'
  },
  postop_flagged: {
    en: 'Thank you for telling us. The team at {{clinic}} has been alerted and will call you today. If you cannot wait, call the clinic directly.',
    hi: 'बताने के लिए धन्यवाद। {{clinic}} की टीम को सूचित कर दिया गया है और आज आपको कॉल करेगी। इंतज़ार न कर सकें तो क्लिनिक को सीधे कॉल करें।',
    ta: 'தெரிவித்ததற்கு நன்றி. {{clinic}} குழுவுக்கு தகவல் அனுப்பப்பட்டுள்ளது, இன்று உங்களை அழைப்பார்கள். காத்திருக்க முடியாவிட்டால் நேரடியாக அழைக்கவும்.'
  },
  queue_next: {
    en: '{{clinic}}: you are next. Please be ready at reception.',
    hi: '{{clinic}}: अब आपकी बारी है। कृपया रिसेप्शन पर तैयार रहें।',
    ta: '{{clinic}}: அடுத்தது உங்கள் முறை. வரவேற்பில் தயாராக இருக்கவும்.'
  },
  welcome_optin: {
    en: 'Hello {{name}}, {{clinic}} will use WhatsApp for appointment reminders and follow-ups about your care. Reply STOP any time to opt out.',
    hi: 'नमस्ते {{name}}, {{clinic}} आपकी देखभाल से जुड़े अपॉइंटमेंट रिमाइंडर और फॉलो-अप के लिए WhatsApp का उपयोग करेगा। रोकने के लिए कभी भी STOP लिखें।',
    ta: 'வணக்கம் {{name}}, {{clinic}} உங்கள் சிகிச்சை தொடர்பான நினைவூட்டல்களுக்கும் தொடர் கவனிப்புக்கும் WhatsApp பயன்படுத்தும். நிறுத்த STOP என அனுப்பவும்.'
  },
  lab_report_ready: {
    en: 'Hello {{name}}, your {{what}} report from {{clinic}} is ready. View it in your patient app: {{link}}',
    hi: 'नमस्ते {{name}}, {{clinic}} से आपकी {{what}} रिपोर्ट तैयार है। अपने पेशेंट ऐप में देखें: {{link}}',
    ta: 'வணக்கம் {{name}}, {{clinic}} இலிருந்து உங்கள் {{what}} அறிக்கை தயார். உங்கள் நோயாளி செயலியில் பார்க்கவும்: {{link}}'
  },
  consent_link: {
    en: 'Hello {{name}}, please read and sign the consent form for {{what}} from {{clinic}}: {{link}}\nThe link works for 48 hours.',
    hi: 'नमस्ते {{name}}, कृपया {{clinic}} का {{what}} सहमति फ़ॉर्म पढ़कर हस्ताक्षर करें: {{link}}\nयह लिंक 48 घंटे चलेगा।',
    ta: 'வணக்கம் {{name}}, {{clinic}} வழங்கும் {{what}} ஒப்புதல் படிவத்தைப் படித்து கையொப்பமிடவும்: {{link}}\nஇந்த இணைப்பு 48 மணி நேரம் செயல்படும்.'
  },
  booking_link: {
    en: 'Hello {{name}}, here is the link to book your next visit at {{clinic}}: {{link}}',
    hi: 'नमस्ते {{name}}, {{clinic}} में अगली विज़िट बुक करने का लिंक: {{link}}',
    ta: 'வணக்கம் {{name}}, {{clinic}} இல் அடுத்த சந்திப்பைப் பதிவு செய்ய: {{link}}'
  },
  rx_greeting: {
    en: 'Hello {{name}}, this is the automated desk at {{clinic}}. Ask about timings, address, fees or booking. Type STAFF to reach a person.',
    hi: 'नमस्ते {{name}}, यह {{clinic}} का स्वचालित डेस्क है। समय, पता, फीस या बुकिंग पूछें। किसी व्यक्ति से बात के लिए STAFF लिखें।',
    ta: 'வணக்கம் {{name}}, இது {{clinic}} இன் தானியங்கி வரவேற்பு. நேரம், முகவரி, கட்டணம் அல்லது பதிவு பற்றிக் கேளுங்கள். பணியாளருடன் பேச STAFF என அனுப்பவும்.'
  },
  rx_hours: {
    en: '{{clinic}} is open:\n{{what}}',
    hi: '{{clinic}} खुलने का समय:\n{{what}}',
    ta: '{{clinic}} திறந்திருக்கும் நேரம்:\n{{what}}'
  },
  rx_address: {
    en: '{{clinic}}\n{{what}}',
    hi: '{{clinic}}\n{{what}}',
    ta: '{{clinic}}\n{{what}}'
  },
  rx_fees: {
    en: 'Fee ranges at {{clinic}}:\n{{what}}\nThe final fee is confirmed after the dentist examines you.',
    hi: '{{clinic}} में फीस:\n{{what}}\nअंतिम फीस डॉक्टर की जांच के बाद तय होती है।',
    ta: '{{clinic}} கட்டண வரம்பு:\n{{what}}\nமருத்துவர் பரிசோதித்த பிறகே இறுதிக் கட்டணம் உறுதியாகும்.'
  },
  rx_booking: {
    en: 'Pick a time that suits you: {{link}}',
    hi: 'अपनी सुविधा का समय चुनें: {{link}}',
    ta: 'உங்களுக்கு வசதியான நேரத்தைத் தேர்ந்தெடுக்கவும்: {{link}}'
  },
  rx_next_visit: {
    en: 'Your next visit at {{clinic}} is on {{when}}.',
    hi: '{{clinic}} में आपकी अगली विज़िट {{when}} को है।',
    ta: '{{clinic}} இல் உங்கள் அடுத்த சந்திப்பு {{when}} அன்று.'
  },
  rx_medical: {
    en: 'I cannot give medical advice. The team at {{clinic}} has been told and will contact you. If it is urgent, call {{what}} now.',
    hi: 'मैं चिकित्सा सलाह नहीं दे सकता। {{clinic}} की टीम को बता दिया गया है। ज़रूरी हो तो अभी {{what}} पर कॉल करें।',
    ta: 'மருத்துவ ஆலோசனை வழங்க இயலாது. {{clinic}} குழுவுக்குத் தெரிவிக்கப்பட்டுள்ளது. அவசரமெனில் உடனே {{what}} ஐ அழைக்கவும்.'
  },
  rx_handoff: {
    en: 'Thank you. Someone from {{clinic}} will reply or call you. You can also call {{what}}.',
    hi: 'धन्यवाद। {{clinic}} से कोई आपको जवाब देगा। आप {{what}} पर कॉल भी कर सकते हैं।',
    ta: 'நன்றி. {{clinic}} இலிருந்து ஒருவர் உங்களைத் தொடர்புகொள்வார். {{what}} ஐயும் அழைக்கலாம்.'
  },
  staff_daily: {
    en: '{{clinic}} today: {{what}}',
    hi: '{{clinic}} आज: {{what}}',
    ta: '{{clinic}} இன்று: {{what}}'
  },
  otp: {
    en: '{{code}} is your Svastha One login code. It expires in 10 minutes. Do not share it.',
    hi: '{{code}} आपका Svastha One लॉगिन कोड है। यह 10 मिनट में समाप्त हो जाएगा। इसे किसी को न बताएं।',
    ta: '{{code}} உங்கள் Svastha One உள்நுழைவு குறியீடு. இது 10 நிமிடங்களில் காலாவதியாகும். யாரிடமும் பகிர வேண்டாம்.'
  }
};

export function renderTemplate(key, lang, vars = {}) {
  const t = TEMPLATES[key];
  if (!t) throw new Error(`Unknown template ${key}`);
  const text = t[lang] || t.en;
  return text.replace(/\{\{(\w+)\}\}/g, (_, k) => (vars[k] ?? ''));
}
